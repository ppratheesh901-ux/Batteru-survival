(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const startBtn = document.getElementById("start-btn");
  const retryBtn = document.getElementById("retry-btn");
  const nextBtn = document.getElementById("next-btn");
  const powerSlider = document.getElementById("power-slider");
  const navPctEl = document.getElementById("nav-pct");
  const defPctEl = document.getElementById("def-pct");
  const batteryFillEl = document.getElementById("battery-fill");
  const batteryTextEl = document.getElementById("battery-text");
  const unitsReadoutEl = document.getElementById("units-readout");
  const pointerReadoutEl = document.getElementById("pointer-readout");
  const progressTextEl = document.getElementById("progress-text");
  const timeTextEl = document.getElementById("time-text");
  const scoreTextEl = document.getElementById("score-text");

  const LEVELS = {
    1: { goal: 2, units: 10, tutorial: true, minDefPower: 0 },
    2: { goal: 3, units: 12, tutorial: false, minDefPower: 50 },
  };

  const state = {
    level: 1,
    running: false,
    battery: 100,
    availableUnits: 10,
    selectionCost: 2,
    pendingAction: null,
    actionFeedback: "",
    elapsedTime: 0,
    score: 0,
    levelGoal: 2,
    levelComplete: false,
    endReason: "",
    level2Constraint: { minDefPower: 0, active: false },
    navPower: 50,
    defPower: 50,
    lastTime: 0,
    heldKeys: new Set(),
    tutorial: {
      active: true,
      firstInteractionDone: false,
    },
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
    cells: [],
    hazards: [],
    comets: [],
    pulseObstacle: { enabled: false, phase: "recovery", timer: 0, x: 480, y: 270, radius: 95 },
    powerNodes: [],
  };

  function isWithinCircleBounds(ax, ay, ar, bx, by, br) {
    return Math.hypot(ax - bx, ay - by) <= ar + br;
  }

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
    const preview =
      state.availableUnits >= state.selectionCost
        ? `Next: ${state.availableUnits - state.selectionCost}`
        : "Short";
    unitsReadoutEl.textContent = `Units: ${state.availableUnits} (${preview})`;
    const collectedCount = state.cells.filter((c) => c.collected).length;
    progressTextEl.textContent = `${collectedCount}/${state.levelGoal}`;
    timeTextEl.textContent = `${state.elapsedTime.toFixed(1)}s`;
    scoreTextEl.textContent = `${Math.floor(state.score)}`;
  }

  function triggerPowerNodeAction(nodeId) {
    if (!state.running) return;
    state.pendingAction = nodeId;
  }

  function handlePointerDown(event) {
    handlePointerMove(event);
    if (!state.running) return;

    const pt = getCanvasPoint(event.clientX, event.clientY);
    for (const node of state.powerNodes) {
      if (isWithinCircleBounds(pt.x, pt.y, 0, node.position.x, node.position.y, node.shape.radius)) {
        triggerPowerNodeAction(node.id);
      }
    }
  }

  function spawnSceneObjects() {
    const isL2 = state.level === 2;
    state.cells = [
      { x: canvas.width * 0.72, y: canvas.height * 0.38, radius: 12, collected: false, credited: false },
      { x: canvas.width * 0.25, y: canvas.height * 0.7, radius: 12, collected: false, credited: false },
    ];
    if (isL2) {
      state.cells.push({ x: canvas.width * 0.5, y: canvas.height * 0.18, radius: 12, collected: false, credited: false });
    }

    state.hazards = [
      { x: 180, y: 140, vx: 70, vy: 55, radius: 15, active: isL2 },
      { x: 780, y: 420, vx: -65, vy: -50, radius: 15, active: isL2 },
      { x: 760, y: 130, vx: -55, vy: 65, radius: 15, active: isL2 },
    ];
    if (isL2) {
      state.hazards.push({ x: 220, y: 410, vx: 80, vy: -60, radius: 15, active: true });
    }

    state.comets = isL2
      ? [
          { x: -40, y: 180, vx: 210, vy: 0, radius: 11 },
          { x: canvas.width + 40, y: 360, vx: -230, vy: 0, radius: 11 },
        ]
      : [];

    state.pulseObstacle = {
      enabled: isL2,
      phase: "recovery",
      timer: 0,
      x: canvas.width / 2,
      y: canvas.height / 2,
      radius: 95,
    };

    state.powerNodes = [
      {
        id: "nav",
        label: "NAV",
        position: { x: 120, y: 440 },
        shape: { type: "circle", radius: 28 },
        state: "idle",
        resetValue: { state: "idle", navPower: 50 },
      },
      {
        id: "def",
        label: "DEF",
        position: { x: 840, y: 440 },
        shape: { type: "circle", radius: 28 },
        state: "idle",
        resetValue: { state: "idle", defPower: 50 },
      },
    ];
  }

  function startGame(level = 1) {
    const cfg = LEVELS[level] || LEVELS[1];
    state.level = level;
    state.levelGoal = cfg.goal;
    state.running = true;
    state.battery = 100;
    state.availableUnits = cfg.units;
    state.elapsedTime = 0;
    state.score = 0;
    state.levelComplete = false;
    state.endReason = "";
    state.pendingAction = null;
    state.actionFeedback = "";
    state.heldKeys.clear();
    state.tutorial.active = cfg.tutorial;
    state.tutorial.firstInteractionDone = !cfg.tutorial;
    state.level2Constraint = { minDefPower: cfg.minDefPower, active: level === 2 };
    nextBtn.hidden = true;
    state.player.x = canvas.width / 2;
    state.player.y = canvas.height / 2;
    state.pointer.active = false;
    state.lastTime = performance.now();
    powerSlider.value = "50";
    updatePowerUI();
    spawnSceneObjects();
    startBtn.textContent = "Restart";
    // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();
  }

  function update(dt) {
    if (!state.running || state.levelComplete) return;

    state.elapsedTime += dt;

    // Level 1 mechanic: process pending power allocation in update()
    if (state.pendingAction) {
      const nodeId = state.pendingAction;
      state.pendingAction = null;
      const node = state.powerNodes.find((n) => n.id === nodeId);
      if (node && state.availableUnits >= state.selectionCost) {
        state.availableUnits -= state.selectionCost;
        if (node.state === "idle") {
          node.state = "selected";
          state.actionFeedback = `${node.label} selected (-${state.selectionCost} units)`;
        } else if (node.state === "selected") {
          node.state = "complete";
          powerSlider.value = node.id === "nav" ? "75" : "25";
          updatePowerUI();
          state.actionFeedback = `${node.label} locked: Nav ${state.navPower}% / Def ${state.defPower}%`;
        } else {
          node.state = node.resetValue.state;
          state.actionFeedback = `${node.label} reset`;
        }
      } else if (node) {
        state.actionFeedback = `Need ${state.selectionCost} units (have ${state.availableUnits})`;
      }
    }

    // Move toward pointer scaled by navigation power
    if (state.pointer.active) {
      const dx = state.pointer.x - state.player.x;
      const dy = state.pointer.y - state.player.y;
      const dist = Math.hypot(dx, dy);
      state.player.angle = Math.atan2(dy, dx);
      if (dist > 6) {
        const speed = 90 + (state.navPower / 100) * 190;
        state.player.x += (dx / dist) * Math.min(dist, speed * dt);
        state.player.y += (dy / dist) * Math.min(dist, speed * dt);
      }
    } else {
      state.player.angle += dt * (0.5 + (state.navPower / 100) * 1.5);
    }

    // Collect energy cells using sprite bounds (prevent double credits)
    for (const cell of state.cells) {
      if (cell.collected || cell.credited) continue;
      if (
        isWithinCircleBounds(
          cell.x,
          cell.y,
          cell.radius,
          state.player.x,
          state.player.y,
          state.player.radius
        )
      ) {
        cell.collected = true;
        cell.credited = true;
        state.battery = Math.min(100, state.battery + 20);
        state.score += 100;
        // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();

        const collectedCount = state.cells.filter((c) => c.collected).length;
        if (collectedCount >= state.levelGoal) {
          state.levelComplete = true;
          state.running = false;
          state.endReason =
            state.level === 1
              ? "Level 1 Complete! Battery Survival Mastered"
              : "Level 2 Complete! Comet Arena Survived";
          state.actionFeedback = `Level ${state.level} Complete!`;
          if (state.level === 1) nextBtn.hidden = false;
          // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();
          return;
        }

        if (state.tutorial.active && !state.tutorial.firstInteractionDone) {
          state.tutorial.firstInteractionDone = true;
          state.tutorial.active = false;
          for (const h of state.hazards) h.active = true;
        }
      }
    }

    // Passive battery drain + Level 2-only low-defense overload rule
    state.battery = Math.max(0, state.battery - dt * 1.8);
    if (state.level2Constraint.active && state.defPower < state.level2Constraint.minDefPower) {
      state.battery = Math.max(0, state.battery - dt * 4.5);
      state.actionFeedback = `Level 2 Rule: Keep Def >= ${state.level2Constraint.minDefPower}%!`;
    }

    // Move active hazards (inactive during tutorial) and check collisions
    for (const h of state.hazards) {
      if (!h.active) continue;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.x < h.radius || h.x > canvas.width - h.radius) h.vx *= -1;
      if (h.y < h.radius || h.y > canvas.height - h.radius) h.vy *= -1;

      const dist = Math.hypot(h.x - state.player.x, h.y - state.player.y);
      if (dist < h.radius + state.player.radius + 8) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 28 * mitigation);
      }
    }

    // Competing Level 2 comet hazard pattern
    for (const c of state.comets) {
      c.x += c.vx * dt;
      if (c.vx > 0 && c.x > canvas.width + 40) c.x = -40;
      if (c.vx < 0 && c.x < -40) c.x = canvas.width + 40;
      if (isWithinCircleBounds(c.x, c.y, c.radius, state.player.x, state.player.y, state.player.radius + 6)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 36 * mitigation);
      }
    }

    // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();
    if (state.battery <= 0) {
      state.running = false;
      state.endReason = "Battery Depleted! Power ran out";
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle low-contrast background grid
    ctx.strokeStyle = "rgba(36, 48, 68, 0.25)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Interactive power-allocation nodes (idle, selected, complete)
    for (const node of state.powerNodes) {
      const { x, y } = node.position;
      const r = node.shape.radius;

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);

      if (node.state === "selected") {
        ctx.fillStyle = "rgba(88, 166, 255, 0.35)";
        ctx.strokeStyle = "#58a6ff";
        ctx.lineWidth = 4;
      } else if (node.state === "complete") {
        ctx.fillStyle = "rgba(63, 185, 80, 0.35)";
        ctx.strokeStyle = "#3fb950";
        ctx.lineWidth = 3;
      } else {
        ctx.fillStyle = "rgba(19, 26, 38, 0.85)";
        ctx.strokeStyle = "#485b78";
        ctx.lineWidth = 2;
      }

      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e6edf3";
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(node.label, x, y + 4);
      ctx.restore();
    }

    // Usable energy cells (high contrast)
    for (const cell of state.cells) {
      if (cell.collected) continue;
      ctx.beginPath();
      ctx.arc(cell.x, cell.y, cell.radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(63, 185, 80, 0.2)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cell.x, cell.y, cell.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#3fb950";
      ctx.fill();
      ctx.strokeStyle = "#aff5b4";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Timed pulse obstacle (warning, active, recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      if (p.phase === "warning") {
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = "#d29922";
        ctx.lineWidth = 3;
        ctx.fillStyle = "rgba(210, 153, 34, 0.12)";
        ctx.fill();
        ctx.stroke();
      } else if (p.phase === "active") {
        ctx.strokeStyle = "#f85149";
        ctx.lineWidth = 4;
        ctx.fillStyle = "rgba(248, 81, 73, 0.25)";
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(88, 166, 255, 0.18)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Level 2 comet hazard lanes & comets
    for (const c of state.comets) {
      ctx.strokeStyle = "rgba(255, 166, 87, 0.2)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, c.y);
      ctx.lineTo(canvas.width, c.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#ffa657";
      ctx.fill();
      ctx.strokeStyle = "#ffd8b5";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Hazards (dimmed/inactive during tutorial, bright/active after)
    for (const h of state.hazards) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      if (h.active) {
        ctx.fillStyle = "#f85149";
        ctx.fill();
        ctx.strokeStyle = "#ffa198";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "rgba(248, 81, 73, 0.35)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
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

    if (state.running && state.tutorial.active && !state.tutorial.firstInteractionDone) {
      ctx.fillStyle = "rgba(19, 26, 38, 0.85)";
      ctx.fillRect(canvas.width / 2 - 210, 22, 420, 34);
      ctx.strokeStyle = "#58a6ff";
      ctx.lineWidth = 1;
      ctx.strokeRect(canvas.width / 2 - 210, 22, 420, 34);
      ctx.fillStyle = "#e6edf3";
      ctx.font = "600 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Hint: Move pointer to collect the green battery cell", canvas.width / 2, 44);
    }

    if (state.running && state.actionFeedback) {
      ctx.fillStyle = "#7ee787";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(state.actionFeedback, canvas.width / 2, canvas.height - 20);
    }

    if (!state.running) {
      ctx.fillStyle = "rgba(11, 15, 23, 0.72)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = state.levelComplete ? "#7ee787" : "#e6edf3";
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      const title = state.endReason || "Press Start to Begin";
      ctx.fillText(title, canvas.width / 2, canvas.height / 2 + 54);
      if (state.endReason) {
        ctx.fillStyle = "#9fb1c7";
        ctx.font = "500 14px system-ui, sans-serif";
        ctx.fillText("Press [R] or click Retry for a clean reset", canvas.width / 2, canvas.height / 2 + 82);
      }
    }
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? Math.min(0.05, (timestamp - state.lastTime) / 1000) : 0;
    state.lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  function handleKeyDown(event) {
    if (event.repeat) return;
    if (state.heldKeys.has(event.code)) return;
    state.heldKeys.add(event.code);

    if (event.key === "1") {
      triggerPowerNodeAction("nav");
      // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();
    } else if (event.key === "2") {
      triggerPowerNodeAction("def");
      // Timed pulse obstacle (warning -> active -> recovery)
    if (state.pulseObstacle.enabled) {
      const p = state.pulseObstacle;
      p.timer += dt;
      if (p.phase === "recovery" && p.timer >= 2.5) {
        p.phase = "warning";
        p.timer = 0;
      } else if (p.phase === "warning" && p.timer >= 1.5) {
        p.phase = "active";
        p.timer = 0;
      } else if (p.phase === "active" && p.timer >= 2.0) {
        p.phase = "recovery";
        p.timer = 0;
      }

      if (p.phase === "active" && isWithinCircleBounds(p.x, p.y, p.radius, state.player.x, state.player.y, state.player.radius)) {
        const mitigation = 1 - (state.defPower / 100) * 0.75;
        state.battery = Math.max(0, state.battery - dt * 32 * mitigation);
      }
    }

    updateBatteryUI();
    } else if (event.key === "r" || event.key === "R") {
      startGame();
    }
  }

  function handleKeyUp(event) {
    state.heldKeys.delete(event.code);
  }

  function clearHeldInputs() {
    state.heldKeys.clear();
  }

  powerSlider.addEventListener("input", updatePowerUI);
  startBtn.addEventListener("click", () => startGame(1));
  retryBtn.addEventListener("click", () => startGame(state.level));
  nextBtn.addEventListener("click", () => startGame(2));
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", clearHeldInputs);

  updatePowerUI();
  updateBatteryUI();
  requestAnimationFrame(gameLoop);
})();
