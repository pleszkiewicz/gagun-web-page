const DEFAULT_LOCALE = "en";

const appState = {
  locale: DEFAULT_LOCALE,
  activePageId: "",
  pageCleanup: null,
  collapsedSectionIds: new Set(),
};

const navigationSections = [
  {
    id: "mathematics",
    titleKey: "navigation.sections.mathematics",
  },
  {
    id: "fractals",
    titleKey: "navigation.sections.fractals",
  },
  {
    id: "chemistry",
    titleKey: "navigation.sections.chemistry",
  },
  {
    id: "games",
    titleKey: "navigation.sections.games",
  },
  {
    id: "simulations",
    titleKey: "navigation.sections.simulations",
  },
  {
    id: "seasonal",
    titleKey: "navigation.sections.seasonal",
  },
];

const pageThemeVariables = {
  background: "--page-background",
  backgroundSoft: "--page-background-soft",
  mathColor: "--page-math-color",
  mathOpacity: "--page-math-opacity",
};

const desktopOnlyMediaQueries = [
  window.matchMedia("(max-width: 767px)"),
  window.matchMedia("(hover: none), (pointer: coarse)"),
];

const shell = {
  menuToggle: document.querySelector("#menuToggle"),
  navClose: document.querySelector("#navClose"),
  navScrim: document.querySelector("#navScrim"),
  sideNav: document.querySelector("#siteNavigation"),
  pageList: document.querySelector("#pageList"),
  pageHost: document.querySelector("#pageHost"),
  pageViewport: document.querySelector("#pageViewport"),
};

const pageModules = window.gagunPageModules || [];

function readTranslation(key) {
  return key.split(".").reduce((value, segment) => {
    if (value && Object.hasOwn(value, segment)) {
      return value[segment];
    }
    return undefined;
  }, window.gagunLocales?.[appState.locale]);
}

function t(key, replacements = {}) {
  const template = readTranslation(key);
  const text = typeof template === "string" ? template : key;

  return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, name) => {
    return Object.hasOwn(replacements, name) ? String(replacements[name]) : "";
  });
}

function applyStaticTranslations() {
  document.documentElement.lang = appState.locale;

  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });

  document.querySelectorAll("[data-i18n-title]").forEach((element) => {
    element.title = t(element.dataset.i18nTitle);
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  });
}

function setDocumentTitle(page) {
  document.title = page ? `${t(page.titleKey)} | ${t("app.title")}` : t("app.title");
}

function applyPageTheme(page) {
  Object.values(pageThemeVariables).forEach((property) => {
    shell.pageViewport.style.removeProperty(property);
  });

  shell.pageViewport.dataset.pageId = page?.id || "unavailable";

  Object.entries(page?.theme || {}).forEach(([key, value]) => {
    const property = pageThemeVariables[key];
    if (property) {
      shell.pageViewport.style.setProperty(property, value);
    }
  });
}

