(function () {
  "use strict";
  const game = window.gagunOrbital;

  function createPhysicsLab(physics = {}, { aimRangeDegrees = game.aimRangeControl.defaultValue } = {}) {
    const scene = game.createMatch(2, { physics, aimRangeDegrees });
    const state = {
      ...scene.state,
      players: scene.state.players.slice(0, 1),
      orbs: [
        { id: 1, x: 355, y: 500, radius: 70, targetRadius: 70, hp: 3, color: "#ffc56c" },
        { id: 2, x: 650, y: 350, radius: 100, targetRadius: 100, hp: 3, color: "#bda3ff" },
        { id: 3, x: 400, y: 205, radius: 55, targetRadius: 55, hp: 3, color: "#8be6ac" },
      ],
      phase: "flying", shots: [], trails: [], launchBlocked: false,
    };
    const flights = [];
    let accumulator = 0;
    let ticks = 0;
    let nextShot = 1;

    function fire() {
      const match = game.createMatch(2, { physics: state.physics, aimRangeDegrees: state.aimRangeDegrees });
      match.state.orbs = state.orbs.map(orb => ({ ...orb }));
      match.state.aimAngle = state.aimAngle;
      state.launchBlocked = !match.fire() || !match.state.shot;
      if (state.launchBlocked) return;
      const shot = match.state.shot;
      const trail = { points: [{ x: shot.x, y: shot.y }], color: state.players[0].color, stoppedAt: null, fullPath: true };
      flights.push({ match, shot, trail });
      state.shots.push(shot);
      state.trails.push(trail);
      state.shotCount++;
    }

    function restart() {
      flights.length = 0;
      state.shots = [];
      state.trails = [];
      state.elapsed = 0;
      state.shotCount = 0;
      accumulator = 0;
      ticks = 0;
      nextShot = 1;
      fire();
    }

    function setPhysics(values) {
      scene.setPhysics(values);
      state.physics = scene.state.physics;
      restart();
    }

    function setAimRange(degrees) {
      scene.setAimRange(degrees);
      state.aimRangeDegrees = scene.state.aimRangeDegrees;
      const limit = state.aimRangeDegrees * Math.PI / 180;
      state.aimAngle = Math.max(-limit, Math.min(limit, state.aimAngle));
      restart();
    }

    function aimAt(x, y) {
      const base = state.players[0].station;
      const dx = x - base.cannonX;
      const dy = y - base.cannonY;
      const angle = Math.atan2(base.nx * dy - base.ny * dx, base.nx * dx + base.ny * dy);
      const limit = state.aimRangeDegrees * Math.PI / 180;
      state.aimAngle = Math.max(-limit, Math.min(limit, angle));
      restart();
    }

    function advance(seconds) {
      accumulator += Math.min(0.1, Math.max(0, seconds));
      while (accumulator + 1e-10 >= game.rules.step) {
        accumulator -= game.rules.step;
        state.elapsed += game.rules.step;
        ticks++;
        for (let index = flights.length - 1; index >= 0; index--) {
          const flight = flights[index];
          for (const orb of flight.match.state.orbs) orb.hp = 3;
          flight.match.advance(game.rules.step);
          if (ticks % 2 === 0 || flight.match.state.phase !== "flying") flight.trail.points.push({ x: flight.shot.x, y: flight.shot.y });
          if (flight.match.state.phase !== "flying") {
            flight.trail.stoppedAt = state.elapsed;
            flights.splice(index, 1);
            state.shots.splice(state.shots.indexOf(flight.shot), 1);
          }
        }
        state.trails = state.trails.filter(trail => trail.stoppedAt === null || state.elapsed - trail.stoppedAt < 1.2);
        if (state.elapsed + 1e-10 >= nextShot) { fire(); nextShot++; }
      }
    }

    restart();
    return { state, advance, setPhysics, setAimRange, aimAt, restart };
  }

  function renderDebug(container, { text, readSetting, saveSetting }) {
    const physics = Object.fromEntries(Object.entries(game.physicsControls).map(([key, control]) => [key, Number(readSetting(key, control.defaultValue))]));
    const aimRangeDegrees = Number(readSetting("aimRangeDegrees", game.aimRangeControl.defaultValue));
    const controls = { ...game.physicsControls, aimRangeDegrees: game.aimRangeControl };
    const lab = game.createPhysicsLab(physics, { aimRangeDegrees });
    const compactQuery = window.matchMedia("(max-width: 767px), (hover: none), (pointer: coarse)");
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const gameUrl = new URL(window.location.href);
    gameUrl.searchParams.delete("mode");
    let paused = false;
    let disposed = false;
    let lastFrame = null;
    let animationId = 0;

    container.innerHTML = `
      <section class="or-page or-debug-page" data-view="debug" data-compact="${compactQuery.matches}" tabindex="-1" aria-label="${text("debugPageLabel")}">
        <header class="or-header">
          <div class="or-heading"><div class="or-title-line"><h1>ORBIT<span>.</span>AL</h1><span class="or-mode">Debug</span></div></div>
          <a class="or-debug-back" href="${gameUrl.href}">${text("backToGame")}</a>
        </header>
        <div class="or-debug-layout">
          <div class="or-debug-view"><section class="or-arena" aria-label="${text("arena")}">
            <div class="or-arena-header"><span class="or-live-dot"></span><span>${text("autoFire")}</span><span class="or-debug-count" data-debug-count></span></div>
            <div class="or-stage"><canvas aria-label="${text("debugCanvas")}" role="img"></canvas></div>
          </section></div>
          <aside class="or-debug-panel" aria-labelledby="or-debug-title">
            <div class="or-section-title"><h2 id="or-debug-title">${text("physicsLab")}</h2><span class="or-debug-badge" data-debug-angle></span></div>
            <p class="or-debug-description">${text("debugDescription")}</p>
            <div class="or-settings-fields">${Object.entries(controls).map(([key, control]) => `<div class="or-setting"><div class="or-setting-heading"><label for="or-physics-${key}">${text(key)}</label><output for="or-physics-${key}" data-physics-value="${key}"></output></div><input id="or-physics-${key}" data-physics="${key}" type="range" min="${control.min}" max="${control.max}" step="${control.step}" title="${text(`${key}Hint`)}" aria-describedby="or-physics-${key}-hint"><p id="or-physics-${key}-hint">${text(`${key}Hint`)}</p></div>`).join("")}</div>
            <p class="or-debug-blocked" data-debug-blocked role="status" hidden>${text("debugLaunchBlocked")}</p>
            <p class="or-settings-limit">${text("flightLimit", { seconds: game.rules.maxFlight })}</p>
            <p class="or-debug-saved">${text("debugSaved")}</p>
            <div class="or-debug-actions"><button class="or-text-button" type="button" data-action="reset-physics">${text("resetPhysics")}</button><button class="or-tool" type="button" data-action="debug-pause" aria-pressed="false">${text("pause")}</button></div>
          </aside>
        </div>
      </section>`;

    const page = container.querySelector(".or-debug-page");
    const viewport = page.querySelector(".or-debug-view");
    const arena = page.querySelector(".or-arena");
    const stage = page.querySelector(".or-stage");
    const canvas = page.querySelector("canvas");
    const renderer = game.createRenderer(canvas);
    const pauseButton = page.querySelector('[data-action="debug-pause"]');

    function fitArena() {
      page.dataset.compact = compactQuery.matches;
      const frameWidth = arena.offsetWidth - stage.offsetWidth;
      const frameHeight = arena.offsetHeight - stage.offsetHeight;
      const width = Math.max(0, Math.floor(Math.min(viewport.clientWidth - frameWidth, (viewport.clientHeight - frameHeight) * lab.state.arena.width / lab.state.arena.height)));
      arena.style.width = `${width + frameWidth}px`;
      renderer.resize();
    }

    function draw() {
      renderer.draw(lab.state, { reducedMotion: motionPreference.matches, shots: lab.state.shots, trails: lab.state.trails });
      page.querySelector("[data-debug-count]").textContent = text("debugShotCount", { count: lab.state.shotCount });
      const degrees = Math.round(lab.state.aimAngle * 180 / Math.PI);
      page.querySelector("[data-debug-angle]").textContent = text("currentAim", { angle: `${degrees > 0 ? "+" : ""}${degrees}` });
      page.querySelector("[data-debug-blocked]").hidden = !lab.state.launchBlocked;
    }

    function updateControls() {
      for (const [key, control] of Object.entries(controls)) {
        const input = page.querySelector(`[data-physics="${key}"]`);
        const number = key === "aimRangeDegrees" ? lab.state.aimRangeDegrees : lab.state.physics[key];
        const value = text(`${key}Value`, { value: number.toFixed(control.precision) });
        input.value = number;
        input.setAttribute("aria-valuetext", value);
        page.querySelector(`[data-physics-value="${key}"]`).textContent = value;
      }
    }

    function changePhysics(values) {
      const { aimRangeDegrees, ...physicsValues } = values;
      if (Object.keys(physicsValues).length) lab.setPhysics(physicsValues);
      if (Object.hasOwn(values, "aimRangeDegrees")) lab.setAimRange(aimRangeDegrees);
      for (const key of Object.keys(values)) saveSetting(key, key === "aimRangeDegrees" ? lab.state.aimRangeDegrees : lab.state.physics[key]);
      lastFrame = null;
      updateControls();
      draw();
    }

    function handleInput(event) {
      const key = event.target.dataset.physics;
      if (key && Object.hasOwn(controls, key)) changePhysics({ [key]: Number(event.target.value) });
    }

    function handleClick(event) {
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (action === "reset-physics") changePhysics(Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.defaultValue])));
      if (action === "debug-pause") {
        paused = !paused;
        pauseButton.textContent = text(paused ? "resume" : "pause");
        pauseButton.setAttribute("aria-pressed", String(paused));
        lastFrame = null;
      }
    }

    function handleAim(event) {
      if (event.type === "pointerdown" && event.button !== 0) return;
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      lab.aimAt((event.clientX - bounds.left) * lab.state.arena.width / bounds.width, (event.clientY - bounds.top) * lab.state.arena.height / bounds.height);
      lastFrame = null;
      draw();
    }

    function handleAimDrag(event) { if (event.buttons & 1) handleAim(event); }

    function resetClock() { lastFrame = null; }
    function frame(timestamp) {
      if (disposed) return;
      const elapsed = lastFrame === null ? 0 : Math.min(0.05, Math.max(0, (timestamp - lastFrame) / 1000));
      lastFrame = timestamp;
      if (!paused) lab.advance(elapsed);
      draw();
      animationId = requestAnimationFrame(frame);
    }

    const observer = new ResizeObserver(fitArena);
    observer.observe(viewport);
    page.addEventListener("input", handleInput);
    page.addEventListener("click", handleClick);
    canvas.addEventListener("pointerdown", handleAim);
    canvas.addEventListener("pointermove", handleAimDrag);
    compactQuery.addEventListener("change", fitArena);
    document.addEventListener("visibilitychange", resetClock);
    fitArena();
    updateControls();
    draw();
    animationId = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(animationId);
      observer.disconnect();
      page.removeEventListener("input", handleInput);
      page.removeEventListener("click", handleClick);
      canvas.removeEventListener("pointerdown", handleAim);
      canvas.removeEventListener("pointermove", handleAimDrag);
      compactQuery.removeEventListener("change", fitArena);
      document.removeEventListener("visibilitychange", resetClock);
    };
  }

  Object.assign(game, { createPhysicsLab, renderDebug });
}());
