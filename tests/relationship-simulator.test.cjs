const { test } = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../assets/relationship/engine.js");
const scenarios = require("../assets/relationship/scenarios.js");
const person = (id, x, y = 0, appearsAt = 0) => ({ id, name: id, role: "other", group: "", x, y, appearsAt });
const bond = (id, source, target, strength = 90, distance = 150, keyframes = [], startsAt = 0) => ({ id, source, target, strength, distance, startsAt, animation: { enabled: keyframes.length > 0, keyframes } });
const history = (people, relations = [], duration = 12) => ({ version: 3, title: "Fictional test history", timeline: { duration, unit: "years" }, people, relations, events: [] });
const tick = (sim, count) => { for (let i = 0; i < count; i++) sim.step(); };
const distance = (sim, a, b) => {
  const people = sim.snapshot().people, left = people.find(p => p.id === a), right = people.find(p => p.id === b);
  return Math.hypot(left.x - right.x, left.y - right.y);
};

test("six fictional examples validate and cover family, class, team and repulsion scenarios", () => {
  assert.equal(scenarios.list.length, 6);
  assert.equal(new Set(scenarios.list.map(entry => entry.id)).size, 6);
  for (const entry of scenarios.list) assert.doesNotThrow(() => engine.validateScenario(scenarios.create(entry.id)));
  assert.equal(scenarios.create("classroom").people.length, 24);
  assert.equal(scenarios.create("project-team").people.length, 10);
  assert.equal(scenarios.create("grown-family").people.length, 8);
  const apart = scenarios.create("parents-apart");
  assert.equal(apart.people.length, 4);
  assert.ok(apart.relations.find(r => r.id === "parents").strength > 90);
  assert.ok(apart.relations.filter(r => r.source.startsWith("adult") && r.target.startsWith("young")).every(r => r.strength > 70));
});

test("the default history starts as a couple, adds three children, then their partners", () => {
  const sim = engine.create(scenarios.create());
  for (const [time, count] of [[0, 2], [1.99, 2], [2, 3], [5, 4], [8, 5], [22, 6], [26, 7], [30, 8], [36, 8]]) {
    sim.seek(time);
    assert.equal(sim.snapshot().people.filter(p => p.active).length, count, `population at year ${time}`);
  }
  const snapshot = sim.snapshot();
  assert.equal(snapshot.people.filter(p => p.role === "child").length, 3);
  assert.equal(snapshot.people.filter(p => p.role === "partner").length, 3);
  const parents = snapshot.relations.find(r => r.id === "couple");
  assert.equal(parents.animation.enabled, false);
  assert.equal(parents.effectiveStrength, 98);
  assert.ok(snapshot.relations.filter(r => r.source.startsWith("adult-") && r.target.startsWith("young-")).every(r => r.effectiveStrength >= 75 && r.effectiveDistance >= 250));
});

test("a spring restores stretched and compressed pairs without moving their center", () => {
  for (const [initial, comparison] of [[400, after => after < 400], [90, after => after > 90]]) {
    const sim = engine.create(history([person("a", 0), person("b", initial)], [bond("ab", "a", "b")])); tick(sim, 30);
    assert.ok(comparison(distance(sim, "a", "b")));
    const people = sim.snapshot().people;
    assert.ok(Math.abs((people[0].x + people[1].x) / 2 - initial / 2) < 1e-8);
  }
});

test("strong springs resist displacement more firmly; strong bonds can prefer a large distance", () => {
  const make = strength => engine.create(history([person("a", 0), person("b", 400)], [bond("ab", "a", "b", strength)]));
  const strong = make(95), weak = make(15); tick(strong, 120); tick(weak, 120);
  assert.ok(Math.abs(distance(strong, "a", "b") - 150) < Math.abs(distance(weak, "a", "b") - 150));
  const spacious = engine.create(history([person("a", 0), person("b", 100)], [bond("ab", "a", "b", 95, 350)])); tick(spacious, 600);
  assert.ok(Math.abs(distance(spacious, "a", "b") - 350) < 5);
});

test("zero-strength connections and unspecified pairs have no social attraction or avoidance", () => {
  for (const relations of [[], [bond("ab", "a", "b", 0)]]) {
    const sim = engine.create(history([person("a", 0), person("b", 100)], relations)); tick(sim, 300);
    assert.equal(distance(sim, "a", "b"), 100);
  }
});

