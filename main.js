(() => {
  const canvas = document.getElementById('game');
  const context = canvas.getContext('2d');

  const uiTime = document.getElementById('time');
  const uiHealth = document.getElementById('health');
  const uiLevel = document.getElementById('level');
  const uiKills = document.getElementById('kills');
  const uiMessages = document.getElementById('messages');
  const uiDifficulty = document.getElementById('difficulty');

  const startScreen = document.getElementById('start-screen');
  const pauseScreen = document.getElementById('pause-screen');
  const gameOverScreen = document.getElementById('gameover-screen');
  const finalStats = document.getElementById('final-stats');

  const devicePixelRatioSafe = Math.min(window.devicePixelRatio || 1, 2);

  // Load circle image
  const circleImage = new Image();
  circleImage.src = './circle.webp';
  let circleImageLoaded = false;
  circleImage.onload = () => {
    circleImageLoaded = true;
    console.log('Circle image loaded successfully');
  };
  circleImage.onerror = (e) => {
    console.error('Failed to load circle image:', e);
  };

  function resizeCanvasToDisplaySize() {
    const displayWidth = Math.floor(canvas.clientWidth * devicePixelRatioSafe);
    const displayHeight = Math.floor(canvas.clientHeight * devicePixelRatioSafe);
    if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
      canvas.width = displayWidth;
      canvas.height = displayHeight;
    }
  }

  const gameState = {
    isStarted: false,
    isPaused: false,
    isGameOver: false,
    elapsedMs: 0,
    lastTimestamp: 0,
    accumulatedSpawnMs: 0,
    enemies: [],
    projectiles: [],
    xpOrbs: [],
    killCount: 0,
    floorChickens: [],
    lastChickenSpawnMs: 0,
    powerUps: [],
    lastPowerUpSpawnMs: 0,
    xpMagnetActive: false,
    xpMagnetStartMs: 0,
    xpMagnetDurationMs: 8000,
    difficultyMultiplier: 1.0,
    lastDifficultyIncreaseMs: 0,
    difficultyIncreaseIntervalMs: 15000,
    flashCircles: [],
    lastFlashCircleSpawnMs: 0,
    flashCircleIntervalMs: 45000, // 45 seconds between spawns (less often)
    flashCircleDurationMs: 4000, // 4 seconds
    flashCircleDelayMs: 20000, // Don't spawn for first 20 seconds
  };

  const player = {
    x: 0,
    y: 0,
    radius: 12,
    moveSpeed: 220, // px per second (scaled by DPR)
    color: '#4dabf7',
    health: 100,
    maxHealth: 100,
    invulnMs: 300,
    lastHitAtMs: -9999,
    level: 1,
    xp: 0,
    xpForNext: 5,
    fireIntervalMs: 200,
    lastShotAtMs: 0,
    projectileSpeed: 600,
    projectileDamage: 25,
    projectileSize: 6,
    isFlashing: false,
    flashStartMs: 0,
    flashDurationMs: 300,
  };

  const inputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    // Touch controls
    isTouching: false,
    touchStartX: 0,
    touchStartY: 0,
    touchCurrentX: 0,
    touchCurrentY: 0,
  };

  // Detect if device is mobile
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || 
                   ('ontouchstart' in window) || 
                   (navigator.maxTouchPoints > 0);

  function setMessage(text, durationMs = 1200) {
    uiMessages.textContent = text;
    if (durationMs > 0) {
      setTimeout(() => {
        if (uiMessages.textContent === text) uiMessages.textContent = '';
      }, durationMs);
    }
  }

  function resetGame() {
    resizeCanvasToDisplaySize();
    player.x = canvas.width / 2;
    player.y = canvas.height / 2;
    player.health = player.maxHealth;
    player.level = 1;
    player.xp = 0;
    player.xpForNext = 5;
    player.fireIntervalMs = 200;
    player.projectileSpeed = 600;
    player.projectileDamage = 25;
    player.projectileSize = 6;
    player.isFlashing = false;
    player.flashStartMs = 0;
    gameState.enemies = [];
    gameState.projectiles = [];
    gameState.xpOrbs = [];
    gameState.killCount = 0;
    gameState.floorChickens = [];
    gameState.powerUps = [];
    gameState.elapsedMs = 0;
    gameState.accumulatedSpawnMs = 0;
    gameState.lastChickenSpawnMs = 0;
    gameState.lastPowerUpSpawnMs = 0;
    gameState.xpMagnetActive = false;
    gameState.xpMagnetStartMs = 0;
    gameState.difficultyMultiplier = 1.0;
    gameState.lastDifficultyIncreaseMs = 0;
    gameState.flashCircles = [];
    gameState.lastFlashCircleSpawnMs = 0;
    gameState.isGameOver = false;
    gameState.lastTimestamp = 0;
    uiMessages.textContent = '';
    updateUi();
  }

  function startGame() {
    resetGame();
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    gameState.isStarted = true;
    gameState.isPaused = false;
    requestAnimationFrame(gameLoop);
  }

  function togglePause() {
    if (!gameState.isStarted || gameState.isGameOver) return;
    gameState.isPaused = !gameState.isPaused;
    pauseScreen.classList.toggle('hidden', !gameState.isPaused);
    if (!gameState.isPaused) {
      gameState.lastTimestamp = performance.now();
      requestAnimationFrame(gameLoop);
    }
  }

  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function updateUi() {
    uiTime.textContent = formatTime(gameState.elapsedMs);
    uiHealth.textContent = `HP: ${Math.max(0, Math.ceil(player.health))}`;
    uiLevel.textContent = `LVL: ${player.level}`;
    uiKills.textContent = `KILLS: ${gameState.killCount}`;
    uiDifficulty.textContent = `DIFF: ${gameState.difficultyMultiplier.toFixed(1)}x`;
  }

  function spawnEnemy() {
    const margin = 20 * devicePixelRatioSafe;
    const side = Math.floor(Math.random() * 4); // 0 top, 1 right, 2 bottom, 3 left
    let ex = 0, ey = 0;
    if (side === 0) { ex = Math.random() * canvas.width; ey = -margin; }
    if (side === 1) { ex = canvas.width + margin; ey = Math.random() * canvas.height; }
    if (side === 2) { ex = Math.random() * canvas.width; ey = canvas.height + margin; }
    if (side === 3) { ex = -margin; ey = Math.random() * canvas.height; }

    const baseSpeed = 60 + Math.random() * 40 + player.level * 4;
    const speed = baseSpeed * gameState.difficultyMultiplier; // Apply difficulty multiplier
    const health = 10 + Math.max(0, player.level - 1) * 2;
    gameState.enemies.push({
      x: ex,
      y: ey,
      radius: 10,
      color: '#fa5252',
      speed,
      health,
    });
  }

  function spawnFloorChicken() {
    if (!canvas.width || !canvas.height) return; // Wait for canvas to be ready
    const margin = 50 * devicePixelRatioSafe;
    const x = margin + Math.random() * (canvas.width - 2 * margin);
    const y = margin + Math.random() * (canvas.height - 2 * margin);
    gameState.floorChickens.push({
      x,
      y,
      radius: 8,
      color: '#ffd43b',
      healAmount: 10,
    });
  }

  function spawnPowerUp() {
    if (!canvas.width || !canvas.height) return; // Wait for canvas to be ready
    const margin = 50 * devicePixelRatioSafe;
    const x = margin + Math.random() * (canvas.width - 2 * margin);
    const y = margin + Math.random() * (canvas.height - 2 * margin);
    gameState.powerUps.push({
      x,
      y,
      radius: 10,
      healAmount: 0,
      isFlashing: true,
      flashStartMs: gameState.elapsedMs,
      flashDurationMs: 1000,
    });
  }

  function spawnFlashCircle() {
    if (!canvas.width || !canvas.height) return; // Wait for canvas to be ready
    const margin = 30 * devicePixelRatioSafe;
    const x = margin + Math.random() * (canvas.width - 2 * margin);
    const y = margin + Math.random() * (canvas.height - 2 * margin);
    gameState.flashCircles.push({
      x,
      y,
      radius: 20,
      color: '#ff6b6b',
      spawnTime: gameState.elapsedMs,
      opacity: 1.0,
    });
  }

  function autoFire(deltaMs) {
    if (gameState.elapsedMs - player.lastShotAtMs < player.fireIntervalMs) return;
    if (gameState.enemies.length === 0) return;

    // Aim at nearest enemy
    let nearest = null;
    let nearestDistSq = Infinity;
    for (const enemy of gameState.enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestDistSq) { nearestDistSq = d2; nearest = enemy; }
    }
    if (!nearest) return;
    const angle = Math.atan2(nearest.y - player.y, nearest.x - player.x);
    const speed = player.projectileSpeed;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    gameState.projectiles.push({
      x: player.x,
      y: player.y,
      radius: player.projectileSize,
      color: '#ffd43b',
      vx,
      vy,
      damage: player.projectileDamage,
      lifeMs: 2000,
      bornAtMs: gameState.elapsedMs,
    });
    player.lastShotAtMs = gameState.elapsedMs;
  }

  function handleLevelUps() {
    while (player.xp >= player.xpForNext) {
      player.xp -= player.xpForNext;
      player.level += 1;
      
      // Enhanced upgrade system
      const upgradeType = player.level % 4;
      switch (upgradeType) {
        case 0: // Fire rate
          player.fireIntervalMs = Math.max(80, Math.floor(player.fireIntervalMs * 0.85));
          setMessage('Upgrade: Rapid Fire!');
          break;
        case 1: // Damage
          player.projectileDamage += 8;
          setMessage('Upgrade: Devastating Bullets!');
          break;
        case 2: // Projectile size
          player.projectileSize += 2;
          setMessage('Upgrade: Massive Projectiles!');
          break;
        case 3: // Speed
          player.projectileSpeed += 100;
          setMessage('Upgrade: Lightning Fast!');
          break;
      }
      player.xpForNext = Math.floor(player.xpForNext * 1.3 + 1);
    }
  }

  function update(deltaMs) {
    if (!gameState.isStarted || gameState.isPaused || gameState.isGameOver) return;

    gameState.elapsedMs += deltaMs;
    updateUi();

    const moveDistance = (player.moveSpeed * devicePixelRatioSafe) * (deltaMs / 1000);
    let moveX = 0, moveY = 0;
    
    // Handle keyboard input
    if (inputState.left) moveX -= 1;
    if (inputState.right) moveX += 1;
    if (inputState.up) moveY -= 1;
    if (inputState.down) moveY += 1;
    
    // Handle touch input (only on mobile)
    if (isMobile && inputState.isTouching) {
      const touchDeltaX = inputState.touchCurrentX - inputState.touchStartX;
      const touchDeltaY = inputState.touchCurrentY - inputState.touchStartY;
      const touchDistance = Math.hypot(touchDeltaX, touchDeltaY);
      
      // Only move if touch moved a minimum distance (dead zone)
      if (touchDistance > 20) {
        moveX = touchDeltaX / touchDistance;
        moveY = touchDeltaY / touchDistance;
      }
    }
    
    if (moveX !== 0 || moveY !== 0) {
      const length = Math.hypot(moveX, moveY);
      moveX /= length;
      moveY /= length;
      player.x += moveX * moveDistance;
      player.y += moveY * moveDistance;
    }
    // Clamp to screen
    player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x));
    player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y));

    // Spawning
    const baseSpawnInterval = Math.max(150, 1000 - player.level * 50);
    const spawnIntervalMs = baseSpawnInterval / gameState.difficultyMultiplier; // Faster spawning with difficulty
    gameState.accumulatedSpawnMs += deltaMs;
    while (gameState.accumulatedSpawnMs >= spawnIntervalMs) {
      spawnEnemy();
      spawnEnemy(); // Double the enemies by spawning twice
      gameState.accumulatedSpawnMs -= spawnIntervalMs;
    }

    // Floor chicken spawning (every 10-30 seconds)
    const timeSinceLastChicken = gameState.elapsedMs - gameState.lastChickenSpawnMs;
    const chickenSpawnInterval = 10000 + Math.random() * 20000;
    if (timeSinceLastChicken > chickenSpawnInterval) {
      spawnFloorChicken();
      gameState.lastChickenSpawnMs = gameState.elapsedMs;
      console.log('Floor chicken spawned! Total chickens:', gameState.floorChickens.length, 'Time since last:', timeSinceLastChicken, 'ms');
    }

    // Power-up spawning (every 10-30 seconds)
    const timeSinceLastPowerUp = gameState.elapsedMs - gameState.lastPowerUpSpawnMs;
    const powerUpSpawnInterval = 10000 + Math.random() * 20000;
    if (timeSinceLastPowerUp > powerUpSpawnInterval) {
      spawnPowerUp();
      gameState.lastPowerUpSpawnMs = gameState.elapsedMs;
      console.log('Power-up spawned! Total power-ups:', gameState.powerUps.length);
    }

    // Flash circle spawning (every 45 seconds, but not for first 20 seconds)
    const timeSinceLastFlashCircle = gameState.elapsedMs - gameState.lastFlashCircleSpawnMs;
    if (gameState.elapsedMs > gameState.flashCircleDelayMs && timeSinceLastFlashCircle > gameState.flashCircleIntervalMs) {
      spawnFlashCircle();
      gameState.lastFlashCircleSpawnMs = gameState.elapsedMs;
    }

    // Update flash circles (remove expired ones)
    gameState.flashCircles = gameState.flashCircles.filter(circle => {
      return (gameState.elapsedMs - circle.spawnTime) < gameState.flashCircleDurationMs;
    });

    // Auto-fire
    autoFire(deltaMs);

    // Update enemies
    for (const enemy of gameState.enemies) {
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const len = Math.hypot(dx, dy) || 1;
      enemy.x += (dx / len) * enemy.speed * (deltaMs / 1000) * devicePixelRatioSafe;
      enemy.y += (dy / len) * enemy.speed * (deltaMs / 1000) * devicePixelRatioSafe;
    }

    // Update projectiles
    for (const proj of gameState.projectiles) {
      proj.x += proj.vx * (deltaMs / 1000) * devicePixelRatioSafe;
      proj.y += proj.vy * (deltaMs / 1000) * devicePixelRatioSafe;
    }

    // Remove offscreen or expired projectiles
    gameState.projectiles = gameState.projectiles.filter(p => {
      const alive = (gameState.elapsedMs - p.bornAtMs) < p.lifeMs &&
        p.x > -20 && p.y > -20 && p.x < canvas.width + 20 && p.y < canvas.height + 20;
      return alive;
    });

    // Projectile-Enemy collisions
    for (const proj of gameState.projectiles) {
      for (const enemy of gameState.enemies) {
        const dx = enemy.x - proj.x;
        const dy = enemy.y - proj.y;
        const r = enemy.radius + proj.radius;
        if (dx * dx + dy * dy <= r * r) {
          enemy.health -= proj.damage;
          proj.bornAtMs = -999999; // expire projectile
        }
      }
    }

    // Remove dead enemies and drop XP
    const newEnemies = [];
    for (const enemy of gameState.enemies) {
      if (enemy.health > 0) {
        newEnemies.push(enemy);
      } else {
        // Drop XP orb
        gameState.xpOrbs.push({
          x: enemy.x,
          y: enemy.y,
          radius: 6,
          color: '#40c057',
          xp: 1 + (Math.random() < 0.15 ? 1 : 0),
        });
        gameState.killCount += 1;
      }
    }
    gameState.enemies = newEnemies;

    // XP orbs attract slightly when close, or strongly when magnet is active
    for (const orb of gameState.xpOrbs) {
      const dx = player.x - orb.x;
      const dy = player.y - orb.y;
      const distance = Math.hypot(dx, dy);
      let attractionRange = 80 * devicePixelRatioSafe;
      let attractionStrength = 120;
      
      if (gameState.xpMagnetActive) {
        attractionRange = 300 * devicePixelRatioSafe; // Much larger range
        attractionStrength = 400; // Much stronger attraction
      }
      
      if (distance < attractionRange) {
        const strength = (attractionRange - distance) / attractionRange;
        orb.x += (dx / (distance || 1)) * strength * attractionStrength * (deltaMs / 1000) * devicePixelRatioSafe;
        orb.y += (dy / (distance || 1)) * strength * attractionStrength * (deltaMs / 1000) * devicePixelRatioSafe;
      }
    }

    // Collect XP
    const remainingOrbs = [];
    for (const orb of gameState.xpOrbs) {
      const dx = orb.x - player.x;
      const dy = orb.y - player.y;
      const r = orb.radius + player.radius;
      if (dx * dx + dy * dy <= r * r) {
        player.xp += orb.xp;
      } else {
        remainingOrbs.push(orb);
      }
    }
    gameState.xpOrbs = remainingOrbs;
    handleLevelUps();

    // Collect floor chickens
    const remainingChickens = [];
    for (const chicken of gameState.floorChickens) {
      const dx = chicken.x - player.x;
      const dy = chicken.y - player.y;
      const r = chicken.radius + player.radius;
      if (dx * dx + dy * dy <= r * r) {
        player.health = Math.min(player.maxHealth, player.health + chicken.healAmount);
        setMessage(`+${chicken.healAmount} HP!`, 800);
      } else {
        remainingChickens.push(chicken);
      }
    }
    gameState.floorChickens = remainingChickens;

    // Collect power-ups
    const remainingPowerUps = [];
    for (const powerUp of gameState.powerUps) {
      const dx = powerUp.x - player.x;
      const dy = powerUp.y - player.y;
      const r = powerUp.radius + player.radius;
      if (dx * dx + dy * dy <= r * r) {
        // Activate XP magnet
        gameState.xpMagnetActive = true;
        gameState.xpMagnetStartMs = gameState.elapsedMs;
        setMessage('XP MAGNET ACTIVATED!', 2000);
      } else {
        remainingPowerUps.push(powerUp);
      }
    }
    gameState.powerUps = remainingPowerUps;

    // Check if XP magnet should expire
    if (gameState.xpMagnetActive && (gameState.elapsedMs - gameState.xpMagnetStartMs) > gameState.xpMagnetDurationMs) {
      gameState.xpMagnetActive = false;
      setMessage('XP Magnet expired', 1500);
    }

    // Increase difficulty over time
    if (gameState.elapsedMs - gameState.lastDifficultyIncreaseMs > gameState.difficultyIncreaseIntervalMs) {
      gameState.difficultyMultiplier += 0.15;
      gameState.lastDifficultyIncreaseMs = gameState.elapsedMs;
      setMessage(`Difficulty Increased! (${gameState.difficultyMultiplier.toFixed(1)}x)`, 2000);
    }

    // Enemy-Player collisions
    for (const enemy of gameState.enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const r = enemy.radius + player.radius;
      if (dx * dx + dy * dy <= r * r) {
        const canTakeDamage = (gameState.elapsedMs - player.lastHitAtMs) > player.invulnMs;
        if (canTakeDamage) {
          player.health -= 10;
          player.lastHitAtMs = gameState.elapsedMs;
          player.isFlashing = true;
          player.flashStartMs = gameState.elapsedMs;
          console.log('Player hit! Flashing started, health:', player.health);
          if (player.health <= 0) {
            triggerGameOver();
            return;
          }
        }
      }
    }
  }

  function draw() {
    context.clearRect(0, 0, canvas.width, canvas.height);

    // Background grid
    context.save();
    context.strokeStyle = 'rgba(255,255,255,0.04)';
    context.lineWidth = 1;
    const grid = 40 * devicePixelRatioSafe;
    for (let x = 0; x < canvas.width; x += grid) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, canvas.height); context.stroke();
    }
    for (let y = 0; y < canvas.height; y += grid) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(canvas.width, y); context.stroke();
    }
    context.restore();

    // XP orbs
    for (const orb of gameState.xpOrbs) {
      context.beginPath();
      context.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      context.fillStyle = orb.color;
      context.fill();
    }

    // Floor chickens
    for (const chicken of gameState.floorChickens) {
      context.beginPath();
      context.arc(chicken.x, chicken.y, chicken.radius, 0, Math.PI * 2);
      context.fillStyle = chicken.color;
      context.fill();
    }

    // Power-ups (flashing blue dots)
    for (const powerUp of gameState.powerUps) {
      context.beginPath();
      context.arc(powerUp.x, powerUp.y, powerUp.radius, 0, Math.PI * 2);
      
      // Flash between dark blue and light blue
      if (powerUp.isFlashing) {
        const flashProgress = (gameState.elapsedMs - powerUp.flashStartMs) / powerUp.flashDurationMs;
        if (flashProgress >= 1) {
          powerUp.flashStartMs = gameState.elapsedMs; // Reset flash
        } else {
          const flashIntensity = Math.sin(flashProgress * Math.PI * 4) * 0.5 + 0.5;
          const r = Math.floor(0 + (100 - 0) * flashIntensity);
          const g = Math.floor(0 + (150 - 0) * flashIntensity);
          const b = Math.floor(139 + (255 - 139) * flashIntensity);
          context.fillStyle = `rgb(${r}, ${g}, ${b})`;
          context.fill();
          continue;
        }
      }
      
      context.fillStyle = '#0066cc'; // Default dark blue
      context.fill();
    }

    // Flash circles
    for (const flashCircle of gameState.flashCircles) {
      console.log('Drawing flash circle, image loaded:', circleImageLoaded);
      if (circleImageLoaded) {
        // Calculate flashing effect
        const age = gameState.elapsedMs - flashCircle.spawnTime;
        const progress = age / gameState.flashCircleDurationMs;
        const flashRate = 8; // flashes per second
        const flashIntensity = Math.sin(age * flashRate * Math.PI / 1000) * 0.5 + 0.5;
        const fadeOut = 1 - (progress * 0.5); // Gradually fade out over time
        
        console.log('Drawing image with alpha:', flashIntensity * fadeOut);
        
        // Set opacity for flashing effect
        context.save();
        context.globalAlpha = flashIntensity * fadeOut;
        
        // Draw the circle image - 10 times bigger
        const imageSize = flashCircle.radius * 2 * 10;
        context.drawImage(
          circleImage,
          flashCircle.x - imageSize / 2,
          flashCircle.y - imageSize / 2,
          imageSize,
          imageSize
        );
        
        context.restore();
      } else {
        // Fallback to drawn circle if image not loaded
        context.beginPath();
        context.arc(flashCircle.x, flashCircle.y, flashCircle.radius, 0, Math.PI * 2);
        
        const age = gameState.elapsedMs - flashCircle.spawnTime;
        const progress = age / gameState.flashCircleDurationMs;
        const flashRate = 8;
        const flashIntensity = Math.sin(age * flashRate * Math.PI / 1000) * 0.5 + 0.5;
        const fadeOut = 1 - (progress * 0.5);
        
        context.fillStyle = `rgba(255, 107, 107, ${flashIntensity * fadeOut})`;
        context.fill();
      }
    }

    // Enemies
    for (const enemy of gameState.enemies) {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fillStyle = enemy.color;
      context.fill();
    }

    // Projectiles
    for (const proj of gameState.projectiles) {
      context.beginPath();
      context.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      
      // Enhanced projectile visuals
      const gradient = context.createRadialGradient(proj.x, proj.y, 0, proj.x, proj.y, proj.radius);
      gradient.addColorStop(0, '#ffff00'); // Bright yellow center
      gradient.addColorStop(0.7, '#ffd43b'); // Yellow
      gradient.addColorStop(1, '#ff8c00'); // Orange edge
      
      context.fillStyle = gradient;
      context.fill();
      
      // Add glow effect
      context.shadowColor = '#ffff00';
      context.shadowBlur = 8;
      context.beginPath();
      context.arc(proj.x, proj.y, proj.radius * 0.8, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }

    // Player
    context.beginPath();
    context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    
    // Flash effect when hit
    if (player.isFlashing) {
      const flashProgress = (gameState.elapsedMs - player.flashStartMs) / player.flashDurationMs;
      if (flashProgress >= 1) {
        player.isFlashing = false;
      } else {
        // Flash between blue and white
        const flashIntensity = Math.sin(flashProgress * Math.PI * 8) * 0.5 + 0.5;
        const r = Math.floor(77 + (255 - 77) * flashIntensity);
        const g = Math.floor(171 + (255 - 171) * flashIntensity);
        const b = Math.floor(247 + (255 - 247) * flashIntensity);
        context.fillStyle = `rgb(${r}, ${g}, ${b})`;
        context.fill();
        return;
      }
    }
    
    context.fillStyle = player.color;
    context.fill();
  }

  // Draw circle game image (hand in ring)
  function drawCircleGameImage() {
    if (!gameState.showCircleGameImage) return;
    
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const ringRadius = 80 * devicePixelRatioSafe;
    const handRadius = 20 * devicePixelRatioSafe;
    
    // Draw outer ring
    context.save();
    context.strokeStyle = '#ff6b6b';
    context.lineWidth = 8 * devicePixelRatioSafe;
    context.beginPath();
    context.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
    context.stroke();
    
    // Draw hand (simplified as a circle with "fingers")
    context.fillStyle = '#ffd93d';
    context.beginPath();
    context.arc(centerX, centerY, handRadius, 0, Math.PI * 2);
    context.fill();
    
    // Add some "finger" details
    context.strokeStyle = '#ff8e3c';
    context.lineWidth = 3 * devicePixelRatioSafe;
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI / 2) + Math.PI / 4;
      const startX = centerX + Math.cos(angle) * handRadius * 0.7;
      const startY = centerY + Math.sin(angle) * handRadius * 0.7;
      const endX = centerX + Math.cos(angle) * handRadius * 1.3;
      const endY = centerY + Math.sin(angle) * handRadius * 1.3;
      context.beginPath();
      context.moveTo(startX, startY);
      context.lineTo(endX, endY);
      context.stroke();
    }
    
    // Add glow effect
    context.shadowColor = '#ff6b6b';
    context.shadowBlur = 15;
    context.stroke();
    context.shadowBlur = 0;
    
    context.restore();
  }

  function triggerGameOver() {
    gameState.isGameOver = true;
    finalStats.textContent = `Time ${formatTime(gameState.elapsedMs)} • Level ${player.level} • Kills ${gameState.killCount}`;
    gameOverScreen.classList.remove('hidden');
  }

  function gameLoop(timestamp) {
    if (!gameState.lastTimestamp) gameState.lastTimestamp = timestamp;
    const deltaMs = Math.min(50, timestamp - gameState.lastTimestamp); // cap to avoid big jumps
    gameState.lastTimestamp = timestamp;

    resizeCanvasToDisplaySize();
    update(deltaMs);
    draw();

    if (!gameState.isPaused && !gameState.isGameOver) {
      requestAnimationFrame(gameLoop);
    }
  }

  // Input
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !gameState.isStarted) { startGame(); return; }
    if (e.code === 'KeyP') { togglePause(); return; }
    if (e.code === 'KeyR' && gameState.isGameOver) { startGame(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputState.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputState.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputState.up = true;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputState.down = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') inputState.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') inputState.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') inputState.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') inputState.down = false;
  });

  // Touch controls (mobile only)
  if (isMobile) {
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (!gameState.isStarted && !gameState.isGameOver) { 
        startGame(); 
        return; 
      }
      
      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      inputState.isTouching = true;
      inputState.touchStartX = (touch.clientX - rect.left) * devicePixelRatioSafe;
      inputState.touchStartY = (touch.clientY - rect.top) * devicePixelRatioSafe;
      inputState.touchCurrentX = inputState.touchStartX;
      inputState.touchCurrentY = inputState.touchStartY;
    });

    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (!inputState.isTouching) return;
      
      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      inputState.touchCurrentX = (touch.clientX - rect.left) * devicePixelRatioSafe;
      inputState.touchCurrentY = (touch.clientY - rect.top) * devicePixelRatioSafe;
    });

    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      inputState.isTouching = false;
    });

    canvas.addEventListener('touchcancel', (e) => {
      e.preventDefault();
      inputState.isTouching = false;
    });
  }

  // Initialize
  function init() {
    resizeCanvasToDisplaySize();
    player.x = canvas.width / 2;
    player.y = canvas.height / 2;
    
    // Update UI text for mobile devices
    if (isMobile) {
      const controlsText = document.getElementById('controls-text');
      const startText = document.getElementById('start-text');
      const pauseBtn = document.getElementById('mobile-pause-btn');
      
      if (controlsText) {
        controlsText.textContent = 'Touch and drag to move. Auto-fires at nearest enemy.';
      }
      if (startText) {
        startText.textContent = 'Tap to Start';
      }
      if (pauseBtn) {
        pauseBtn.classList.remove('hidden');
        pauseBtn.addEventListener('click', togglePause);
      }
    }
    
    draw();
  }

  window.addEventListener('resize', () => {
    resizeCanvasToDisplaySize();
    draw();
  });

  init();
})();