function getLegacyHashPageId() {
  const rawHash = window.location.hash.replace(/^#\/?/, "").trim();
  return rawHash ? decodeURIComponent(rawHash) : "";
}

function usesHashRouting() {
  return window.location.protocol === "file:";
}

function getPagePath(page) {
  if (usesHashRouting()) {
    return `#${encodeURIComponent(page.id)}`;
  }

  return `/${encodeURIComponent(page.id)}`;
}

function getPathPageId() {
  if (usesHashRouting()) {
    return getLegacyHashPageId();
  }

  const pathSegments = window.location.pathname.split("/").filter(Boolean);
  const rawPageId = pathSegments.at(-1) || "";

  if (rawPageId === "index.html") {
    return "";
  }

  return rawPageId ? decodeURIComponent(rawPageId) : "";
}

function migrateLegacyHashRoute() {
  if (usesHashRouting()) {
    return;
  }

  const legacyPageId = getLegacyHashPageId();
  const page = pageModules.find((candidate) => candidate.id === legacyPageId);

  if (page) {
    history.replaceState({ pageId: page.id }, "", `${getPagePath(page)}${window.location.search}`);
  }
}

function getActivePage() {
  const pathPageId = getPathPageId();
  if (!pathPageId) {
    return pageModules[0] || null;
  }
  return pageModules.find((page) => page.id === pathPageId) || null;
}

function navigateToPage(page) {
  const nextPath = getPagePath(page);

  if (usesHashRouting()) {
    if (window.location.hash !== nextPath) {
      window.location.hash = nextPath;
      return;
    }

    renderActivePage();
    return;
  }

  if (window.location.pathname !== nextPath || window.location.hash) {
    history.pushState({ pageId: page.id }, "", nextPath);
  }

  renderActivePage();
}

function handleLegacyHashChange() {
  migrateLegacyHashRoute();
  renderActivePage();
}

function setNavigationInteractivity(isInteractive) {
  if ("inert" in shell.sideNav) {
    shell.sideNav.inert = !isInteractive;
  }

  shell.sideNav.querySelectorAll("a, button").forEach((element) => {
    if (isInteractive) {
      const originalTabIndex = element.dataset.originalTabIndex;
      if (originalTabIndex === "") {
        element.removeAttribute("tabindex");
      } else if (originalTabIndex !== undefined) {
        element.setAttribute("tabindex", originalTabIndex);
      }
      delete element.dataset.originalTabIndex;
      return;
    }

    if (!Object.hasOwn(element.dataset, "originalTabIndex")) {
      element.dataset.originalTabIndex = element.getAttribute("tabindex") ?? "";
    }
    element.tabIndex = -1;
  });
}

function openNavigation() {
  shell.navScrim.hidden = false;
  setNavigationInteractivity(true);
  shell.sideNav.setAttribute("aria-hidden", "false");
  shell.menuToggle.setAttribute("aria-expanded", "true");
  document.body.classList.add("is-navigation-open");
  shell.sideNav.querySelector("a, button")?.focus();
}

function closeNavigation({ restoreFocus = true } = {}) {
  shell.navScrim.hidden = true;
  setNavigationInteractivity(false);
  shell.sideNav.setAttribute("aria-hidden", "true");
  shell.menuToggle.setAttribute("aria-expanded", "false");
  document.body.classList.remove("is-navigation-open");

  if (restoreFocus) {
    shell.menuToggle.focus();
  } else {
    shell.pageViewport.focus({ preventScroll: true });
  }
}

function createPageLink(page) {
  const link = document.createElement("a");
  link.className = "page-link";
  link.href = getPagePath(page);

  const label = document.createElement("span");
  label.className = "page-link-label";
  label.textContent = t(page.navKey);
  link.append(label);

  if (page.requiresDesktop) {
    const isUnavailable = isDesktopOnlyPageUnavailable(page);

    link.classList.add("is-desktop-only");
    link.classList.toggle("is-unavailable", isUnavailable);
    link.setAttribute("title", t("navigation.desktopOnlyMenuHint"));
    link.setAttribute(
      "aria-label",
      `${t(page.navKey)}. ${t("navigation.desktopOnlyMenuHint")}`,
    );

    if (isUnavailable) {
      const badge = document.createElement("span");
      badge.className = "page-link-badge";
      badge.textContent = t("navigation.desktopBadge");
      link.append(badge);
    }
  }

  if (page.id === appState.activePageId) {
    link.classList.add("is-active");
    link.setAttribute("aria-current", "page");
  }

  link.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    event.preventDefault();
    navigateToPage(page);
    closeNavigation({ restoreFocus: false });
  });
  return link;
}

function compareNavigationLabels(first, second) {
  return new Intl.Collator(appState.locale, { sensitivity: "base" }).compare(first, second);
}

function getSectionedPages() {
  const pagesBySection = new Map(navigationSections.map((section) => [section.id, []]));

  pageModules.forEach((page) => {
    const sectionId = page.sectionId || "mathematics";
    const sectionPages = pagesBySection.get(sectionId) || pagesBySection.get("mathematics");

    sectionPages.push(page);
  });

  return navigationSections
    .map((section) => ({
      ...section,
      pages: [...(pagesBySection.get(section.id) || [])].sort((firstPage, secondPage) =>
        compareNavigationLabels(t(firstPage.navKey), t(secondPage.navKey)),
      ),
    }))
    .filter((section) => section.pages.length > 0)
    .sort((firstSection, secondSection) =>
      compareNavigationLabels(t(firstSection.titleKey), t(secondSection.titleKey)),
    );
}