test("repulsion separates close pairs and exerts no force beyond its range", () => {
  for (const initial of [120, 400]) {
    const sim = engine.create(history([person("a", 0), person("b", initial)], [bond("ab", "a", "b", -80, 240)]));
    tick(sim, 120);
    if (initial < 240) assert.ok(distance(sim, "a", "b") > initial);
    else assert.equal(distance(sim, "a", "b"), initial);
    const people = sim.snapshot().people;
    assert.ok(Math.abs((people[0].x + people[1].x) / 2 - initial / 2) < 1e-8);
  }
});

test("the repulsion example visibly separates and reunites its pair while other friendships stay constant", () => {
  const sim = engine.create(scenarios.create("repulsion-demo"));
  const at = time => {
    sim.seek(time);
    const snapshot = sim.snapshot();
    assert.ok(snapshot.relations.slice(1).every(relation => !relation.animation.enabled && relation.effectiveStrength === relation.strength));
    return { separation: distance(sim, "person-a", "person-b"), ...snapshot.relations[0] };
  };
  const initial = at(2), strong = at(5), wide = at(8), weak = at(13), outside = at(16), off = at(18);
  assert.ok(strong.effectiveStrength < 0);
  assert.equal(strong.effectiveStrength, wide.effectiveStrength, "this phase changes range independently of strength");
  assert.ok(wide.effectiveDistance > strong.effectiveDistance);
  assert.ok(wide.separation > strong.separation + 70, "the wider repulsion visibly separates the pair");
  assert.equal(weak.effectiveDistance, wide.effectiveDistance, "this phase changes strength independently of range");
  assert.ok(Math.abs(weak.effectiveStrength) < Math.abs(wide.effectiveStrength));
  assert.ok(weak.separation < wide.separation - 60, "shared friendships pull the pair back as repulsion weakens");
  assert.ok(outside.effectiveStrength < 0 && outside.separation > outside.effectiveDistance, "a negative setting can be out of range");
  assert.equal(off.effectiveStrength, 0);
  assert.ok(Math.abs(off.separation - initial.separation) < 20, "the group returns close to its initial spacing");
});

test("only enabled change tracks interpolate strength and distance, then hold their final values", () => {
  const points = [{ time: 2, strength: 80, distance: 120 }, { time: 10, strength: 60, distance: 300 }];
  const sim = engine.create(history([person("a", 0), person("b", 300)], [bond("ab", "a", "b", 90, 100, points)]));
  for (const [time, strength, preferred] of [[0, 90, 100], [1, 85, 110], [2, 80, 120], [6, 70, 210], [10, 60, 300], [12, 60, 300]]) {
    sim.seek(time); const current = sim.snapshot().relations[0];
    assert.equal(current.effectiveStrength, strength); assert.equal(current.effectiveDistance, preferred);
  }
  const relation = sim.exportScenario().relations[0]; relation.animation.enabled = false; sim.edit({ type: "relation", relation });
  for (const time of [0, 6, 12]) { sim.seek(time); assert.equal(sim.snapshot().relations[0].effectiveStrength, 90); assert.equal(sim.snapshot().relations[0].effectiveDistance, 100); }
  assert.deepEqual(sim.exportScenario().relations[0].animation.keyframes, points, "turning animation off keeps saved points");
});

test("one connection interpolates from a restoring spring through zero to bounded repulsion", () => {
  const relation = bond("ab", "a", "b", 100, 240, [{ time: 0, strength: 100, distance: 240 }, { time: 12, strength: -100, distance: 240 }]);
  for (const [time, strength] of [[0, 100], [3, 50], [6, 0], [9, -50], [12, -100]]) {
    assert.equal(engine.relationAt(relation, time).strength, strength);
    for (const initial of [120, 400]) {
      const current = bond("ab", "a", "b", strength, 240);
      const sim = engine.create(history([person("a", 0), person("b", initial)], [current])); tick(sim, 60);
      const after = distance(sim, "a", "b");
      if (strength > 0) assert.ok(initial < 240 ? after > initial : after < initial);
      else if (strength < 0 && initial < 240) assert.ok(after > initial);
      else assert.equal(after, initial);
    }
  }
  const sim = engine.create(history([person("a", 0), person("b", 400)], [relation]));
  const restored = engine.create(engine.parseJSON(sim.serialize()));
  assert.equal(restored.exportScenario().version, 3);
  assert.deepEqual(restored.exportScenario().relations[0], relation);
  sim.seek(12); restored.seek(12); assert.deepEqual(restored.snapshot(), sim.snapshot());
});

