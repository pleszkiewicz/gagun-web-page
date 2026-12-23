window.gagunChristmasTree.createCard = function createCard({ page, get, tr, player, signal }) {
  const keys = ["title", "color", "icon", "wishes", "message", "card", "snow", "music", "rotate"];
  const settings = get("settings");
  const panel = get("panel");
  const greeting = get("greeting");
  const wishes = get("wishes");
  const image = get("logo");
  const defaultTitle = document.title;
  const portrait = matchMedia("(max-aspect-ratio: 1/1)");
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let params = new URLSearchParams(location.search);
  let onUpdate;

  function read(key) {
    const value = (params.get(key) || "").trim();
    if (value.length > 1 && ["'", '"'].includes(value[0]) && value[0] === value.at(-1)) {
      return value.slice(1, -1).trim();
    }
    return value;
  }

  function flag(key, fallback) {
    const value = read(key).toLowerCase();
    if (["1", "on", "true"].includes(value)) return true;
    if (["0", "off", "false"].includes(value)) return false;
    return fallback;
  }

  function setLogo(show) {
    image.hidden = !show;
    get("defaultLogo").toggleAttribute("hidden", show);
  }

  function setIcon(src) {
    setLogo(false);
    image.removeAttribute("src");
    if (!src) return;
    let url;
    try {
      url = new URL(src, document.baseURI);
    } catch {
      return;
    }
    const localFile = location.protocol === "file:" && url.protocol === "file:" &&
      !url.host && !/^(?:[a-z]+:|[\\/])/i.test(src);
    if ((!localFile && !["https:", "http:"].includes(url.protocol)) || url.username || url.password) return;
    image.onload = () => setLogo(image.naturalWidth > 0);
    image.onerror = () => setLogo(false);
    image.src = url.href;
  }

  function theme(hex) {
    const names = ["center", "mid", "edge", "far", "primary", "tint", "panelA", "panelB", "barbase", "accentText"];
    if (!/^[0-9a-f]{6}$/i.test(hex)) {
      for (const name of names) page.style.removeProperty("--" + name);
      return [.46, .79, .71];
    }
    const base = hex.match(/../g).map(s => parseInt(s, 16));
    const mix = (under, weight) => base.map((c, i) => Math.round(c * weight + under[i] * (1 - weight)));
    const tones = [
      mix([20,25,33], .26), mix([10,14,21], .145), mix([4,7,12], .06), mix([7,10,14], .087),
      mix([255,255,255], .42), mix([18,30,36], .17), mix([14,24,32], .115), mix([9,17,23], .078),
      mix([40,53,60], .16), mix([2,8,13], .085),
    ];
    names.forEach((name, i) => page.style.setProperty("--" + name, "rgb(" + tones[i].join(",") + ")"));
    return tones[4].map(c => c / 255);
  }

  function setOpen(open) {
    if (!open && panel.contains(document.activeElement)) settings.focus({ preventScroll: true });
    panel.inert = !open;
    panel.setAttribute("aria-hidden", String(!open));
    page.classList.toggle("is-open", open);
    settings.setAttribute("aria-expanded", String(open));
    settings.title = tr(open ? "hide" : "show");
    settings.setAttribute("aria-label", settings.title);
    greeting.inert = open;
  }

  settings.onclick = () => setOpen(!page.classList.contains("is-open"));
  get("canvas").addEventListener("pointerdown", () => {
    if (portrait.matches) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !document.body.classList.contains("is-navigation-open")) setOpen(false);
  }, { signal });

  const full = get("full");
  function syncFullscreen() {
    const expanded = !!document.fullscreenElement;
    full.setAttribute("aria-pressed", String(expanded));
    full.title = tr(expanded ? "exitFull" : "full");
    full.setAttribute("aria-label", full.title);
  }
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      full.hidden = true;
    }
  };
  syncFullscreen();
  document.addEventListener("fullscreenchange", syncFullscreen, { signal });

  function fit() {
    if (signal.aborted || greeting.hidden) return;
    // Keep long messages readable and let the text scroll at the minimum size.
    const minimum = portrait.matches ? 20 : 22;
    wishes.style.fontSize = "";
    let size = parseFloat(getComputedStyle(wishes).fontSize);
    while (size > minimum && wishes.scrollHeight > wishes.clientHeight + 1) {
      size = Math.max(minimum, size - 2);
      wishes.style.fontSize = size + "px";
    }
    page.style.setProperty("--greeting-height", greeting.offsetHeight + "px");
  }

  function apply(changed) {
    const text = params.has("wishes") ? params.get("wishes").trim() : read("message");
    const config = {
      title: read("title") || tr("title"), color: read("color").replace(/^#/, ""),
      icon: read("icon"), wishes: text, card: flag("card", !!text),
      snow: flag("snow", motion), rotate: flag("rotate", motion), music: flag("music", true),
    };
    document.title = read("title") || defaultTitle;
    get("brandTitle").textContent = config.title;
    if (changed.includes("icon")) setIcon(config.icon);
    config.tint = theme(config.color);
    wishes.textContent = text;
    greeting.hidden = !text;
    page.classList.toggle("with-wishes", !!text);
    if (changed.some(key => ["card", "wishes", "message"].includes(key))) {
      setOpen(!config.card && (params.has("card") || !portrait.matches));
    }
    fit();
    if (changed.includes("music")) player.autoplay(config.music);
    onUpdate?.(config, changed);
    return config;
  }

  function updatedParams(changes) {
    const next = new URLSearchParams(params);
    for (const key of keys) {
      if (!Object.hasOwn(changes, key)) continue;
      const value = changes[key];
      if (value == null || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    return next;
  }

  window.Choinka3D = Object.freeze({
    configure(changes = {}) {
      params = updatedParams(changes);
      return apply(Object.keys(changes));
    },
    url(changes = {}) {
      const url = new URL(location.href);
      url.search = updatedParams(changes).toString();
      return url.href;
    },
  });
  signal.addEventListener("abort", () => { delete window.Choinka3D; });
  const panelSize = new ResizeObserver(() => {
    page.style.setProperty("--panel-height", panel.offsetHeight + "px");
  });
  panelSize.observe(panel);
  signal.addEventListener("abort", () => panelSize.disconnect());
  window.addEventListener("resize", fit, { signal });
  const initial = apply(keys);
  document.fonts.ready.then(fit);
  return { initial, connect(callback) { onUpdate = callback; } };
};
