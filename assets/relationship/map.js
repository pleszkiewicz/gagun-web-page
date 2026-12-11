(function (root) {
  "use strict";
  function create({ svg, zoomIn, zoomOut, fitButton, tr, onPerson, onRelation, onMove, onChange }) {
    const svgNS = "http://www.w3.org/2000/svg", controller = new AbortController();
    const nodeElements = new Map(), linkElements = new Map();
    const nodesLayer = svg.querySelector('[data-rs="nodes"]'), linksLayer = svg.querySelector('[data-rs="links"]');
    const camera = { x: 500, y: 350, zoom: 1, width: 800, height: 500 };
    const palette = ["#378e83", "#8a66b6", "#b08948", "#4a91b3", "#bd6f87", "#6e82af"];
    let last = null, selection = null, signature = "", visibleSignature = "", goal = null, automatic = true, drag = null, keyboard = null;
    const listen = (element, type, callback, options = {}) => element.addEventListener(type, callback, { ...options, signal: controller.signal });
    const attribute = (element, key, value) => element.setAttribute(key, value);
    function make(tag, attributes = {}) {
      const element = document.createElementNS(svgNS, tag);
      for (const [key, value] of Object.entries(attributes)) attribute(element, key, value);
      return element;
    }
    function project(point) { return { x: (point.x - camera.x) * camera.zoom + camera.width / 2, y: (point.y - camera.y) * camera.zoom + camera.height / 2 }; }
    function world(point) { return { x: (point.x - camera.width / 2) / camera.zoom + camera.x, y: (point.y - camera.height / 2) / camera.zoom + camera.y }; }
    function pointer(event) { const rect = svg.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; }
    function bounded(point) { return { x: Math.max(-10000, Math.min(10000, point.x)), y: Math.max(-10000, Math.min(10000, point.y)) }; }
    function visiblePeople() {
      if (!last) return [];
      let people = last.people.filter(person => person.active);
      if (selection?.focus && selection.tab === "person") {
        const ids = new Set([selection.person]);
        for (const relation of last.relations) if (relation.active && [relation.source, relation.target].includes(selection.person)) { ids.add(relation.source); ids.add(relation.target); }
        people = people.filter(person => ids.has(person.id));
      }
      return people;
    }
    function fit() {
      const people = visiblePeople();
      if (!people.length) return;
      const xs = people.map(p => p.x), ys = people.map(p => p.y);
      const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      goal = { x: (left + right) / 2, y: (top + bottom) / 2 + 10,
        zoom: Math.max(0.01, Math.min(1.3, (camera.width - 130) / Math.max(240, right - left), (camera.height - 155) / Math.max(220, bottom - top))) };
      automatic = true;
      onChange();
    }
    function zoom(factor, point = { x: camera.width / 2, y: camera.height / 2 }) {
      const anchor = world(point);
      camera.zoom = Math.max(0.01, Math.min(3, camera.zoom * factor));
      camera.x = anchor.x - (point.x - camera.width / 2) / camera.zoom;
      camera.y = anchor.y - (point.y - camera.height / 2) / camera.zoom;
      automatic = false; goal = null;
      onChange();
    }
  function coil(a, b, neutral, radius) {
    const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
    const inset = radius + 4;
    if (distance < inset * 2 + 5) return `M${a.x},${a.y} L${b.x},${b.y}`;
    const ux = dx / distance, uy = dy / distance;
    const start = { x: a.x + ux * inset, y: a.y + uy * inset };
    const end = { x: b.x - ux * inset, y: b.y - uy * inset };
    if (neutral) return `M${start.x},${start.y} L${end.x},${end.y}`;
    const length = distance - inset * 2, lead = Math.min(8, length / 4), count = Math.max(3, Math.min(16, Math.floor(length / 12)));
    let path = `M${start.x},${start.y} L${start.x + ux * lead},${start.y + uy * lead}`;
    for (let index = 1; index < count * 2; index++) {
      const progress = lead + (length - lead * 2) * index / (count * 2);
      const offset = (index % 2 ? 1 : -1) * Math.min(4, length / 5);
      path += ` L${start.x + ux * progress - uy * offset},${start.y + uy * progress + ux * offset}`;
    }
    return `${path} L${end.x - ux * lead},${end.y - uy * lead} L${end.x},${end.y}`;
  }

  function placeNames(positions, radius) {
    const occupied = [...positions.values()].map((point) => ({ x: point.x - radius - 3, y: point.y - radius - 3, w: (radius + 3) * 2, h: (radius + 3) * 2 }));
    const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    for (const [id, point] of positions) {
      const group = nodeElements.get(id), name = group.querySelector(".rs-node-name");
      const width = name.getComputedTextLength() + 8;
      const offsets = [[0, radius + 22], [0, -radius - 12], [radius + 12 + width / 2, 4], [-radius - 12 - width / 2, 4], [0, radius + 42], [0, -radius - 32], [radius + 12 + width / 2, 24], [-radius - 12 - width / 2, 24]];
      let chosen = null, bestScore = Infinity;
      for (const [x, y] of offsets) {
        const box = { x: point.x + x - width / 2, y: point.y + y - 14, w: width, h: 20 };
        const outside = box.x < 5 || box.x + box.w > camera.width - 5 || box.y < 5 || box.y + box.h > camera.height - 42;
        const score = (outside ? 100000 : 0) + occupied.reduce((sum, other) => sum + overlap(box, other), 0);
        if (score < bestScore) { chosen = { x, y, box }; bestScore = score; }
        if (score === 0) break;
      }
      name.setAttribute("x", chosen.x); name.setAttribute("y", chosen.y);
      occupied.push(chosen.box);
    }
  }


    function build(snapshot) {
      release(); nodesLayer.replaceChildren(); linksLayer.replaceChildren(); nodeElements.clear(); linkElements.clear();
      for (const relation of snapshot.relations) {
        const group = make("g", { class: "rs-link", "data-relation": relation.id });
        const visible = make("path", { class: "rs-coil", fill: "none" });
        const hit = make("path", { class: "rs-link-hit", fill: "none", role: "button", tabindex: "0" });
        const title = make("title"); group.append(title, visible, hit); linksLayer.append(group);
        linkElements.set(relation.id, { group, visible, hit, title });
      }
      for (const person of snapshot.people) {
        const group = make("g", { class: "rs-node", "data-person": person.id, "data-role": person.role, role: "button", tabindex: "0", "aria-label": `${person.name}, ${tr(`roles.${person.role}`)}` });
        if (person.group) {
          const hash = [...person.group].reduce((value, char) => (value * 31 + char.charCodeAt(0)) | 0, 0);
          group.style.setProperty("--rs-node", palette[Math.abs(hash) % palette.length]);
        }
        const halo = make("circle", { r: "29", class: "rs-node-halo" }), circle = make("circle", { r: "22", class: "rs-node-circle" });
        const initials = make("text", { y: "5", "text-anchor": "middle", class: "rs-node-initials", "aria-hidden": "true" });
        initials.textContent = person.name.split(/\s+/).slice(-2).map(part => [...part][0]).join("");
        const name = make("text", { y: "45", "text-anchor": "middle", class: "rs-node-name", "aria-hidden": "true" });
        name.textContent = person.name.length > 18 ? `${person.name.slice(0, 17)}…` : person.name;
        const title = make("title"); title.textContent = `${person.name} · ${tr(`roles.${person.role}`)}${person.group ? ` · ${person.group}` : ""}`;
        group.append(title, halo, circle, initials, name); nodesLayer.append(group); nodeElements.set(person.id, group);
      }
    }
    function render(snapshot, nextSelection) {
      last = snapshot; selection = nextSelection;
      svg.classList.toggle("rs-hide-names", selection.showNames === false);
      const nextSignature = JSON.stringify([snapshot.people.map(p => [p.id, p.name, p.role, p.group]), snapshot.relations.map(r => [r.id, r.source, r.target])]);
      if (signature !== nextSignature) { signature = nextSignature; build(snapshot); }
      const people = visiblePeople(), ids = new Set(people.map(person => person.id));
      const nextVisible = JSON.stringify([...ids]);
      if (nextVisible !== visibleSignature) { visibleSignature = nextVisible; if (automatic) fit(); }
      let moving = false;
      if (goal) for (const key of ["x", "y", "zoom"]) {
        const delta = goal[key] - camera[key];
        if (Math.abs(delta) > (key === "zoom" ? 0.0001 : 0.05)) { camera[key] += delta * 0.22; moving = true; }
        else camera[key] = goal[key];
      }
      const positions = new Map(people.map(person => [person.id, project(person)])), radius = Math.max(10, Math.min(22, 30 * camera.zoom));
      const activeRelation = snapshot.relations.find(relation => relation.id === selection.relation);
      for (const person of snapshot.people) {
        const element = nodeElements.get(person.id), point = positions.get(person.id);
        element.style.display = point ? "" : "none";
        if (!point) continue;
        attribute(element, "transform", `translate(${point.x},${point.y})`);
        attribute(element.querySelector(".rs-node-circle"), "r", radius); attribute(element.querySelector(".rs-node-halo"), "r", radius + 6);
        element.querySelector(".rs-node-initials").style.fontSize = `${Math.max(9, Math.min(14, radius * 0.68))}px`;
        const selected = selection.tab === "person" ? person.id === selection.person : activeRelation && [activeRelation.source, activeRelation.target].includes(person.id);
        element.classList.toggle("is-selected", Boolean(selected)); attribute(element, "aria-pressed", String(Boolean(selected)));
      }
      for (const relation of snapshot.relations) {
        const { group, visible, hit, title } = linkElements.get(relation.id);
        const shown = relation.active && ids.has(relation.source) && ids.has(relation.target);
        group.style.display = shown ? "" : "none";
        if (!shown) continue;
        const strength = relation.effectiveStrength, magnitude = Math.abs(strength);
        const kind = strength < 0 ? "repulsion" : strength > 0 ? "bond" : "neutral";
        const path = coil(positions.get(relation.source), positions.get(relation.target), kind === "neutral", radius);
        attribute(visible, "d", path); attribute(hit, "d", path);
        visible.style.strokeWidth = kind === "neutral" ? 1.4 : 1 + magnitude / 100 * 2.8;
        visible.style.opacity = kind === "neutral" ? 0.6 : 0.2 + magnitude / 100 * 0.8;
        group.classList.toggle("is-selected", selection.tab === "relation" ? relation.id === selection.relation : [relation.source, relation.target].includes(selection.person));
        group.classList.toggle("is-neutral", kind === "neutral"); group.classList.toggle("is-animated", relation.animation.enabled);
        group.classList.toggle("is-repulsion", kind === "repulsion");
        const a = snapshot.people.find(p => p.id === relation.source), b = snapshot.people.find(p => p.id === relation.target);
        const value = Number(strength.toFixed(1));
        const label = `${a.name} ↔ ${b.name} · ${tr(kind)} · ${value > 0 ? "+" : ""}${value}/100`;
        attribute(hit, "aria-label", label); title.textContent = label;
      }
      if (selection.showNames !== false) placeNames(positions, radius);
      return moving;
    }
    function release() {
      const active = drag; drag = null;
      if (active?.person && active.grabbed) onMove(active.person, null, "release");
      if (active && svg.hasPointerCapture(active.id)) svg.releasePointerCapture(active.id);
      if (keyboard) onMove(keyboard, null, "release");
      keyboard = null; svg.classList.remove("is-dragging");
    }
    listen(zoomIn, "click", () => zoom(1.2)); listen(zoomOut, "click", () => zoom(1 / 1.2)); listen(fitButton, "click", fit);
    listen(svg, "wheel", event => { event.preventDefault(); zoom(Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.002), pointer(event)); }, { passive: false });
    listen(svg, "pointerdown", event => {
      if (event.button !== 0 || drag) return;
      const person = event.target.closest("[data-person]");
      if (!person && event.target.closest("[data-relation]")) return;
      const point = pointer(event);
      let offset = null;
      if (person) {
        onPerson(person.dataset.person);
        const current = last.people.find(item => item.id === person.dataset.person), start = world(point);
        offset = { x: start.x - current.x, y: start.y - current.y };
      }
      else { automatic = false; goal = null; }
      drag = { id: event.pointerId, person: person?.dataset.person, grabbed: false, offset, point, center: { x: camera.x, y: camera.y } };
      svg.setPointerCapture(event.pointerId); svg.classList.add("is-dragging");
    });
    listen(svg, "pointermove", event => {
      if (!drag || drag.id !== event.pointerId) return;
      const point = pointer(event);
      if (drag.person) {
        if (!drag.grabbed && Math.hypot(point.x - drag.point.x, point.y - drag.point.y) < 3) return;
        const destination = world(point);
        onMove(drag.person, bounded({ x: destination.x - drag.offset.x, y: destination.y - drag.offset.y }), drag.grabbed ? "move" : "grab");
        drag.grabbed = true;
      }
      else { camera.x = drag.center.x - (point.x - drag.point.x) / camera.zoom; camera.y = drag.center.y - (point.y - drag.point.y) / camera.zoom; }
      onChange();
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) listen(svg, type, event => { if (drag?.id === event.pointerId) release(); });
    listen(svg, "click", event => { const relation = event.target.closest("[data-relation]"); if (relation) onRelation(relation.dataset.relation); });
    listen(svg, "keydown", event => {
      const person = event.target.closest("[data-person]"), relation = event.target.closest("[data-relation]");
      if (["Enter", " "].includes(event.key)) { event.preventDefault(); if (person) onPerson(person.dataset.person); else if (relation) onRelation(relation.dataset.relation); }
      const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (person && directions[event.key]) {
        event.preventDefault(); const id = person.dataset.person, current = last.people.find(p => p.id === id), direction = directions[event.key];
        onPerson(id); keyboard = id; onMove(id, bounded({ x: current.x + direction[0] * 16 / camera.zoom, y: current.y + direction[1] * 16 / camera.zoom }), "grab");
      }
    });
    listen(window, "keyup", event => { if (event.key.startsWith("Arrow") && keyboard) { onMove(keyboard, null, "release"); keyboard = null; } });
    listen(window, "keydown", event => { if (event.key === "Escape") release(); }); listen(window, "blur", release);
    const observer = new ResizeObserver(() => {
      const rect = svg.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      camera.width = rect.width; camera.height = rect.height; attribute(svg, "viewBox", `0 0 ${rect.width} ${rect.height}`); fit();
    });
    observer.observe(svg);
    return { render, fit, release, get center() { return { x: camera.x, y: camera.y }; }, dispose() { release(); controller.abort(); observer.disconnect(); } };
  }
  root.gagunRelationshipMap = Object.freeze({ create });
}(window));