test("the 2+2 history changes only the parents' force, moving children with different strong attachments", () => {
  const sim = engine.create(scenarios.create("parents-apart"));
  const parents = sim.exportScenario().relations.find(r => r.id === "parents");
  assert.equal(parents.animation.enabled, true);
  assert.ok(engine.relationAt(parents, 0).strength > 90);
  assert.equal(engine.relationAt(parents, 6).strength, 0);
  assert.ok(engine.relationAt(parents, 9).strength < 0);
  assert.ok(engine.relationAt(parents, 12).strength < engine.relationAt(parents, 9).strength);
  sim.seek(2); const close = distance(sim, "adult-a", "adult-b");
  sim.seek(12); assert.ok(distance(sim, "adult-a", "adult-b") > close + 250);
  assert.ok(sim.snapshot().relations.filter(r => r.id !== "parents").every(r => !r.animation.enabled && r.effectiveStrength === r.strength));
  for (const [child, closerParent, otherParent] of [["young-a", "adult-a", "adult-b"], ["young-b", "adult-b", "adult-a"]]) {
    assert.ok(distance(sim, child, closerParent) + 20 < distance(sim, child, otherParent), "each child stays closer to their more strongly connected parent");
  }
});

test("version 2 bond, repulsion and neutral files migrate with enabled and disabled tracks intact", () => {
  const legacy = { ...history([person("a", 0), person("b", 400)]), version: 2 };
  const points = [{ time: 0, strength: 90, distance: 240 }, { time: 12, strength: 30, distance: 400 }];
  for (const kind of ["bond", "repulsion"]) for (const enabled of [false, true]) {
    legacy.relations = [{ ...bond("ab", "a", "b", 80, 240, points), kind, animation: { enabled, keyframes: points } }];
    const before = JSON.stringify(legacy), migrated = engine.parseJSON(before), connection = migrated.relations[0];
    const polarity = kind === "repulsion" ? -1 : 1;
    assert.equal(connection.strength, 80 * polarity);
    assert.equal(connection.animation.enabled, enabled);
    assert.deepEqual(connection.animation.keyframes, points.map(p => ({ ...p, strength: p.strength * polarity })));
    assert.equal(engine.relationAt(connection, 6).strength, (enabled ? 60 : 80) * polarity);
    assert.equal(JSON.stringify(legacy), before, "migration leaves the source untouched");
    assert.equal("kind" in connection, false);
    assert.equal(migrated.version, 3);
  }
  legacy.relations = [{ id: "ab", source: "a", target: "b", kind: "neutral", startsAt: 0 }];
  const neutral = engine.create(legacy); tick(neutral, 100);
  assert.equal(distance(neutral, "a", "b"), 400); assert.equal(neutral.exportScenario().relations[0].strength, 0);
  legacy.relations[0].kind = "unknown"; assert.throws(() => engine.validateScenario(legacy), /kind:/);
  legacy.relations = [{ ...bond("ab", "a", "b", -40), kind: "repulsion" }];
  assert.throws(() => engine.validateScenario(legacy), /strength:/, "legacy magnitudes must stay nonnegative");
});

test("unborn or not-yet-introduced people exert no spring or collision force", () => {
  const sim = engine.create(history([person("a", 0), person("future", 0, 0, 5)], [bond("af", "a", "future", 100, 200)]));
  sim.seek(4.99); tick(sim, 100);
  assert.equal(sim.snapshot().people[0].x, 0);
  assert.equal(sim.snapshot().people[1].active, false);
  assert.equal(sim.snapshot().relations[0].effectiveStrength, 0);
  sim.seek(5); assert.equal(sim.snapshot().people[1].active, true);
  tick(sim, 20); assert.ok(distance(sim, "a", "future") >= 70);
});

test("a connection's start time gates its force even when both people already exist", () => {
  const sim = engine.create(history([person("a", 0), person("b", 400)], [bond("ab", "a", "b", 90, 150, [], 5)]));
  sim.seek(4); tick(sim, 120); assert.equal(distance(sim, "a", "b"), 400); assert.equal(sim.snapshot().relations[0].active, false);
  sim.seek(5); assert.equal(sim.snapshot().relations[0].active, true); tick(sim, 120); assert.ok(distance(sim, "a", "b") < 400);
});