function renderNavigationSection(section) {
  const isExpanded = !appState.collapsedSectionIds.has(section.id);
  const pagesId = `nav-section-pages-${section.id}`;

  const sectionElement = document.createElement("section");
  sectionElement.className = "nav-section";
  sectionElement.classList.toggle("is-collapsed", !isExpanded);

  const toggle = document.createElement("button");
  toggle.className = "nav-section-toggle";
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", String(isExpanded));
  toggle.setAttribute("aria-controls", pagesId);

  const label = document.createElement("span");
  label.textContent = t(section.titleKey);

  const chevron = document.createElement("span");
  chevron.className = "nav-section-chevron";
  chevron.setAttribute("aria-hidden", "true");

  const pages = document.createElement("div");
  pages.className = "nav-section-pages";
  pages.id = pagesId;
  pages.hidden = !isExpanded;
  section.pages.forEach((page) => pages.append(createPageLink(page)));

  toggle.append(label, chevron);
  toggle.addEventListener("click", () => {
    const nextIsExpanded = toggle.getAttribute("aria-expanded") !== "true";

    toggle.setAttribute("aria-expanded", String(nextIsExpanded));
    pages.hidden = !nextIsExpanded;
    sectionElement.classList.toggle("is-collapsed", !nextIsExpanded);

    if (nextIsExpanded) {
      appState.collapsedSectionIds.delete(section.id);
    } else {
      appState.collapsedSectionIds.add(section.id);
    }
  });

  sectionElement.append(toggle, pages);
  shell.pageList.append(sectionElement);
}

function renderNavigation(page) {
  const hidden = Boolean(page?.hideNavigation);
  shell.menuToggle.hidden = hidden;
  shell.sideNav.hidden = hidden;
  shell.pageList.replaceChildren();
  if (hidden) {
    if (document.body.classList.contains("is-navigation-open")) {
      closeNavigation({ restoreFocus: false });
    }
    return;
  }

  getSectionedPages().forEach(renderNavigationSection);
  setNavigationInteractivity(document.body.classList.contains("is-navigation-open"));
}

function showUnavailablePage() {
  const emptyState = document.createElement("section");
  emptyState.className = "empty-page";

  const heading = document.createElement("h1");
  heading.textContent = t("navigation.unavailableTitle");

  const message = document.createElement("p");
  message.textContent = t("navigation.unavailableMessage");

  emptyState.append(heading, message);
  shell.pageHost.replaceChildren(emptyState);
  setDocumentTitle(null);
}

function isDesktopOnlyPageUnavailable(page) {
  return Boolean(page?.requiresDesktop && desktopOnlyMediaQueries.some((query) => query.matches));
}

function showDesktopOnlyPage(page) {
  const emptyState = document.createElement("section");
  emptyState.className = "desktop-only-page";

  const panel = document.createElement("div");
  panel.className = "desktop-only-panel";

  const heading = document.createElement("h1");
  heading.textContent = t(page.desktopOnlyTitleKey || "navigation.desktopOnlyTitle");

  const message = document.createElement("p");
  message.textContent = t(page.desktopOnlyMessageKey || "navigation.desktopOnlyMessage", {
    page: t(page.titleKey),
  });

  panel.append(heading, message);
  emptyState.append(panel);
  shell.pageHost.replaceChildren(emptyState);
  setDocumentTitle(page);
}

function renderActivePage() {
  const page = getActivePage();

  if (appState.pageCleanup) {
    appState.pageCleanup();
    appState.pageCleanup = null;
  }

  appState.activePageId = page?.id || "";
  applyPageTheme(page);
  renderNavigation(page);

  if (!page) {
    showUnavailablePage();
    return;
  }

  if (isDesktopOnlyPageUnavailable(page)) {
    showDesktopOnlyPage(page);
    return;
  }

  const pageContext = {
    locale: appState.locale,
    t,
  };

  shell.pageHost.replaceChildren();
  setDocumentTitle(page);
  const result = page.render(shell.pageHost, pageContext);

  if (typeof result === "function") {
    appState.pageCleanup = result;
  }

  shell.pageViewport.focus({ preventScroll: true });
}

function setLocale(locale) {
  if (!window.gagunLocales?.[locale]) return;

  appState.locale = locale;
  applyStaticTranslations();
  renderActivePage();
}

window.gagunApp = {
  get locale() {
    return appState.locale;
  },
  setLocale,
  t,
};

migrateLegacyHashRoute();
applyStaticTranslations();
renderActivePage();
setNavigationInteractivity(false);

shell.menuToggle.addEventListener("click", openNavigation);
shell.navClose.addEventListener("click", closeNavigation);
shell.navScrim.addEventListener("click", () => closeNavigation());

window.addEventListener("popstate", renderActivePage);
window.addEventListener("hashchange", handleLegacyHashChange);

desktopOnlyMediaQueries.forEach((query) => {
  query.addEventListener("change", () => {
    const page = getActivePage();
    if (page?.requiresDesktop) {
      renderActivePage();
    } else {
      renderNavigation(page);
    }
  });
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("is-navigation-open")) {
    closeNavigation();
  }
});
