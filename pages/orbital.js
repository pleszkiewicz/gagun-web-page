function renderOrbital(container, { t }) {
  const game = window.gagunOrbital;
  const text = (key, values) => t(`pages.orbital.${key}`, values);
  const readSetting = (key, fallback) => {
    try { return localStorage.getItem(`gagun.orbital.${key}`) ?? fallback; } catch (_) { return fallback; }
  };
  const saveSetting = (key, value) => {
    try { localStorage.setItem(`gagun.orbital.${key}`, String(value)); } catch (_) { /* Preferences are optional. */ }
  };
  const tuningDefaults = {
    ...Object.fromEntries(Object.entries(game.physicsControls).map(([key, control]) => [key, control.defaultValue])),
    aimRangeDegrees: game.aimRangeControl.defaultValue,
  };
  try {
    const signature = JSON.stringify(tuningDefaults);
    if (localStorage.getItem("gagun.orbital.tuningDefaults") !== signature) {
      for (const key of Object.keys(tuningDefaults)) localStorage.removeItem(`gagun.orbital.${key}`);
      localStorage.setItem("gagun.orbital.tuningDefaults", signature);
    }
  } catch (_) { /* Preferences are optional. */ }
  if (new URLSearchParams(window.location.search).get("mode") === "debug") return game.renderDebug(container, { text, readSetting, saveSetting });
  const compactQuery = window.matchMedia("(max-width: 767px), (hover: none), (pointer: coarse)");
  let compact = compactQuery.matches;
  let desktopPlayerCount = Number(readSetting("players", "2"));
  if (![2, 3, 4].includes(desktopPlayerCount)) desktopPlayerCount = 2;
  let playerCount = compact ? 2 : desktopPlayerCount;
  let muted = readSetting("muted", "false") === "true";
  const physics = Object.fromEntries(Object.entries(game.physicsControls).map(([key, control]) => [key, Number(readSetting(key, control.defaultValue))]));
  const aimRangeDegrees = Number(readSetting("aimRangeDegrees", game.aimRangeControl.defaultValue));
  const createMatch = () => game.createMatch(playerCount, { layout: compact ? "mobile" : "desktop", physics, aimRangeDegrees });
  let match = createMatch();
  let view = "lobby";
  let countdown = 0;
  let countdownTick = 0;
  let spaceHeld = false;
  let disposed = false;
  let animationId = 0;
  let lastFrame = null;
  let lastUi = "";
  const audio = game.createAudio(muted);
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const icons = {
    sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1.5 1-1.5 1-1.5 3m0 3h.01"/>',
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  const controlHint = () => `<kbd>${text(compact ? "tap" : "space")}</kbd>`;
  const orbitMark = '<svg class="or-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true"><circle cx="50" cy="50" r="20"/><ellipse cx="50" cy="50" rx="45" ry="17" transform="rotate(-35 50 50)"/><circle cx="80" cy="28" r="4"/><circle cx="50" cy="50" r="4"/></svg>';

  container.innerHTML = `
    <section class="or-page" data-view="lobby" data-compact="${compact}" tabindex="-1" aria-label="${text("pageLabel")}">
      <header class="or-header">
        <div class="or-heading"><div class="or-title-line"><h1>ORBIT<span>.</span>AL</h1><span class="or-mode">${text("gravity")}</span></div></div>
        <div class="or-tools" role="group" aria-label="${text("tools")}">
          <button class="or-tool or-sound" type="button" data-action="sound">${icon("sound")}</button>
          <button class="or-tool" type="button" data-action="pause" aria-label="${text("pause")}" title="${text("pause")}" disabled>${icon("pause")}</button>
          <button class="or-tool" type="button" data-action="fullscreen" aria-label="${text("fullscreen")}" title="${text("fullscreen")}">${icon("fullscreen")}</button>
        </div>
      </header>
      <div class="or-layout">
        <section class="or-arena" aria-label="${text("arena")}">
          <div class="or-arena-header"><span class="or-live-dot"></span><span data-round-label></span><span class="or-arena-caption">${text("sharedArena")}</span></div>
          <div class="or-stage"><canvas aria-label="${text("canvas")}" role="img"></canvas><div class="or-overlay"></div></div>
        </section>
        <aside class="or-sidebar" aria-label="${text("playersAndControls")}">
          <section class="or-lineup"><div class="or-section-title"><h2>${text("players")}</h2><span data-player-count></span></div>
            <div class="or-player-list">${game.identities.map(player => `<div class="or-player" data-player="${player.id}" style="--player-color:${player.color}"><span class="or-player-avatar">${player.id + 1}</span><div class="or-player-info"><strong>P${player.id + 1} <span>${player.name}</span></strong><span class="or-player-status" data-player-status></span></div><span class="or-score" data-score></span></div>`).join("")}</div>
            <p class="or-score-note">${text("firstToThree")}</p>
          </section>
          <button class="or-primary or-fire" type="button" data-action="fire"><span data-fire-label>${text("fire")}</span><kbd data-fire-hint></kbd>${icon("arrow")}</button>
          <div class="or-metrics"><div><span data-shot-count>00</span><span>${text("shots")}</span></div><div><span data-orb-count>00</span><span>${text("orbs")}</span></div><span class="or-metrics-orbit" aria-hidden="true">↗</span></div>
          <button class="or-help-link" type="button" data-action="help" aria-label="${text("howToPlay")}">${icon("help")}<span>${text("howToPlay")}</span>${icon("arrow")}</button>
        </aside>
      </div>
      <p class="or-announcement" role="status" aria-live="polite"></p>
      <dialog class="or-help"><div class="or-section-title"><span class="or-eyebrow">${text("quickGuide")}</span><button class="or-tool" type="button" data-action="close-help" aria-label="${text("close")}">×</button></div><h2>${text("howToPlay")}</h2><ol>${["ruleAim", "ruleCentre", "ruleGravity", "ruleGrow", "ruleHits", "ruleDeath", "ruleWin", "ruleRotation"].map(rule => `<li>${text(rule)}</li>`).join("")}</ol><p class="or-help-controls" data-help-controls></p><p class="or-sources">${text("inspiredBy")} <a href="https://apps.apple.com/za/app/orbital/id324012853" target="_blank" rel="noopener">Bitforge · Orbital (2009)</a></p></dialog>
    </section>`;

  const page = container.querySelector(".or-page");
  const canvas = page.querySelector("canvas");
  const renderer = game.createRenderer(canvas);
  const overlay = page.querySelector(".or-overlay");
  const sidebar = page.querySelector(".or-sidebar");
  const layout = page.querySelector(".or-layout");
  const arena = page.querySelector(".or-arena");
  const stage = page.querySelector(".or-stage");
  const help = page.querySelector(".or-help");
  const announcement = page.querySelector(".or-announcement");
  const pauseButton = page.querySelector('[data-action="pause"]');
  const fireButton = page.querySelector('[data-action="fire"]');

  function fitOverlay() {
    const card = overlay.firstElementChild;
    if (overlay.hidden || !card) return;
    card.style.transform = "";
    const padding = parseFloat(getComputedStyle(overlay).paddingLeft) * 2;
    const scale = Math.min(1, (overlay.clientWidth - padding) / card.offsetWidth, (overlay.clientHeight - padding) / card.offsetHeight);
    card.style.transform = `scale(${Math.max(0, scale)})`;
  }

  function fitLayout() {
    if (disposed || !layout.clientHeight) return;
    const { width, height } = match.state.arena;
    page.style.setProperty("--or-board-ratio", `${width} / ${height}`);
    const column = getComputedStyle(layout).flexDirection === "column";
    sidebar.style.zoom = "1";
    if (!column) sidebar.style.zoom = String(Math.min(1, layout.clientHeight / sidebar.offsetHeight));
    const gap = parseFloat(getComputedStyle(layout)[column ? "rowGap" : "columnGap"]);
    const frameWidth = arena.offsetWidth - stage.offsetWidth;
    const frameHeight = arena.offsetHeight - stage.offsetHeight;
    const availableWidth = layout.clientWidth - (column ? 0 : sidebar.getBoundingClientRect().width + gap) - frameWidth;
    const availableHeight = layout.clientHeight - (column ? sidebar.getBoundingClientRect().height + gap : 0) - frameHeight;
    const boardWidth = Math.max(0, Math.floor(Math.min(availableWidth, availableHeight * width / height)));
    arena.style.width = `${boardWidth + frameWidth}px`;
    fitOverlay();
    renderer.resize();
  }

  function updateInterface() {
    const { state } = match;
    const launchReady = Boolean(game.getLaunch(state.players[state.activeId], state.aimAngle, state.arena));
    const signature = [compact, view, state.phase, launchReady, state.activeId, state.roundNumber, state.turnNumber, state.shotCount, state.orbs.length, ...state.players.flatMap(player => [player.alive, player.wins])].join(",");
    if (signature === lastUi) return;
    lastUi = signature;
    page.dataset.view = view;
    page.dataset.compact = compact;
    page.dataset.phase = view === "playing" ? state.phase : view;
    const active = state.players[state.activeId];
    const playing = view === "playing";
    page.style.setProperty("--or-active", active.color);
    page.querySelector("[data-round-label]").textContent = text(view === "lobby" || view === "countdown" ? "localMultiplayer" : "roundNumber", { number: String(state.roundNumber).padStart(2, "0") });
    page.querySelector("[data-player-count]").textContent = text("playerCount", { count: playerCount });
    page.querySelector("[data-shot-count]").textContent = String(state.shotCount).padStart(2, "0");
    page.querySelector("[data-orb-count]").textContent = String(state.orbs.length).padStart(2, "0");
    for (const row of page.querySelectorAll("[data-player]")) {
      const player = state.players[Number(row.dataset.player)];
      row.hidden = !player;
      if (!player) continue;
      row.classList.toggle("is-active", playing && player.alive && player.id === state.activeId);
      row.classList.toggle("is-out", !player.alive);
      row.querySelector("[data-player-status]").textContent = text(view === "lobby" || view === "countdown" ? "ready" : !player.alive ? "out" : player.id === state.winnerId ? "winner" : player.id === state.activeId ? "currentTurn" : "waiting");
      const score = row.querySelector("[data-score]");
      score.setAttribute("aria-label", text("wins", { count: player.wins }));
      score.innerHTML = Array.from({ length: game.rules.targetWins }, (_, index) => `<i class="${index < player.wins ? "is-won" : ""}" aria-hidden="true"></i>`).join("");
    }
    const phase = playing ? state.phase : view;
    fireButton.disabled = !playing || state.phase !== "aiming" || !launchReady;
    page.querySelector("[data-fire-hint]").textContent = text(compact ? "tap" : "space");
    page.querySelector("[data-help-controls]").innerHTML = `${controlHint()}<span>${text("fire")}</span>${compact ? "" : `<kbd>Esc</kbd><span>${text("pause")}</span>`}`;
    page.querySelector("[data-fire-label]").textContent = text(playing && state.phase !== "aiming" ? "shotInProgress" : playing && !launchReady ? "waitForLaunchAngle" : "fire");
    pauseButton.disabled = !["playing", "paused"].includes(view);
    pauseButton.setAttribute("aria-label", text(view === "paused" ? "resume" : "pause"));
    pauseButton.title = text(view === "paused" ? "resume" : "pause");
    canvas.setAttribute("aria-label", text("canvasStatus", { player: `P${active.id + 1}`, orbs: state.orbs.length, phase: text(`${phase}Title`) }));
  }

  function renderOverlay() {
    overlay.hidden = view === "playing";
    if (view === "lobby") {
      overlay.innerHTML = `<section class="or-lobby-card">${orbitMark}<p class="or-eyebrow">${text("localMultiplayer")}</p><h2>${text(compact ? "mobileHeading" : "lobbyHeading")}</h2><p class="or-card-description">${text("lobbyIntroduction")}</p>${compact ? `<p class="or-mobile-note">${text("mobilePlayers")}</p>` : `<div class="or-player-options" role="group" aria-label="${text("choosePlayers")}">${[2, 3, 4].map(count => `<button type="button" data-count="${count}" aria-pressed="${count === playerCount}"><strong>${count}</strong><span>${text("players")}</span></button>`).join("")}</div>`}<button class="or-primary" type="button" data-action="start"><span>${text("startMatch")}</span>${controlHint()}${icon("arrow")}</button><p class="or-card-note">${text(compact ? "mobileHint" : "lobbyHint")}</p></section>`;
    } else if (view === "countdown") {
      overlay.innerHTML = `<section class="or-message-card"><p class="or-eyebrow">${text("getReady")}</p><h2 class="or-countdown" data-countdown>3</h2><p class="or-card-description">${text(compact ? "mobileCountdownHint" : "countdownHint")}</p></section>`;
    } else if (view === "paused") {
      overlay.innerHTML = `<section class="or-message-card">${orbitMark}<p class="or-eyebrow">${text("pausedTitle")}</p><h2>${text("pauseHeading")}</h2><p class="or-card-description">${text("pausedDescription")}</p><button class="or-primary" type="button" data-action="resume"><span>${text("resume")}</span>${compact ? controlHint() : "<kbd>Esc</kbd>"}${icon("arrow")}</button><button class="or-text-button" type="button" data-action="lobby">${text("changePlayers")}</button></section>`;
    } else if (view === "result") {
      const winner = match.state.players[match.state.winnerId];
      const complete = match.state.phase === "match-over";
      overlay.innerHTML = `<section class="or-message-card or-result-card" style="--or-result:${winner.color}"><div class="or-winner-mark">${winner.id + 1}</div><p class="or-eyebrow">${text(complete ? "matchComplete" : "roundComplete")}</p><h2>${text("playerWins", { player: `P${winner.id + 1}` })}</h2><p class="or-card-description">${text(complete ? "matchWonDescription" : compact ? "mobileRoundWonDescription" : "roundWonDescription", { player: winner.name, count: winner.wins })}</p><button class="or-primary" type="button" data-action="next"><span>${text(complete ? "newMatch" : "nextRound")}</span>${controlHint()}${icon("arrow")}</button><button class="or-text-button" type="button" data-action="lobby">${text("changePlayers")}</button></section>`;
    }
    updateInterface();
    fitLayout();
  }

  function processEvents() {
    const events = match.drainEvents();
    for (const name of new Set(events.map(event => event.type))) audio.play(name);
    if (events.some(event => event.type === "turn")) announcement.textContent = text(compact ? "mobileTurnAnnouncement" : "turnAnnouncement", { player: `P${match.state.activeId + 1}` });
    if (["round-over", "match-over"].includes(match.state.phase) && view === "playing") {
      view = "result";
      announcement.textContent = text("playerWins", { player: `P${match.state.winnerId + 1}` });
      renderOverlay();
    }
    updateInterface();
  }

  function selectPlayers(count) {
    if (view !== "lobby" || ![2, 3, 4].includes(count) || (compact && count !== 2)) return;
    playerCount = count;
    if (!compact) { desktopPlayerCount = count; saveSetting("players", count); }
    match = createMatch();
    lastUi = "";
    renderOverlay();
  }

  function beginCountdown() {
    if (view !== "lobby") return;
    view = "countdown";
    countdown = 3;
    countdownTick = 3;
    lastFrame = null;
    renderOverlay();
    audio.play("countdown");
    page.focus({ preventScroll: true });
  }

  function beginRound() {
    if (view === "countdown") match = createMatch();
    else if (!match.nextRound()) return;
    view = "playing";
    lastFrame = null;
    renderOverlay();
    audio.play("start");
    announcement.textContent = text(compact ? "mobileTurnAnnouncement" : "turnAnnouncement", { player: `P${match.state.activeId + 1}` });
    page.focus({ preventScroll: true });
  }

  function showLobby() {
    view = "lobby";
    match = createMatch();
    lastFrame = null;
    renderOverlay();
  }

  function pause() {
    if (view === "countdown") { showLobby(); return; }
    if (view !== "playing") return;
    view = "paused";
    lastFrame = null;
    renderOverlay();
  }

  function resume() {
    if (view !== "paused" || help.open || document.body.classList.contains("is-navigation-open")) return;
    view = "playing";
    lastFrame = null;
    renderOverlay();
    page.focus({ preventScroll: true });
  }

  function shoot() {
    if (view !== "playing") return;
    if (match.fire()) processEvents();
  }

  function updateSound() {
    const button = page.querySelector('[data-action="sound"]');
    button.setAttribute("aria-label", text(muted ? "unmute" : "mute"));
    button.title = text(muted ? "unmute" : "mute");
    button.setAttribute("aria-pressed", String(!muted));
    audio.setMuted(muted);
    saveSetting("muted", muted);
  }

  function handleClick(event) {
    if (event.target === canvas && compact && view === "playing") { audio.unlock(); shoot(); return; }
    const count = event.target.closest("[data-count]");
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!count && !action) return;
    audio.unlock();
    if (count) { selectPlayers(Number(count.dataset.count)); page.focus({ preventScroll: true }); }
    if (action === "start") beginCountdown();
    if (action === "next") beginRound();
    if (action === "fire") { shoot(); page.focus({ preventScroll: true }); }
    if (action === "lobby") { showLobby(); page.focus({ preventScroll: true }); }
    if (action === "pause") view === "paused" ? resume() : pause();
    if (action === "resume") resume();
    if (action === "sound") { muted = !muted; updateSound(); if (!muted) audio.unlock(); }
    if (action === "help") { pause(); help.showModal(); }
    if (action === "close-help") help.close();
    if (action === "fullscreen") {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (page.requestFullscreen) page.requestFullscreen().catch(() => { announcement.textContent = text("fullscreenUnavailable"); });
    }
    if (event.detail > 0 && ["sound", "fullscreen"].includes(action)) page.focus({ preventScroll: true });
  }

  function handleKeyDown(event) {
    if (help.open || document.body.classList.contains("is-navigation-open") || event.ctrlKey || event.altKey || event.metaKey
      || event.target.closest("input, select, textarea, [contenteditable='true']")) return;
    if (event.code === "Escape" && !event.repeat) {
      event.preventDefault();
      view === "paused" ? resume() : pause();
    }
    if (view === "lobby" && ["Digit2", "Digit3", "Digit4"].includes(event.code)) {
      event.preventDefault();
      selectPlayers(Number(event.code.slice(-1)));
    }
    if (event.code !== "Space" || event.target.closest("button, a")) return;
    event.preventDefault();
    if (event.repeat || spaceHeld) return;
    spaceHeld = true;
    audio.unlock();
    if (view === "lobby") beginCountdown();
    else if (view === "result") beginRound();
    else shoot();
  }

  function handleKeyUp(event) { if (event.code === "Space") spaceHeld = false; }
  function suspend() { spaceHeld = false; pause(); }
  function onVisibility() { if (document.hidden) suspend(); }
  function onCompactChange() {
    compact = compactQuery.matches;
    playerCount = compact ? 2 : desktopPlayerCount;
    spaceHeld = false;
    showLobby();
    announcement.textContent = text(compact ? "mobilePlayers" : "choosePlayers");
  }
  const menuObserver = new MutationObserver(() => { if (document.body.classList.contains("is-navigation-open")) suspend(); });
  const layoutObserver = new ResizeObserver(fitLayout);

  function frame(timestamp) {
    if (disposed) return;
    const elapsed = lastFrame === null ? 0 : Math.min(0.05, Math.max(0, (timestamp - lastFrame) / 1000));
    lastFrame = timestamp;
    if (view === "countdown") {
      countdown -= elapsed;
      const remaining = Math.ceil(countdown);
      if (remaining <= 0) beginRound();
      else if (remaining !== countdownTick) {
        countdownTick = remaining;
        overlay.querySelector("[data-countdown]").textContent = remaining;
        audio.play("countdown");
      }
    } else if (view === "playing" || view === "result") {
      match.advance(elapsed);
      processEvents();
    }
    renderer.draw(match.state, { lobby: ["lobby", "countdown"].includes(view), reducedMotion: motionPreference.matches });
    animationId = requestAnimationFrame(frame);
  }

  page.addEventListener("click", handleClick);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", suspend);
  window.addEventListener("resize", fitLayout);
  document.addEventListener("visibilitychange", onVisibility);
  compactQuery.addEventListener("change", onCompactChange);
  menuObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  layoutObserver.observe(layout);
  renderOverlay();
  updateSound();
  animationId = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    cancelAnimationFrame(animationId);
    menuObserver.disconnect();
    layoutObserver.disconnect();
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("keyup", handleKeyUp);
    window.removeEventListener("blur", suspend);
    window.removeEventListener("resize", fitLayout);
    document.removeEventListener("visibilitychange", onVisibility);
    compactQuery.removeEventListener("change", onCompactChange);
    page.removeEventListener("click", handleClick);
    if (help.open) help.close();
    audio.dispose();
  };
}

window.gagunPageModules = window.gagunPageModules || [];
window.gagunPageModules.push({
  id: "orbital", sectionId: "games",
  navKey: "pages.orbital.navLabel", titleKey: "pages.orbital.title",
  theme: { background: "#0b1320", backgroundSoft: "#0b1320", mathOpacity: "0" },
  render: renderOrbital,
});