test("seeking backwards or after dragging restores exactly the same history and never rewrites the export", () => {
  const sim = engine.create(scenarios.create()), file = sim.serialize();
  sim.seek(25.43); const expected = sim.snapshot();
  sim.seek(5); sim.seek(25.43); assert.deepEqual(sim.snapshot(), expected);
  sim.move("adult-a", { x: -300, y: 200 }, "grab"); tick(sim, 60); sim.move("adult-a", null, "release");
  assert.notDeepEqual(sim.snapshot(), expected); assert.equal(sim.serialize(), file);
  sim.seek(25.43); assert.deepEqual(sim.snapshot(), expected);
  const fresh = engine.create(engine.parseJSON(file)); fresh.seek(25.43); assert.deepEqual(fresh.snapshot(), expected);
});

test("playback sampling and speed do not change the final canonical layout", () => {
  const source = scenarios.create("project-team"), coarse = engine.create(source), fine = engine.create(source), direct = engine.create(source);
  for (let i = 0; i <= 12; i++) coarse.seek(i);
  for (let i = 0; i <= 120; i++) fine.seek(i / 10);
  direct.seek(12);
  assert.deepEqual(coarse.snapshot(), direct.snapshot()); assert.deepEqual(fine.snapshot(), direct.snapshot());
});

test("physical exploration leaves the story clock unchanged and respects grabbing and release", () => {
  const sim = engine.create(history([person("a", 0), person("b", 400)], [bond("ab", "a", "b")]));
  sim.move("a", { x: -250, y: 120 }, "grab"); tick(sim, 100); assert.equal(sim.snapshot().people[0].x, -250);
  sim.move("a", null, "release"); tick(sim, 100); assert.notEqual(sim.snapshot().people[0].x, -250); assert.equal(sim.time, 0);
});

test("full-history export/import preserves arrivals, disabled tracks, repulsion, milestones and starting layout", () => {
  const sim = engine.create(scenarios.create());
  sim.edit({ type: "event", event: { id: "test-event", time: 14.5, label: "A fictional milestone <&>" } });
  sim.edit({ type: "person", person: { id: "partner-1", name: "Fictional person", appearsAt: 21.5, group: "Group X" } });
  const relation = sim.exportScenario().relations.find(r => r.id === "sibling-1-2"); relation.strength = -75; relation.animation.enabled = false; sim.edit({ type: "relation", relation });
  sim.seek(30);
  const restored = engine.create(engine.parseJSON(sim.serialize()));
  assert.deepEqual(restored.exportScenario(), sim.exportScenario()); assert.equal(restored.time, 0);
  restored.seek(30); assert.deepEqual(restored.snapshot(), sim.snapshot());
});

test("version 1 files migrate generically, preserving stable, temporary and neutral behavior", () => {
  const source = { version: 1, title: "Fictional legacy file", people: [{ id: "a", name: "A", role: "other", x: 0, y: 0 }, { id: "b", name: "B", role: "other", x: 300, y: 0 }],
    relations: [{ id: "ab", source: "a", target: "b", kind: "bond", strength: 80, distance: 140, timing: { kind: "temporary", start: 5, duration: 10, fade: 10 } }] };
  const migrated = engine.parseJSON(JSON.stringify(source));
  assert.equal(migrated.version, 3); assert.equal(migrated.timeline.unit, "seconds"); assert.ok(migrated.people.every(p => p.appearsAt === 0));
  for (const [time, strength] of [[4, 0], [5, 80], [15, 80], [20, 40], [25, 0]]) assert.equal(engine.relationAt(migrated.relations[0], time).strength, strength);
  source.relations[0].timing = { kind: "stable" }; assert.equal(engine.parseJSON(JSON.stringify(source)).relations[0].animation.enabled, false);
  source.relations[0] = { id: "ab", source: "a", target: "b", kind: "neutral" };
  assert.equal(engine.parseJSON(JSON.stringify(source)).relations[0].strength, 0);
});

