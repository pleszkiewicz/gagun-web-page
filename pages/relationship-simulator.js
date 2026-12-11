function renderRelationshipSimulator(container, { t }) {
  const engine = window.gagunRelationships, scenarios = window.gagunRelationshipScenarios;
  const tr = (key, values) => t(`pages.relationships.${key}`, values);
  const controller = new AbortController(), { signal } = controller;
  let sim = engine.create(scenarios.create()), preset = "family-story", selectedPerson = "adult-a", selectedRelation = "couple", tab = "relation";
  let playing = false, exploring = false, motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let disposed = false, frame = 0, previous = 0, accumulator = 0, importRequest = 0, dirty = true, mapMoving = false;
  let milestones = [];
  let noticeTimer = 0;
  const downloads = new Map();
  container.innerHTML = `
    <section class="rs-page" aria-label="${tr("title")}">
      <header class="rs-header">
        <div class="rs-heading"><p class="rs-eyebrow">${tr("eyebrow")}</p><h1>${tr("title")}</h1><p>${tr("intro")}</p></div>
        <div class="rs-file-tools" role="group" aria-label="${tr("files")}">
          <button type="button" class="rs-button" data-rs="import">${tr("import")}</button><button type="button" class="rs-button rs-primary" data-rs="export">${tr("export")}</button>
          <input type="file" accept=".json,application/json" data-rs="file" hidden>
        </div>
      </header>
      <section class="rs-scenarios" aria-label="${tr("examples")}">
        <label class="rs-field">${tr("examples")}<select data-rs="scenario"></select></label>
        <div><p data-rs="scenarioDescription"></p><p class="rs-field-hint">${tr("fictionNotice")}</p></div>
      </section>
      <div class="rs-layout">
        <div class="rs-workspace">
          <section class="rs-map-card" aria-label="${tr("map")}">
            <header class="rs-map-header"><div><span class="rs-eyebrow">${tr("network")}</span><h2 data-rs="networkTitle"></h2></div><span class="rs-count" data-rs="counts"></span></header>
            <div class="rs-map-wrap">
              <svg class="rs-map" data-rs="map" aria-label="${tr("mapDescription")}" aria-describedby="rsMapHint">
                <defs><pattern id="rsGrid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#d9dce6"></circle></pattern></defs>
                <rect width="100%" height="100%" fill="url(#rsGrid)" pointer-events="none"></rect><g data-rs="links"></g><g data-rs="nodes"></g>
              </svg>
              <p class="rs-empty" data-rs="empty" hidden>${tr("emptyHistory")}</p>
              <div class="rs-view-tools" role="group" aria-label="${tr("view")}"><button type="button" data-rs="zoomIn" aria-label="${tr("zoomIn")}">+</button><button type="button" data-rs="zoomOut" aria-label="${tr("zoomOut")}">−</button><button type="button" data-rs="fit" aria-label="${tr("fit")}">⤢</button></div>
              <div class="rs-map-caption"><span data-rs="motionState"></span><span id="rsMapHint">${tr("dragHint")}</span></div>
            </div>
            <div class="rs-legend" aria-label="${tr("legend")}"><span><i class="rs-legend-line rs-strong"></i>${tr("strong")}</span><span><i class="rs-legend-line rs-weak"></i>${tr("weak")}</span><span><i class="rs-legend-line rs-temporary"></i>${tr("animated")}</span><span><i class="rs-legend-line rs-repulsion"></i>${tr("repulsion")}</span><span><i class="rs-legend-line rs-neutral"></i>${tr("neutral")}</span></div>
            <div class="rs-map-options"><label><input type="checkbox" data-rs="showNames" checked>${tr("showNames")}</label><label><input type="checkbox" data-rs="focus">${tr("focusPerson")}</label></div>
          </section>
          <section class="rs-timeline" aria-label="${tr("timeline")}">
            <div class="rs-timeline-heading"><div><h2>${tr("timeline")}</h2><p data-rs="chapter"></p></div><output data-rs="timeLabel" for="rsTime"></output></div>
            <div class="rs-timeline-controls"><button type="button" class="rs-button rs-primary" data-rs="play">${tr("playTime")}</button><input id="rsTime" data-rs="time" type="range" min="0" max="36" step="0.01" value="0" aria-label="${tr("scenarioTime")}"></div>
            <div class="rs-milestones" data-rs="milestones" aria-label="${tr("milestones")}"></div>
            <div class="rs-motion-tools"><button type="button" class="rs-text-button" data-rs="motion"></button><button type="button" class="rs-text-button" data-rs="reset">${tr("reset")}</button><label>${tr("speed")}<select data-rs="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div>
            <p class="rs-field-hint rs-playback-note">${tr("timeNote")}</p>
          </section>
          <details class="rs-help rs-history-settings"><summary>${tr("historySettings")}</summary><div>
            <form data-rs="settingsForm" class="rs-settings-form"><label class="rs-field">${tr("historyTitle")}<input data-rs="historyTitle" maxlength="80" required></label><label class="rs-field">${tr("historyLength")}<input data-rs="historyLength" type="number" min="1" max="86400" step="any" required></label><label class="rs-field">${tr("timeUnit")}<select data-rs="timeUnit"></select></label><button class="rs-button" type="submit">${tr("saveSettings")}</button></form>
            <form data-rs="eventForm" class="rs-event-form"><label class="rs-field">${tr("eventTime")}<input data-rs="eventTime" type="number" min="0" step="any" value="0" required></label><label class="rs-field">${tr("eventLabel")}<input data-rs="eventLabel" maxlength="100" required></label><button class="rs-button" type="submit">${tr("addEvent")}</button></form><div data-rs="eventsList"></div>
          </div></details>
          <details class="rs-help"><summary>${tr("howItWorks")}</summary><div><p>${tr("physicsHelp")}</p><p>${tr("geometryHelp")}</p><p>${tr("historyHelp")}</p><p>${tr("repulsionHelp")}</p><p>${tr("keyboardHelp")}</p><p>${tr("fileHelp")}</p><button type="button" class="rs-button" data-rs="example">${tr("loadExample")}</button><p>${tr("replaceHint")}</p></div></details>
        </div>
        <aside class="rs-inspector" aria-label="${tr("inspector")}">
          <div class="rs-tabs" role="tablist" aria-label="${tr("edit")}"><button type="button" id="rsPersonTab" role="tab" aria-controls="rsPersonPanel" data-rs="personTab">${tr("personTab")}</button><button type="button" id="rsRelationTab" role="tab" aria-controls="rsRelationPanel" data-rs="relationTab">${tr("relationTab")}</button></div>
          <section id="rsPersonPanel" role="tabpanel" aria-labelledby="rsPersonTab" data-rs="personPanel" hidden>
            <div class="rs-section-heading"><h2>${tr("people")}</h2><button type="button" class="rs-text-button" data-rs="addPerson">+ ${tr("add")}</button></div>
            <label class="rs-field">${tr("choosePerson")}<select data-rs="personList"></select></label>
            <form data-rs="personForm" class="rs-form"><label class="rs-field">${tr("name")}<input data-rs="personName" maxlength="48" required autocomplete="off"></label><label class="rs-field">${tr("role")}<select data-rs="personRole"></select></label>
              <label class="rs-field">${tr("group")}<input data-rs="personGroup" maxlength="24"></label><label class="rs-field">${tr("appearsAt")}<input data-rs="appearsAt" type="number" min="0" step="any" required></label>
              <button type="button" class="rs-text-button" data-rs="personArrival">${tr("goToArrival")}</button><p class="rs-field-hint">${tr("roleHint")}</p>
              <button type="submit" class="rs-button rs-primary">${tr("savePerson")}</button><button type="button" class="rs-text-button rs-danger" data-rs="removePerson">${tr("removePerson")}</button>
            </form><div class="rs-person-connections"><h3>${tr("connections")}</h3><div data-rs="personConnections"></div></div>
          </section>
          <section id="rsRelationPanel" role="tabpanel" aria-labelledby="rsRelationTab" data-rs="relationPanel">
            <div class="rs-section-heading"><h2>${tr("relations")}</h2><button type="button" class="rs-text-button" data-rs="addRelation">+ ${tr("add")}</button></div>
            <label class="rs-field">${tr("chooseRelation")}<select data-rs="relationList"></select></label>
            <form data-rs="relationForm" class="rs-form">
              <div class="rs-pair"><label class="rs-field">${tr("from")}<select data-rs="source"></select></label><span aria-hidden="true">↔</span><label class="rs-field">${tr("to")}<select data-rs="target"></select></label></div>
              <label class="rs-field">${tr("startsAt")}<input data-rs="startsAt" type="number" min="0" step="any" value="0" required></label>
              <div class="rs-force-fields">
                <label class="rs-field">${tr("changeMode")}<select data-rs="changeMode"><option value="static">${tr("constant")}</option><option value="animated">${tr("animated")}</option></select></label>
                <p class="rs-field-hint">${tr("strengthHint")}</p>
                <div data-rs="staticFields" class="rs-force-fields">
                  <label class="rs-range-field" for="rsStrength"><span>${tr("strength")}<output data-rs="strengthOutput" for="rsStrength"></output></span><input id="rsStrength" data-rs="strength" type="range" min="-100" max="100" step="1" value="70" list="rsStrengthStops"></label><datalist id="rsStrengthStops"><option value="-100"></option><option value="0"></option><option value="100"></option></datalist>
                  <label class="rs-range-field" for="rsDistance"><span data-rs="distanceHeading">${tr("distance")}<output data-rs="distanceOutput" for="rsDistance"></output></span><input id="rsDistance" data-rs="distance" type="range" min="70" max="600" step="1" value="140"></label><p class="rs-field-hint">${tr("distanceHint")}</p>
                </div>
                <div data-rs="trackFields" class="rs-track-fields" hidden><p class="rs-field-hint">${tr("pointsHint")}</p><table class="rs-points"><thead><tr><th>${tr("pointTime")}</th><th>${tr("strength")}</th><th>${tr("distanceOrRange")}</th><th><span class="rs-sr-only">${tr("removePoint")}</span></th></tr></thead><tbody data-rs="points"></tbody></table><button type="button" class="rs-text-button" data-rs="addPoint">+ ${tr("addPoint")}</button></div>
              </div>
              <div class="rs-current" data-rs="effective"></div><button type="button" class="rs-text-button" data-rs="relationArrival">${tr("goToConnection")}</button>
              <button type="submit" class="rs-button rs-primary">${tr("saveRelation")}</button><button type="button" class="rs-text-button rs-danger" data-rs="removeRelation">${tr("removeRelation")}</button>
            </form><p class="rs-field-hint rs-unspecified">${tr("unspecifiedHint")}</p>
          </section>
        </aside>
      </div><p class="rs-status" data-rs="status" role="status" aria-live="polite"></p><p class="rs-error" data-rs="error" role="alert" hidden></p>
    </section>`;
  const ui = Object.fromEntries([...container.querySelectorAll("[data-rs]")].map(element => [element.dataset.rs, element]));
  const listen = (element, type, callback) => element.addEventListener(type, callback, { signal });
  const roleLabel = role => tr(`roles.${role}`);
  const formatTime = (time, unit = sim.snapshot().timeline.unit) => tr(`time.${unit}`, { value: Number(time).toFixed(1) });
  function option(value, label) { const result = document.createElement("option"); result.value = value; result.textContent = label; return result; }
  function notice(message, error = false) {
    window.clearTimeout(noticeTimer);
    ui.error.hidden = !error; ui.error.textContent = error ? message : ""; ui.status.textContent = error ? "" : message;
    if (!error) noticeTimer = window.setTimeout(() => { ui.status.textContent = ""; }, 4000);
  }
  function attempt(action) { try { action(); } catch (error) { notice(tr("editError", { detail: error.message.replace(/^[^:]+:\s*/, "") }), true); } }
  function personName(snapshot, id) { return snapshot.people.find(person => person.id === id)?.name || ""; }
  function signed(value) { const rounded = Number(value.toFixed(1)); return `${rounded > 0 ? "+" : ""}${rounded}`; }
  function forceLabel(strength) { return tr(strength < 0 ? "repulsion" : strength > 0 ? "bond" : "neutral"); }
  function connectionSummary(snapshot, relation) {
    return `${personName(snapshot, relation.source === selectedPerson ? relation.target : relation.source)} · ${signed(relation.effectiveStrength)} · ${forceLabel(relation.effectiveStrength)}`;
  }
  function relationLabel(snapshot, relation) { return `${personName(snapshot, relation.source)} ↔ ${personName(snapshot, relation.target)}`; }
  function uniqueId(prefix) {
    const snapshot = sim.snapshot(), existing = new Set([...snapshot.people, ...snapshot.relations, ...snapshot.events].map(item => item.id));
    let index = 1; while (existing.has(`${prefix}-${index}`)) index++; return `${prefix}-${index}`;
  }
  const map = window.gagunRelationshipMap.create({ svg: ui.map, zoomIn: ui.zoomIn, zoomOut: ui.zoomOut, fitButton: ui.fit, tr,
    onChange() { dirty = true; },
    onPerson(id) { selectedPerson = id; tab = "person"; showInspector(); },
    onRelation(id) { selectedRelation = id; tab = "relation"; showInspector(); },
    onMove(id, point, phase) { if (phase !== "release") { playing = false; exploring = true; } sim.move(id, point, phase); dirty = true; },
  });
  function go(time) { map.release(); playing = false; exploring = false; accumulator = 0; sim.seek(Number(time)); dirty = true; }
  function mutate(command) { map.release(); sim.edit(command); preset = ""; playing = false; exploring = false; rebuild(); notice(tr("saved")); }
  function addPointRow(point) {
    const row = document.createElement("tr");
    for (const [key, min, max] of [["time", 0, sim.snapshot().timeline.duration], ["strength", -100, 100], ["distance", 70, 600]]) {
      const cell = document.createElement("td"), input = document.createElement("input");
      input.type = "number"; input.step = "any"; input.min = min; input.max = max; input.required = true; input.value = point[key]; input.dataset.param = key;
      input.setAttribute("aria-label", tr(`pointLabels.${key}`)); cell.append(input); row.append(cell);
    }
    const cell = document.createElement("td"), remove = document.createElement("button"); remove.type = "button"; remove.dataset.removePoint = ""; remove.className = "rs-remove-point"; remove.textContent = "×"; remove.setAttribute("aria-label", tr("removePoint")); cell.append(remove); row.append(cell); ui.points.append(row);
  }
  function readPoints() { return [...ui.points.rows].map(row => Object.fromEntries([...row.querySelectorAll("input")].map(input => [input.dataset.param, Number(input.value)]))); }
  function syncFields() {
    const animated = ui.changeMode.value === "animated", strength = Number(ui.strength.value);
    ui.staticFields.hidden = animated; ui.trackFields.hidden = !animated;
    for (const input of ui.staticFields.querySelectorAll("input")) input.disabled = animated;
    for (const input of ui.trackFields.querySelectorAll("input")) input.disabled = !animated;
    ui.strengthOutput.textContent = `${signed(strength)} / 100`; ui.distanceOutput.textContent = ui.distance.value;
    ui.strength.setAttribute("aria-valuetext", `${signed(strength)} · ${forceLabel(strength)}`);
    ui.distanceHeading.firstChild.nodeValue = tr(strength < 0 ? "repulsionRange" : "distance");
    dirty = true;
  }
  function showInspector() {
    const snapshot = sim.snapshot();
    if (tab !== "person") ui.focus.checked = false;
    ui.personPanel.hidden = tab !== "person"; ui.relationPanel.hidden = tab !== "relation";
    for (const [name, active] of [["personTab", tab === "person"], ["relationTab", tab === "relation"]]) { ui[name].setAttribute("aria-selected", String(active)); ui[name].tabIndex = active ? 0 : -1; }
    const person = snapshot.people.find(item => item.id === selectedPerson);
    if (person) {
      ui.personList.value = person.id; ui.personName.value = person.name; ui.personRole.value = person.role; ui.personGroup.value = person.group; ui.appearsAt.value = person.appearsAt; ui.appearsAt.max = snapshot.timeline.duration;
      ui.removePerson.disabled = snapshot.people.length === 1; ui.personConnections.replaceChildren();
      for (const relation of snapshot.relations.filter(item => [item.source, item.target].includes(person.id))) {
        const button = document.createElement("button"); button.type = "button"; button.className = "rs-connection"; button.dataset.connection = relation.id;
        button.textContent = connectionSummary(snapshot, relation); ui.personConnections.append(button);
      }
      if (!ui.personConnections.childElementCount) ui.personConnections.textContent = tr("noConnections");
    }
    const relation = snapshot.relations.find(item => item.id === selectedRelation);
    let pair = null;
    for (const source of [selectedPerson, ...snapshot.people.map(item => item.id).filter(id => id !== selectedPerson)]) {
      const target = snapshot.people.find(item => item.id !== source && !snapshot.relations.some(edge => [edge.source, edge.target].includes(source) && [edge.source, edge.target].includes(item.id)));
      if (target) { pair = { source, target: target.id }; break; }
    }
    ui.relationList.value = relation ? relation.id : ""; ui.source.value = relation?.source || pair?.source || selectedPerson; ui.target.value = relation?.target || pair?.target || "";
    ui.startsAt.value = relation?.startsAt ?? Number(sim.time.toFixed(2)); ui.startsAt.max = snapshot.timeline.duration;
    ui.strength.value = relation?.strength ?? 70; ui.distance.value = relation?.distance ?? 140; ui.changeMode.value = relation?.animation?.enabled ? "animated" : "static";
    ui.points.replaceChildren(); for (const point of relation?.animation?.keyframes || []) addPointRow(point);
    ui.removeRelation.hidden = !relation; ui.relationArrival.hidden = !relation;
    ui.addRelation.disabled = !pair || snapshot.relations.length >= engine.limits.relations; ui.relationForm.querySelector("[type=submit]").disabled = !relation && ui.addRelation.disabled;
    syncFields();
  }
  function rebuildMilestones(snapshot) {
    const byTime = new Map();
    const add = (time, label) => byTime.set(time, [...(byTime.get(time) || []), label]);
    for (const event of snapshot.events) add(event.time, event.label);
    for (const person of snapshot.people) if (person.appearsAt > 0) add(person.appearsAt, tr("arrivalEvent", { name: person.name }));
    milestones = [...byTime].sort((a, b) => a[0] - b[0]).map(([time, labels]) => ({ time, label: labels.join(" · ") }));
    ui.milestones.replaceChildren();
    for (const event of milestones) {
      const button = document.createElement("button"); button.type = "button"; button.dataset.time = event.time; button.textContent = `${formatTime(event.time, snapshot.timeline.unit)} · ${event.label}`; button.title = button.textContent; ui.milestones.append(button);
    }
    ui.eventsList.replaceChildren();
    for (const event of snapshot.events) {
      const row = document.createElement("div"), label = document.createElement("span"), remove = document.createElement("button"); row.className = "rs-event-row"; label.textContent = `${formatTime(event.time)} · ${event.label}`;
      remove.type = "button"; remove.className = "rs-text-button rs-danger"; remove.dataset.removeEvent = event.id; remove.textContent = tr("removeEvent"); row.append(label, remove); ui.eventsList.append(row);
    }
  }
  function rebuild() {
    const snapshot = sim.snapshot();
    if (!snapshot.people.some(person => person.id === selectedPerson)) selectedPerson = snapshot.people[0].id;
    if (!snapshot.relations.some(relation => relation.id === selectedRelation)) selectedRelation = "";
    ui.networkTitle.textContent = snapshot.title;
    ui.personRole.replaceChildren(...engine.roles.map(role => option(role, roleLabel(role))));
    for (const target of [ui.personList, ui.source, ui.target]) target.replaceChildren(...snapshot.people.map(person => option(person.id, person.name)));
    ui.relationList.replaceChildren(option("", tr("newRelation")), ...snapshot.relations.map(relation => option(relation.id, relationLabel(snapshot, relation))));
    ui.time.max = snapshot.timeline.duration; ui.historyTitle.value = snapshot.title; ui.historyLength.value = snapshot.timeline.duration;
    ui.timeUnit.replaceChildren(...engine.units.map(unit => option(unit, tr(`units.${unit}`)))); ui.timeUnit.value = snapshot.timeline.unit; ui.eventTime.max = snapshot.timeline.duration; ui.eventTime.value = Number(sim.time.toFixed(2));
    ui.scenario.value = preset;
    ui.example.textContent = tr(preset ? "loadExample" : "loadDefault");
    const entry = scenarios.list.find(item => item.id === preset); ui.scenarioDescription.textContent = tr(entry ? `scenarios.${entry.key}.description` : "customHistory");
    rebuildMilestones(snapshot); showInspector(); dirty = true;
  }
  function paint() {
    const snapshot = sim.snapshot(), active = snapshot.people.filter(person => person.active);
    mapMoving = map.render(snapshot, { person: selectedPerson, relation: selectedRelation, tab, focus: ui.focus.checked, showNames: ui.showNames.checked });
    ui.counts.textContent = tr("counts", { active: active.length, people: snapshot.people.length, relations: snapshot.relations.filter(relation => relation.active).length });
    const futureFocus = ui.focus.checked && tab === "person" && !active.some(person => person.id === selectedPerson);
    ui.empty.hidden = active.length > 0 && !futureFocus; ui.empty.textContent = tr(futureFocus ? "futureFocus" : "emptyHistory");
    ui.time.value = snapshot.time; ui.timeLabel.textContent = formatTime(snapshot.time, snapshot.timeline.unit);
    const chapter = milestones.filter(event => event.time <= snapshot.time).at(-1); ui.chapter.textContent = chapter?.label || tr("timelineHint");
    for (const button of ui.milestones.children) button.classList.toggle("is-current", Number(button.dataset.time) === chapter?.time);
    ui.play.textContent = tr(playing ? "pauseTime" : "playTime"); ui.play.setAttribute("aria-pressed", String(playing));
    ui.motion.textContent = tr(motion ? "pauseMotion" : "resumeMotion"); ui.motion.disabled = playing; ui.motion.setAttribute("aria-pressed", String(motion));
    ui.motionState.textContent = tr(playing ? "historyPlayback" : exploring ? "freeExploration" : "historyPreview");
    const relation = snapshot.relations.find(item => item.id === selectedRelation);
    ui.effective.textContent = relation ? !relation.active ? tr("notPresent") : !relation.effectiveStrength ? tr("neutralCurrent") : tr("effective", { kind: forceLabel(relation.effectiveStrength), value: signed(relation.effectiveStrength), parameter: tr(relation.effectiveStrength < 0 ? "repulsionRange" : "distance"), distance: relation.effectiveDistance.toFixed(0) }) : tr(ui.addRelation.disabled ? "noAvailablePair" : "newRelationHint");
    if (tab === "person") for (const button of ui.personConnections.children) {
      const connection = snapshot.relations.find(item => item.id === button.dataset.connection);
      button.textContent = connectionSummary(snapshot, connection);
    }
    dirty = false;
  }
  function loadScenario(id) {
    importRequest++; map.release(); sim = engine.create(scenarios.create(id)); preset = id; selectedPerson = sim.snapshot().people[0].id; selectedRelation = sim.snapshot().relations[0]?.id || "";
    ui.focus.checked = false;
    playing = false; exploring = false; accumulator = 0; rebuild(); map.render(sim.snapshot(), { person: selectedPerson, relation: selectedRelation, tab, focus: ui.focus.checked, showNames: ui.showNames.checked }); map.fit(); notice(tr("exampleLoaded"));
  }
  ui.scenario.replaceChildren(...scenarios.list.map(entry => option(entry.id, tr(`scenarios.${entry.key}.title`))), option("", tr("customOption")));
  listen(ui.scenario, "change", () => { if (ui.scenario.value) loadScenario(ui.scenario.value); else ui.scenario.value = preset; });
  listen(ui.personTab, "click", () => { tab = "person"; showInspector(); }); listen(ui.relationTab, "click", () => { tab = "relation"; showInspector(); });
  for (const button of [ui.personTab, ui.relationTab]) listen(button, "keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); tab = event.key === "Home" ? "person" : event.key === "End" ? "relation" : tab === "person" ? "relation" : "person"; showInspector(); ui[`${tab}Tab`].focus();
  });
  listen(ui.personList, "change", () => { selectedPerson = ui.personList.value; showInspector(); });
  listen(ui.relationList, "change", () => { selectedRelation = ui.relationList.value; showInspector(); });
  listen(ui.personConnections, "click", event => { const button = event.target.closest("[data-connection]"); if (button) { selectedRelation = button.dataset.connection; tab = "relation"; showInspector(); } });
  for (const element of [ui.strength, ui.distance]) listen(element, "input", syncFields);
  listen(ui.changeMode, "change", () => {
    if (ui.changeMode.value === "animated" && ui.points.rows.length < 2) { ui.points.replaceChildren(); for (const time of [0, sim.snapshot().timeline.duration]) addPointRow({ time, strength: Number(ui.strength.value), distance: Number(ui.distance.value) }); }
    syncFields();
  });
  listen(ui.addPoint, "click", () => {
    if (ui.points.rows.length >= engine.limits.keyframes) { notice(tr("pointLimit"), true); return; }
    const points = readPoints(), duration = sim.snapshot().timeline.duration;
    const times = [...new Set([0, ...points.map(point => point.time).filter(Number.isFinite), duration])].sort((a, b) => a - b);
    let start = 0, end = duration;
    for (let i = 1; i < times.length; i++) if (i === 1 || times[i] - times[i - 1] > end - start) { start = times[i - 1]; end = times[i]; }
    const current = sim.snapshot().relations.find(relation => relation.id === selectedRelation);
    addPointRow({ time: Number(((start + end) / 2).toFixed(6)), strength: current?.effectiveStrength ?? Number(ui.strength.value), distance: current?.effectiveDistance ?? Number(ui.distance.value) }); syncFields();
  });
  listen(ui.points, "click", event => { const button = event.target.closest("[data-remove-point]"); if (button) button.closest("tr").remove(); });
  listen(ui.personForm, "submit", event => { event.preventDefault(); attempt(() => mutate({ type: "person", person: { id: selectedPerson, name: ui.personName.value, role: ui.personRole.value, group: ui.personGroup.value, appearsAt: Number(ui.appearsAt.value) } })); });
  listen(ui.addPerson, "click", () => attempt(() => {
    const id = uniqueId("person"); mutate({ type: "person", person: { id, name: tr("newPerson"), role: "other", group: "", appearsAt: Number(sim.time.toFixed(2)), x: Math.max(-10000, Math.min(10000, map.center.x)), y: Math.max(-10000, Math.min(10000, map.center.y)) } });
    selectedPerson = id; tab = "person"; showInspector(); ui.personName.focus(); ui.personName.select(); notice(tr("personAdded"));
  }));
  listen(ui.removePerson, "click", () => attempt(() => mutate({ type: "remove-person", id: selectedPerson })));
  listen(ui.personArrival, "click", () => go(sim.snapshot().people.find(person => person.id === selectedPerson).appearsAt));
  listen(ui.addRelation, "click", () => { selectedRelation = ""; tab = "relation"; showInspector(); ui.source.focus(); });
  listen(ui.relationForm, "submit", event => {
    event.preventDefault(); attempt(() => {
      const relation = { id: selectedRelation || uniqueId("connection"), source: ui.source.value, target: ui.target.value, startsAt: Number(ui.startsAt.value),
        strength: Number(ui.strength.value), distance: Number(ui.distance.value), animation: { enabled: ui.changeMode.value === "animated", keyframes: readPoints() } };
      mutate({ type: "relation", relation }); selectedRelation = relation.id; showInspector();
    });
  });
  listen(ui.removeRelation, "click", () => attempt(() => mutate({ type: "remove-relation", id: selectedRelation })));
  listen(ui.relationArrival, "click", () => {
    const snapshot = sim.snapshot(), relation = snapshot.relations.find(item => item.id === selectedRelation);
    go(Math.max(relation.startsAt, ...snapshot.people.filter(person => [relation.source, relation.target].includes(person.id)).map(person => person.appearsAt)));
  });
  listen(ui.focus, "change", () => { tab = "person"; showInspector(); map.fit(); });
  listen(ui.showNames, "change", () => { dirty = true; });
  listen(ui.motion, "click", () => { motion = !motion; if (motion) exploring = true; accumulator = 0; dirty = true; });
  listen(ui.play, "click", () => { map.release(); if (sim.time >= sim.snapshot().timeline.duration) sim.seek(0); playing = !playing; if (playing) { sim.seek(sim.time); exploring = false; } dirty = true; });
  listen(ui.time, "input", () => go(ui.time.value));
  listen(ui.milestones, "click", event => { const button = event.target.closest("[data-time]"); if (button) go(button.dataset.time); });
  listen(ui.reset, "click", () => { go(0); notice(tr("resetDone")); }); listen(ui.example, "click", () => loadScenario(preset || "family-story"));
  listen(ui.settingsForm, "submit", event => { event.preventDefault(); attempt(() => mutate({ type: "timeline", title: ui.historyTitle.value, timeline: { duration: Number(ui.historyLength.value), unit: ui.timeUnit.value } })); });
  listen(ui.eventForm, "submit", event => { event.preventDefault(); attempt(() => { mutate({ type: "event", event: { id: uniqueId("event"), time: Number(ui.eventTime.value), label: ui.eventLabel.value } }); ui.eventLabel.value = ""; }); });
  listen(ui.eventsList, "click", event => { const button = event.target.closest("[data-remove-event]"); if (button) attempt(() => mutate({ type: "remove-event", id: button.dataset.removeEvent })); });
  listen(document, "visibilitychange", () => { previous = 0; accumulator = 0; map.release(); });
  listen(ui.import, "click", () => ui.file.click());
  listen(ui.file, "change", async () => {
    const file = ui.file.files[0]; ui.file.value = ""; if (!file) return; const request = ++importRequest;
    try {
      if (file.size > engine.limits.fileBytes) throw new Error(tr("fileTooLarge"));
      const parsed = engine.parseJSON(await file.text()); if (disposed || request !== importRequest) return;
      map.release(); sim = engine.create(parsed); preset = ""; selectedPerson = parsed.people[0].id; selectedRelation = parsed.relations[0]?.id || ""; tab = selectedRelation ? "relation" : "person";
      playing = false; exploring = false; accumulator = 0; ui.focus.checked = false; rebuild(); map.render(sim.snapshot(), { person: selectedPerson, relation: selectedRelation, tab, focus: ui.focus.checked, showNames: ui.showNames.checked }); map.fit(); notice(tr("imported"));
    } catch (error) { if (!disposed && request === importRequest) notice(tr("importError", { detail: error.message }), true); }
  });
  listen(ui.export, "click", () => {
    const url = URL.createObjectURL(new Blob([sim.serialize()], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "relationship-history.json"; container.append(anchor); anchor.click(); anchor.remove();
    const timer = window.setTimeout(() => { URL.revokeObjectURL(url); downloads.delete(url); }, 1000); downloads.set(url, timer); notice(tr("exported"));
  });
  rebuild();
  function animate(timestamp) {
    if (disposed) return;
    if (!document.hidden) {
      const delta = previous ? Math.min(0.1, (timestamp - previous) / 1000) : 0; previous = timestamp;
      if (playing) { const end = sim.snapshot().timeline.duration; sim.seek(Math.min(end, sim.time + delta * Number(ui.speed.value))); if (sim.time >= end) playing = false; dirty = true; accumulator = 0; }
      else if (motion && exploring) { accumulator += delta; while (accumulator >= engine.STEP) { sim.step(); accumulator -= engine.STEP; } dirty = true; }
      if (dirty || mapMoving) paint();
    }
    frame = window.requestAnimationFrame(animate);
  }
  frame = window.requestAnimationFrame(animate);
  return () => { if (disposed) return; disposed = true; map.dispose(); controller.abort(); window.cancelAnimationFrame(frame); window.clearTimeout(noticeTimer); for (const [url, timer] of downloads) { window.clearTimeout(timer); URL.revokeObjectURL(url); } downloads.clear(); };
}
window.gagunPageModules = window.gagunPageModules || [];
window.gagunPageModules.push({ id: "relationship-simulator", sectionId: "simulations", navKey: "pages.relationships.navLabel", titleKey: "pages.relationships.title", theme: { background: "#edf0f7", backgroundSoft: "#f8f9fd", mathOpacity: "0" }, render: renderRelationshipSimulator });
