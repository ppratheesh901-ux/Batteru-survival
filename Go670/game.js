(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const startBtn = document.getElementById("start-btn");
  const retryBtn = document.getElementById("retry-btn");
  const powerSlider = document.getElementById("power-slider");
  const navPctEl = document.getElementById("nav-pct");
  const defPctEl = document.getElementById("def-pct");
  const batteryFillEl = document.getElementById("battery-fill");
  const batteryTextEl = document.getElementById("battery-text");
  const pointerReadoutEl = document.getElementById("pointer-readout");

  const state = {
    running: false,
    battery: 100,
    navPower: 50,
    defPower: 50,
    lastTime: 0,
    pointer: {
      x: canvas.width / 2,
      y: canvas.height / 2,
      active: false,
    },
    player: {
      x: canvas.width / 2,
      y: canvas.height / 2,
      radius: 16,
      angle: 0,
    },
  };

  function getCanvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    return {
      x: Math.max(0, Math.min(canvas.width, x)),
      y: Math.max(0, Math.min(canvas.height, y)),
    };
  }

  function handlePointerMove(event) {
    const pt = getCanvasPoint(event.clientX, event.clientY);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.active = true;
    pointerReadoutEl.textContent = `Pointer: ${Math.round(pt.x)}, ${Math.round(pt.y)}`;
  }

  function updatePowerUI() {
    state.navPower = Number(powerSlider.value);
    state.defPower = 100 - state.navPower;
    navPctEl.textContent = `${state.navPower}%`;
    defPctEl.textContent = `${state.defPower}%`;
  }

  function updateBatteryUI() {
    const pct = Math.max(0, Math.min(100, state.battery));
    batteryFillEl.style.width = `${pct}%`;
    batteryTextEl.textContent = `${Math.ceil(pct)}%`;
  }

  function startGame() {
    state.running = true;
    state.battery = 100;
    state.player.x = canvas.width / 2;
    state.player.y = canvas.height / 2;
    state.lastTime = performance.now();
    startBtn.textContent = "Restart";
    updateBatteryUI();
  }

  function update(dt) {
    if (!state.running) return;

    // Gentle idle rotation or aim toward pointer
    if (state.pointer.active) {
      const dx = state.pointer.x - state.player.x;
      const dy = state.pointer.y - state.player.y;
      state.player.angle = Math.atan2(dy, dx);
    } else {
      state.player.angle += dt * (0.5 + (state.navPower / 100) * 1.5);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = "rgba(36, 48, 68, 0.35)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 45) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Defense shield ring scaled by defense power
    const shieldAlpha = 0.15 + (state.defPower / 100) * 0.55;
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y, state.player.radius + 14, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(88, 166, 255, ${shieldAlpha})`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Player craft
    ctx.save();
    ctx.translate(state.player.x, state.player.y);
    ctx.rotate(state.player.angle);
    ctx.beginPath();
    ctx.moveTo(state.player.radius, 0);
    ctx.lineTo(-state.player.radius * 0.75, -state.player.radius * 0.65);
    ctx.lineTo(-state.player.radius * 0.75, state.player.radius * 0.65);
    ctx.closePath();
    ctx.fillStyle = "#e6edf3";
    ctx.fill();
    ctx.restore();

    if (!state.running) {
      ctx.fillStyle = "rgba(11, 15, 23, 0.65)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#e6edf3";
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Press Start to Begin", canvas.width / 2, canvas.height / 2 + 64);
    }
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? Math.min(0.05, (timestamp - state.lastTime) / 1000) : 0;
    state.lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  powerSlider.addEventListener("input", updatePowerUI);
  startBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", startGame);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerMove);

  updatePowerUI();
  updateBatteryUI();
  requestAnimationFrame(gameLoop);
})();