test("invalid histories and edits fail atomically without changing the current moment", () => {
  const sim = engine.create(scenarios.create()); sim.seek(10); const before = sim.serialize(), pose = sim.snapshot();
  const mutations = [
    v => { v.version = 4; }, v => { v.timeline.duration = 0; }, v => { v.timeline.unit = "unknown"; },
    v => { v.people[0].x = "100"; }, v => { v.people[0].appearsAt = 9999; }, v => { v.people[0].role = "invalid"; }, v => { v.people[1].id = v.people[0].id; },
    v => { v.relations[0].target = "missing"; }, v => { v.relations[0].target = v.relations[0].source; },
    v => { v.relations.push({ ...v.relations[0], id: "duplicate", source: v.relations[0].target, target: v.relations[0].source }); },
    v => { v.relations[1].animation.keyframes.push({ ...v.relations[1].animation.keyframes[0] }); },
    v => { v.relations[1].animation.keyframes[0].distance = -1; }, v => { v.relations[0].startsAt = -1; }, v => { v.events[0].time = 9999; },
    v => { v.relations[0].strength = -101; }, v => { v.relations[0].strength = 101; }, v => { v.relations[1].animation.keyframes[0].strength = -101; },
  ];
  for (const mutate of mutations) { const invalid = sim.exportScenario(); mutate(invalid); assert.throws(() => engine.parseJSON(JSON.stringify(invalid)), /:/); assert.equal(sim.serialize(), before); assert.deepEqual(sim.snapshot(), pose); }
  assert.throws(() => engine.parseJSON("{"), /invalid JSON/);
  assert.throws(() => sim.edit({ type: "timeline", title: "Too short", timeline: { duration: 1, unit: "years" } }), /:/);
  assert.throws(() => sim.move("adult-a", { x: 123, y: NaN }), /y:/);
  assert.equal(sim.serialize(), before); assert.deepEqual(sim.snapshot(), pose);
});

test("file size is checked in UTF-8 bytes and change-point and population limits are enforced", () => {
  assert.throws(() => engine.parseJSON(JSON.stringify({ padding: "ą".repeat(500001) })), /file:/);
  const source = history([person("a", 0), person("b", 300)], [bond("ab", "a", "b")]);
  source.relations[0].animation.keyframes = Array.from({ length: 33 }, (_, i) => ({ time: i / 3, strength: 70, distance: 150 }));
  assert.throws(() => engine.validateScenario(source), /at most 32/);
  source.people = Array.from({ length: 101 }, (_, i) => person(`p${i}`, i * 75)); assert.throws(() => engine.validateScenario(source), /at most 100/);
});

test("deleting a person removes all their tracks, reset retains edits, and caller mutations do not leak", () => {
  const sim = engine.create(scenarios.create()); sim.seek(26);
  sim.edit({ type: "remove-person", id: "partner-1" });
  assert.ok(sim.snapshot().relations.every(r => r.source !== "partner-1" && r.target !== "partner-1"));
  sim.edit({ type: "person", person: { id: "adult-a", name: "Edited fictional person" } }); sim.reset();
  assert.equal(sim.time, 0); assert.equal(sim.snapshot().people[0].name, "Edited fictional person");
  const file = sim.serialize(), snapshot = sim.snapshot(); snapshot.people[0].name = "Outside"; snapshot.relations[1].animation.keyframes[0].strength = 0;
  const exported = sim.exportScenario(); exported.events[0].label = "Outside"; assert.equal(sim.serialize(), file);
});

test("shared strong connections can bring a weakly connected pair close", () => {
  const sim = engine.create(history([person("a", -180), person("b", 180), person("c", 0, 120)], [bond("ab", "a", "b", 10, 500), bond("ac", "a", "c", 95, 110), bond("bc", "b", "c", 95, 110)]));
  tick(sim, 1800); assert.ok(distance(sim, "a", "b") < 260); assert.equal(sim.snapshot().relations[0].strength, 10);
});

test("adding unrelated people does not normalize existing forces", () => {
  const source = history([person("a", 0), person("b", 400)], [bond("ab", "a", "b", 80)]), base = engine.create(source), expanded = engine.create(source);
  expanded.edit({ type: "person", person: person("outsider", 5000) }); tick(base, 240); tick(expanded, 240);
  assert.equal(distance(base, "a", "b"), distance(expanded, "a", "b")); assert.equal(expanded.snapshot().relations[0].strength, 80);
});

test("dense coincident histories remain finite and their complete exports are importable", () => {
  const people = Array.from({ length: 30 }, (_, i) => person(`p${i}`, 10000, 10000)), relations = [];
  for (let a = 0; a < 30; a++) for (let b = a + 1; b < 30; b++) relations.push(bond(`r${a}-${b}`, `p${a}`, `p${b}`, 100, 70));
  const sim = engine.create(history(people, relations)); sim.seek(12);
  assert.ok(sim.snapshot().people.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
  assert.doesNotThrow(() => engine.parseJSON(sim.serialize()));
  assert.ok(sim.snapshot().people.every(p => Math.abs(p.x) <= 10000 && Math.abs(p.y) <= 10000));
});
