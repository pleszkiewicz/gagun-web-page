(() => {
  const tree = window.gagunChristmasTree = {};
  let dependencies;

  // Keep the renderer local to this page. Classic scripts also work with file: hash routing.
  function loadTree() {
    const files = ["generator", "three.bundle", "snow", "scene", "player", "card"];
    dependencies ??= Promise.all(files.map(name => new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/christmas-tree/" + name + ".js?v=5";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    }))).catch(error => {
      dependencies = null;
      throw error;
    });
    return dependencies;
  }

  const icons = {
    tree: '<path d="M12 2 6 10h3l-5 7h16l-5-7h3L12 2ZM12 17v5"/>',
    twig: '<path d="m3 21 17-17M8 16V9m0 7h7m-2-12v7h7"/>',
    frame: '<path d="M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4"/><circle cx="12" cy="12" r="4"/>',
    maximize: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/>',
    minimize: '<path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"/>',
    undo: '<path d="M3 5v6h6M3.3 10.1a9 9 0 1 1 1.4 7.1"/>',
    orbit: '<path d="M10 19c-4.6-.4-8-2.6-8-5.3 0-3 4.5-5.6 10-5.6s10 2.6 10 5.6c0 2.2-2.4 4.1-5.9 5M7 15l3 4-4 2"/><path d="M12 3v11" stroke-dasharray="2 3"/>',
    spark: '<path d="M10 4c1.3 6.9 2.1 8 8.5 9.5C12.2 15 11.4 16 10 22c-1.6-6-2-7-8.5-8.5C7.4 12 8.5 10.9 10 4ZM19 2v6m-3-3h6"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.8 7.8h.1m8.2 0h.1M12 12h.1m-4.3 4.2h.1m8.2 0h.1" stroke-width="2.65"/>',
    tune: '<path d="M3 7h9m4 0h5M3 17h4m4 0h10"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    snowflake: '<path d="M12 1v22M2.5 6.5l19 11M2.5 17.5l19-11M9 3l3 3 3-3M9 21l3-3 3 3M2.8 10.1 7 9 5.9 4.9m12.2 14.2L17 15l4.2-1.1M5.9 19.1 7 15l-4.2-1.1m18.4-3.8L17 9l1.1-4.1"/>',
    playSong: '<path d="M6 4Q6 2 8 3l13 8q1.5 1 0 2L8 21Q6 22 6 20Z"/>',
    pauseSong: '<rect x="5" y="3" width="4.3" height="18" rx="1"/><rect x="14.7" y="3" width="4.3" height="18" rx="1"/>',
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;

  function render(container, { locale, t }) {
    const tr = (key, values) => t("pages.christmasTree." + key, values);
    const controller = new AbortController();
    const { signal } = controller;
    const page = document.createElement("section");
    page.className = "ct-page";
    page.setAttribute("aria-label", tr("title"));
    const get = id => page.querySelector("#ct-" + id);
    const action = (name, image) => `
      <button id="ct-${name}" title="${tr(name)}" aria-label="${tr(name)}">${icon(image)}</button>`;
    const range = (name, min, max, value, step = 1) => `
      <label class="${name === "levels" ? "full-tree" : ""}">
        <span>${tr(name)}<output id="ct-${name}Out" for="ct-${name}"></output></span>
        <input aria-label="${tr(name)}" id="ct-${name}" type="range" min="${min}" max="${max}" value="${value}" step="${step}">
      </label>`;
    const option = (name, image, label = name) => `
      <button id="ct-${name}" class="${name === "auto" ? "" : "full-tree"}" role="switch" aria-checked="true">
        ${icon(image)}${tr(label)}<span></span>
      </button>`;
    page.innerHTML = `
      <div id="ct-scene">
        <div id="ct-area"></div>
        <canvas id="ct-canvas" tabindex="0" aria-label="${tr("canvas")}"></canvas>
        <div id="ct-msg" role="status">${tr("loading")}</div>
      </div>
      <header>
        <div class="ct-brand">
          <img id="ct-logo" alt="" width="44" height="44" decoding="async" referrerpolicy="no-referrer" hidden>
          <svg id="ct-defaultLogo" viewBox="0 0 38 44" aria-hidden="true">
            <path d="M19 3v38M10 15l9-10 9 10M6 25l13-13 13 13M2 36l17-16 17 16M10 36l9-8 9 8"/>
          </svg>
          <h1 id="ct-brandTitle">${tr("title")}</h1>
        </div>
        <div class="ct-actions">
          <button id="ct-music" aria-pressed="false">${icon("playSong")}${icon("pauseSong")}<span></span></button>
          ${action("home", "frame")}
          <button id="ct-full" aria-pressed="false" aria-label="${tr("full")}">${icon("maximize")}${icon("minimize")}</button>
          <button id="ct-settings" aria-label="${tr("show")}" aria-expanded="false" aria-controls="ct-panel">${icon("tune")}</button>
        </div>
      </header>
      <div id="ct-greeting" hidden>
        <div class="ct-flourish" aria-hidden="true">
          <svg viewBox="0 0 30 32"><path d="M15 0C16 12 18 14 29 16C18 18 16 20 15 32C14 20 12 18 1 16C12 14 14 12 15 0Z"/></svg>
        </div>
        <p id="ct-wishes" dir="auto"></p>
      </div>
      <aside id="ct-panel" aria-labelledby="ct-panel-title" aria-hidden="true" inert>
        <div class="ct-panel-heading">
          <h2 id="ct-panel-title">${tr("settings")}</h2>
          ${action("reset", "undo")}
        </div>
        <div class="ct-mode" role="group" aria-label="${tr("model")}">
          <button id="ct-whole" aria-pressed="true">${icon("tree")}${tr("tree")}</button>
          <button id="ct-branch" aria-pressed="false">${icon("twig")}${tr("branch")}</button>
        </div>
        <div class="ct-inputs">
          ${range("levels", 5, 22, 17)}
          ${range("angle", 20, 80, 51)}
          ${range("count", 10000, 700000, 360000, 10000)}
        </div>
        <div class="ct-options">
          ${option("ornaments", "spark")}
          ${option("snow", "snowflake")}
          ${option("auto", "orbit", "rotate")}
        </div>
        <button id="ct-shuffle">${icon("dice")}<span>${tr("shuffleTree")}</span></button>
      </aside>
      <footer>
        <span id="ct-fps" hidden></span><i id="ct-fpsRule" hidden></i>
        <span id="ct-branchCount"></span><i></i><span id="ct-seed"></span>
      </footer>
      <audio id="ct-carol" preload="none"></audio>`;
    container.append(page);

    let scene, player;
    loadTree().then(() => {
      if (signal.aborted) return;
      player = tree.createPlayer({ get, tr });
      const card = tree.createCard({ page, get, tr, player, signal });
      scene = tree.createScene({ page, get, tr, locale, initial: card.initial });
      if (scene) card.connect(scene.configure);
    }).catch(error => {
      if (signal.aborted) return;
      console.error(error);
      get("msg").textContent = tr("loadFailed");
      get("msg").hidden = false;
      get("panel").hidden = get("settings").hidden = get("home").hidden = true;
    });

    return () => {
      controller.abort();
      player?.dispose();
      scene?.dispose();
    };
  }

  window.gagunPageModules = window.gagunPageModules || [];
  window.gagunPageModules.push({
    id: "christmas-tree",
    sectionId: "seasonal",
    hideNavigation: true,
    navKey: "pages.christmasTree.title",
    titleKey: "pages.christmasTree.title",
    render,
  });
})();
