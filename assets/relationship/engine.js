(function (root) {
  "use strict";
  const STEP = 1 / 120;
  const limits = Object.freeze({ people: 100, relations: 500, keyframes: 32, events: 100, fileBytes: 1000000, coordinate: 10000, time: 86400 });
  const roles = Object.freeze(["parent", "child", "partner", "grandparent", "friend", "student", "colleague", "other"]);
  const units = Object.freeze(["years", "seconds", "steps"]);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function fail(path, message) { throw new Error(`${path}: ${message}`); }
  function record(value, path) {
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "expected an object");
    return value;
  }
  function text(value, path, max = 80) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > max) fail(path, `use 1–${max} characters`);
    return value.trim();
  }
  function identifier(value, path) {
    if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value)) fail(path, "use 1–64 ASCII letters, digits, underscores or hyphens");
    return value;
  }
  function number(value, path, min, max) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) fail(path, `expected a number from ${min} to ${max}`);
    return value;
  }
  function array(value, path, max) {
    if (!Array.isArray(value) || value.length > max) fail(path, `expected a list with at most ${max} entries`);
    return value;
  }
  function parameters(value, path, legacy = false, polarity = 1) {
    return { strength: number(value.strength, `${path}.strength`, legacy ? 0 : -100, 100) * polarity,
      distance: number(value.distance, `${path}.distance`, 70, 600) };
  }

  function migrateLegacy(input) {
    array(input.people, "people", limits.people);
    array(input.relations, "relations", limits.relations);
    let duration = 64;
    const relations = input.relations.map((item, index) => {
      const path = `relations[${index}]`;
      record(item, path);
      if (!["neutral", "bond"].includes(item.kind)) fail(`${path}.kind`, "unsupported version 1 connection type");
      const result = { ...item, startsAt: 0, animation: { enabled: false, keyframes: [] } };
      if (item.kind === "neutral") return result;
      record(item.timing, `${path}.timing`);
      if (item.timing.kind === "stable") return result;
      if (item.timing.kind !== "temporary") fail(`${path}.timing.kind`, "choose stable or temporary");
      const start = number(item.timing.start, `${path}.timing.start`, 0, limits.time);
      const hold = number(item.timing.duration, `${path}.timing.duration`, 0, limits.time);
      const fade = number(item.timing.fade, `${path}.timing.fade`, 0.1, limits.time);
      const end = number(start + hold + fade, `${path}.timing.end`, 0, limits.time);
      duration = Math.max(duration, end);
      result.startsAt = start;
      result.animation = { enabled: true, keyframes: [
        { time: start + hold, strength: item.strength, distance: item.distance },
        { time: end, strength: 0, distance: item.distance },
      ] };
      return result;
    });
    return { version: 2, title: input.title, timeline: { duration, unit: "seconds" },
      people: input.people.map((item) => ({ ...record(item, "person"), appearsAt: 0, group: "" })), relations, events: [] };
  }

  function validateScenario(input) {
    record(input, "history");
    if (input.version === 1) input = migrateLegacy(input);
    if (![2, 3].includes(input.version)) fail("version", "supported history versions are 1, 2 and 3");
    const legacy = input.version === 2;
    record(input.timeline, "timeline");
    const duration = number(input.timeline.duration, "timeline.duration", 1, limits.time);
    if (!units.includes(input.timeline.unit)) fail("timeline.unit", `choose ${units.join(", ")}`);
    const ids = new Set();
    const people = array(input.people, "people", limits.people).map((item, index) => {
      const path = `people[${index}]`;
      record(item, path);
      const id = identifier(item.id, `${path}.id`);
      if (ids.has(id)) fail(`${path}.id`, "duplicate person ID");
      ids.add(id);
      if (!roles.includes(item.role)) fail(`${path}.role`, `choose ${roles.join(", ")}`);
      const group = item.group ?? "";
      if (typeof group !== "string" || group.trim().length > 24) fail(`${path}.group`, "use up to 24 characters");
      return { id, name: text(item.name, `${path}.name`, 48), role: item.role, group: group.trim(),
        appearsAt: number(item.appearsAt, `${path}.appearsAt`, 0, duration),
        x: number(item.x, `${path}.x`, -limits.coordinate, limits.coordinate),
        y: number(item.y, `${path}.y`, -limits.coordinate, limits.coordinate) };
    });
    if (!people.length) fail("people", "include at least one person");
    const relationIds = new Set(), pairs = new Set();
    const relations = array(input.relations, "relations", limits.relations).map((item, index) => {
      const path = `relations[${index}]`;
      record(item, path);
      const id = identifier(item.id, `${path}.id`);
      if (relationIds.has(id)) fail(`${path}.id`, "duplicate connection ID");
      relationIds.add(id);
      if (!ids.has(item.source) || !ids.has(item.target)) fail(path, "both people must exist");
      if (item.source === item.target) fail(path, "choose two different people");
      const pair = JSON.stringify([item.source, item.target].sort());
      if (pairs.has(pair)) fail(path, "this pair already has a connection; edit it from the menu");
      pairs.add(pair);
      const result = { id, source: item.source, target: item.target,
        startsAt: number(item.startsAt, `${path}.startsAt`, 0, duration) };
      if (legacy && !["neutral", "bond", "repulsion"].includes(item.kind)) fail(`${path}.kind`, "choose bond, repulsion or neutral");
      if (legacy && item.kind === "neutral") return { ...result, strength: 0, distance: 140, animation: { enabled: false, keyframes: [] } };
      const polarity = legacy && item.kind === "repulsion" ? -1 : 1;
      Object.assign(result, parameters(item, path, legacy, polarity));
      record(item.animation, `${path}.animation`);
      if (typeof item.animation.enabled !== "boolean") fail(`${path}.animation.enabled`, "expected true or false");
      const times = new Set();
      const keyframes = array(item.animation.keyframes, `${path}.animation.keyframes`, limits.keyframes).map((point, pointIndex) => {
        const pointPath = `${path}.animation.keyframes[${pointIndex}]`;
        record(point, pointPath);
        const time = number(point.time, `${pointPath}.time`, 0, duration);
        if (times.has(time)) fail(pointPath, "use a different time for each change point");
        times.add(time);
        return { time, ...parameters(point, pointPath, legacy, polarity) };
      }).sort((a, b) => a.time - b.time);
      if (item.animation.enabled && keyframes.length < 2) fail(`${path}.animation`, "add at least two change points");
      result.animation = { enabled: item.animation.enabled, keyframes };
      return result;
    });
    const eventIds = new Set();
    const events = array(input.events ?? [], "events", limits.events).map((item, index) => {
      const path = `events[${index}]`;
      record(item, path);
      const id = identifier(item.id, `${path}.id`);
      if (eventIds.has(id)) fail(path, "duplicate event ID");
      eventIds.add(id);
      return { id, time: number(item.time, `${path}.time`, 0, duration), label: text(item.label, `${path}.label`, 100) };
    }).sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    return { version: 3, title: text(input.title, "title"), timeline: { duration, unit: input.timeline.unit }, people, relations, events };
  }

  function parseJSON(contents) {
    if (typeof contents !== "string" || contents.length > limits.fileBytes || new TextEncoder().encode(contents).length > limits.fileBytes) fail("file", "use a JSON file no larger than 1 MB");
    let value;
    try { value = JSON.parse(contents); } catch { fail("file", "invalid JSON"); }
    return validateScenario(value);
  }

  function relationAt(relation, time) {
    let result = { strength: relation.strength, distance: relation.distance };
    if (relation.animation.enabled) {
      let previous = { time: 0, ...result };
      for (const point of relation.animation.keyframes) {
        if (point.time > time) {
          const fraction = clamp((time - previous.time) / (point.time - previous.time), 0, 1);
          result = { strength: previous.strength + (point.strength - previous.strength) * fraction,
            distance: previous.distance + (point.distance - previous.distance) * fraction };
          break;
        }
        previous = point;
        result = { strength: point.strength, distance: point.distance };
      }
    }
    return { ...result, strength: time < relation.startsAt ? 0 : result.strength };
  }

  function create(input) {
    let scenario = validateScenario(input), time = 0, live, frames, sampleTimes, indices, edges;
    const held = new Set();
    function initialState() {
      const values = new Float64Array(scenario.people.length * 4);
      scenario.people.forEach((person, i) => { values[i * 4] = person.x; values[i * 4 + 1] = person.y; });
      return values;
    }
    function rebuildHistory() {
      indices = new Map(scenario.people.map((person, i) => [person.id, i]));
      edges = scenario.relations.map((relation) => ({ relation, a: indices.get(relation.source), b: indices.get(relation.target) }));
      const times = new Set([0, scenario.timeline.duration]);
      for (let i = 1; i < 360; i++) times.add(scenario.timeline.duration * i / 360);
      for (const person of scenario.people) times.add(person.appearsAt);
      for (const relation of scenario.relations) times.add(relation.startsAt);
      sampleTimes = [...times].sort((a, b) => a - b);
      frames = [initialState()];
      live = frames[0].slice();
      held.clear();
    }
    function integrate(values, at, dt, grabbed) {
      const count = scenario.people.length, forces = new Float64Array(count * 2);
      const active = scenario.people.map((person) => person.appearsAt <= at);
      for (const { relation, a, b } of edges) {
        if (!active[a] || !active[b]) continue;
        const params = relationAt(relation, at);
        if (!params.strength) continue;
        const ai = a * 4, bi = b * 4;
        let dx = values[bi] - values[ai], dy = values[bi + 1] - values[ai + 1], distance = Math.hypot(dx, dy);
        if (distance < 0.001) { dx = Math.cos((a + b + 1) * 2.4); dy = Math.sin((a + b + 1) * 2.4); distance = 1; }
        const displacement = params.strength < 0 ? Math.min(0, distance - params.distance) : distance - params.distance;
        const force = 28 * (params.strength / 100) ** 2 * displacement;
        const fx = force * dx / distance, fy = force * dy / distance;
        forces[a * 2] += fx; forces[a * 2 + 1] += fy;
        forces[b * 2] -= fx; forces[b * 2 + 1] -= fy;
      }
      const damping = Math.exp(-4.5 * dt);
      for (let i = 0; i < count; i++) {
        if (!active[i] || grabbed.has(i)) continue;
        const offset = i * 4;
        values[offset + 2] = (values[offset + 2] + forces[i * 2] * dt) * damping;
        values[offset + 3] = (values[offset + 3] + forces[i * 2 + 1] * dt) * damping;
        const speed = Math.hypot(values[offset + 2], values[offset + 3]);
        if (speed > 700) { values[offset + 2] *= 700 / speed; values[offset + 3] *= 700 / speed; }
        values[offset] += values[offset + 2] * dt; values[offset + 1] += values[offset + 3] * dt;
      }
      for (let pass = 0; pass < 2; pass++) for (let a = 0; a < count; a++) {
        if (!active[a]) continue;
        for (let b = a + 1; b < count; b++) {
          if (!active[b] || (grabbed.has(a) && grabbed.has(b))) continue;
          const ai = a * 4, bi = b * 4;
          let dx = values[bi] - values[ai], dy = values[bi + 1] - values[ai + 1], distance = Math.hypot(dx, dy);
          if (distance >= 72) continue;
          if (distance < 0.001) { dx = Math.cos((a + b + 1) * 2.4); dy = Math.sin((a + b + 1) * 2.4); distance = 1; }
          const correction = (72 - distance) / (grabbed.has(a) || grabbed.has(b) ? 1 : 2);
          if (!grabbed.has(a)) { values[ai] -= dx / distance * correction; values[ai + 1] -= dy / distance * correction; }
          if (!grabbed.has(b)) { values[bi] += dx / distance * correction; values[bi + 1] += dy / distance * correction; }
        }
      }
      for (let i = 0; i < count; i++) {
        values[i * 4] = clamp(values[i * 4], -limits.coordinate, limits.coordinate);
        values[i * 4 + 1] = clamp(values[i * 4 + 1], -limits.coordinate, limits.coordinate);
      }
    }
    function seek(value) {
      time = number(value, "time", 0, scenario.timeline.duration);
      let left = 0, right = sampleTimes.length - 1;
      while (left + 1 < right) {
        const mid = (left + right) >> 1;
        if (sampleTimes[mid] <= time) left = mid; else right = mid;
      }
      const target = sampleTimes[left] === time ? left : right;
      while (frames.length <= target) {
        const index = frames.length, start = sampleTimes[index - 1], end = sampleTimes[index];
        const next = frames[index - 1].slice();
        const physicalDuration = (end - start) / scenario.timeline.duration * 24;
        const ticks = Math.max(1, Math.ceil(physicalDuration / STEP));
        for (let tick = 0; tick < ticks; tick++) integrate(next, start + (end - start) * (tick + 0.5) / ticks, physicalDuration / ticks, new Set());
        frames.push(next);
      }
      held.clear();
      if (target === left) live = frames[left].slice();
      else {
        const fraction = (time - sampleTimes[left]) / (sampleTimes[right] - sampleTimes[left]);
        live = frames[left].map((value, i) => value + (frames[right][i] - value) * fraction);
      }
    }
    function edit(command) {
      const next = clone(scenario);
      switch (command.type) {
        case "person": {
          const index = next.people.findIndex((person) => person.id === command.person.id);
          if (index < 0) next.people.push(command.person); else next.people[index] = { ...next.people[index], ...command.person };
          break;
        }
        case "remove-person":
          next.people = next.people.filter((person) => person.id !== command.id);
          next.relations = next.relations.filter((relation) => relation.source !== command.id && relation.target !== command.id);
          break;
        case "relation": {
          const index = next.relations.findIndex((relation) => relation.id === command.relation.id);
          if (index < 0) next.relations.push(command.relation); else next.relations[index] = command.relation;
          break;
        }
        case "remove-relation": next.relations = next.relations.filter((relation) => relation.id !== command.id); break;
        case "timeline": next.timeline = command.timeline; next.title = command.title; break;
        case "event": {
          const index = next.events.findIndex((event) => event.id === command.event.id);
          if (index < 0) next.events.push(command.event); else next.events[index] = command.event;
          break;
        }
        case "remove-event": next.events = next.events.filter((event) => event.id !== command.id); break;
        default: fail("edit", "unknown operation");
      }
      const validated = validateScenario(next);
      scenario = validated; rebuildHistory(); seek(Math.min(time, scenario.timeline.duration));
    }
    function move(id, point, phase = "move") {
      const index = indices.get(id);
      if (index === undefined) fail("person", "person does not exist");
      if (phase === "release") { held.delete(index); live[index * 4 + 2] = 0; live[index * 4 + 3] = 0; return; }
      if (scenario.people[index].appearsAt > time) fail("person", "move to this person's arrival time first");
      const x = number(point.x, "x", -limits.coordinate, limits.coordinate), y = number(point.y, "y", -limits.coordinate, limits.coordinate);
      live[index * 4] = x; live[index * 4 + 1] = y; live[index * 4 + 2] = 0; live[index * 4 + 3] = 0;
      if (phase === "grab") held.add(index);
    }
    rebuildHistory();
    return {
      seek, edit, move,
      get time() { return time; },
      step() { integrate(live, time, STEP, held); },
      reset() { seek(0); },
      exportScenario() { return clone(scenario); },
      serialize() { return JSON.stringify(scenario, null, 2); },
      snapshot() {
        const people = scenario.people.map((person, i) => ({ ...person, x: live[i * 4], y: live[i * 4 + 1], active: person.appearsAt <= time }));
        const activeIds = new Set(people.filter((person) => person.active).map((person) => person.id));
        return { title: scenario.title, time, timeline: { ...scenario.timeline }, people,
          events: clone(scenario.events), relations: scenario.relations.map((relation) => {
            const params = relationAt(relation, time);
            const active = activeIds.has(relation.source) && activeIds.has(relation.target) && relation.startsAt <= time;
            return { ...clone(relation), active, effectiveStrength: active ? params.strength : 0, effectiveDistance: params.distance };
          }) };
      },
    };
  }
  const api = Object.freeze({ STEP, limits, roles, units, validateScenario, parseJSON, relationAt, create });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.gagunRelationships = api;
}(typeof window !== "undefined" ? window : null));
