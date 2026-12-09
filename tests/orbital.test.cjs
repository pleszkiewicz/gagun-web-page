const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(root, "assets/orbital/engine.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "assets/orbital/debug.js"), "utf8"), context);
const game = context.window.gagunOrbital;

function launch(match, values) {
  assert.equal(match.fire(), true);
  Object.assign(match.state.shot, values);
  return match.state.shot;
}

function orb(x, y, radius = 50, hp = 3, id = 99) {
  return { id, x, y, radius, targetRadius: radius, hp, color: "#65e3e4" };
}

function emptyMatch(count = 2) {
  const match = game.createMatch(count);
  match.state.orbs = [];
  return match;
}

function finishTurn(match) {
  for (let index = 0; index < 120 && ["flying", "growing", "handoff"].includes(match.state.phase); index++) match.advance(0.1);
  assert.ok(["aiming", "round-over", "match-over"].includes(match.state.phase), "every shot must finish");
}

test("physics settings use the chosen defaults and keep invalid preferences within their ranges", () => {
  const defaults = game.createMatch().state.physics;
  assert.deepEqual({ ...defaults }, { launchSpeed: 900, gravityTurnRate: 6, drag: 0.9 });
  const match = game.createMatch(2, { physics: { launchSpeed: -1, gravityTurnRate: 100, drag: NaN } });
  assert.deepEqual({ ...match.state.physics }, { launchSpeed: 200, gravityTurnRate: 24, drag: 0.9 });
  match.setPhysics({ launchSpeed: Infinity, gravityTurnRate: "12", drag: -1 });
  assert.deepEqual({ ...match.state.physics }, { launchSpeed: 900, gravityTurnRate: 6, drag: 0 });
  assert.deepEqual({ ...defaults }, { launchSpeed: 900, gravityTurnRate: 6, drag: 0.9 }, "other matches keep their settings");
  assert.equal(game.createMatch().state.aimRangeDegrees, 83);
});

test("the debug lab uses the game's actual projectile physics", () => {
  const physics = { launchSpeed: 900, gravityTurnRate: 12, drag: 0.8 };
  const lab = game.createPhysicsLab(physics);
  const match = game.createMatch(2, { physics });
  match.state.orbs = lab.state.orbs.map(current => ({ ...current }));
  match.fire();
  for (let index = 0; index < 2; index++) { lab.advance(0.1); match.advance(0.1); }
  const shot = lab.state.shots[0];
  for (const key of ["x", "y", "vx", "vy"]) assert.ok(Math.abs(shot[key] - match.state.shot[key]) < 1e-9, `${key} must match regular play`);
  assert.ok(lab.state.trails[0].points.length > 1);
});

test("the debug cannon repeats indefinitely while orbs and memory stay bounded", () => {
  const lab = game.createPhysicsLab({ gravityTurnRate: 0, drag: 0 });
  const originalOrbs = JSON.stringify(lab.state.orbs);
  assert.equal(lab.state.shots.length, 1, "the lab fires on entry without starting a match");
  for (let index = 0; index < 200; index++) lab.advance(0.1);
  assert.equal(lab.state.shotCount, 21);
  assert.ok(lab.state.shots.length > 1 && lab.state.shots.length <= 8, "shots can overlap in time and expire");
  assert.ok(lab.state.trails.length <= 10);
  assert.ok(lab.state.trails.every(trail => trail.points.length <= 425));
  assert.equal(JSON.stringify(lab.state.orbs), originalOrbs, "debug orbs must not grow, lose hit points or disappear");
  assert.equal(lab.state.players[0].alive, true, "returning shots must not end the debug session");
});

test("changing a debug coefficient immediately restarts shots with the new settings", () => {
  const lab = game.createPhysicsLab();
  const previousShot = lab.state.shots[0];
  lab.advance(0.1);
  lab.setPhysics({ launchSpeed: 1100, gravityTurnRate: 0 });
  assert.equal(lab.state.elapsed, 0);
  assert.equal(lab.state.shotCount, 1);
  assert.equal(lab.state.shots.length, 1);
  assert.equal(lab.state.trails.length, 1);
  assert.notEqual(lab.state.shots[0], previousShot);
  assert.equal(Math.hypot(lab.state.shots[0].vx, lab.state.shots[0].vy), 1100);
  assert.deepEqual({ ...lab.state.physics }, { launchSpeed: 1100, gravityTurnRate: 0, drag: 0.9 });
  lab.setPhysics({ drag: 2 });
  assert.deepEqual({ ...lab.state.physics }, { launchSpeed: 1100, gravityTurnRate: 0, drag: 2 });
  assert.equal(lab.state.shots[0].physics.drag, 2);
});

test("debug aiming points the cannon and each repeated shot toward the selected position", () => {
  for (const x of [280, 720]) {
    const lab = game.createPhysicsLab();
    lab.aimAt(x, 300);
    const base = lab.state.players[0].station;
    const dx = x - base.cannonX;
    const dy = 300 - base.cannonY;
    const distance = Math.hypot(dx, dy);
    const shot = lab.state.shots[0];
    assert.ok(Math.abs(shot.vx / lab.state.physics.launchSpeed - dx / distance) < 1e-10);
    assert.ok(Math.abs(shot.vy / lab.state.physics.launchSpeed - dy / distance) < 1e-10);
    assert.ok(Math.abs(Math.atan2(shot.vx, -shot.vy) - lab.state.aimAngle) < 1e-10);
    for (let tick = 0; tick < 10; tick++) lab.advance(0.1);
    const repeated = lab.state.shots.at(-1);
    assert.ok(Math.abs(Math.atan2(repeated.vx, -repeated.vy) - lab.state.aimAngle) < 1e-10);
  }
});

test("debug aiming respects the selected angular range and can exceed the old 80-degree limit", () => {
  const lab = game.createPhysicsLab();
  const base = lab.state.players[0].station;
  lab.setAimRange(83);
  lab.aimAt(base.cannonX + 100, base.cannonY);
  assert.ok(Math.abs(lab.state.aimAngle * 180 / Math.PI - 83) < 1e-10);
  assert.ok(lab.state.shots.length === 1 && !lab.state.launchBlocked);
  lab.setAimRange(30);
  assert.ok(Math.abs(lab.state.aimAngle * 180 / Math.PI - 30) < 1e-10);
  lab.aimAt(base.cannonX - 100, base.cannonY);
  assert.ok(Math.abs(lab.state.aimAngle * 180 / Math.PI + 30) < 1e-10);
  lab.setAimRange(0);
  assert.ok(lab.state.aimAngle === 0);
  assert.ok(Math.abs(lab.state.shots[0].vx) < 1e-10);
  lab.setAimRange(90);
  lab.aimAt(base.cannonX + 100, base.cannonY);
  assert.equal(lab.state.shots.length, 0);
  assert.equal(lab.state.launchBlocked, true, "a parallel direction cannot enter the shared field");
  for (let tick = 0; tick < 30; tick++) lab.advance(0.1);
  assert.equal(lab.state.shots.length, 0, "an invalid direction cannot create non-finite shots");
  lab.aimAt(base.cannonX, 300);
  assert.equal(lab.state.launchBlocked, false);
  assert.equal(lab.state.shots.length, 1, "aiming back inside resumes firing immediately");
});

test("regular aiming uses the configured 0–90 degree range and preserves it across rounds", () => {
  for (const limit of [0, 81, 85, 90]) {
    const match = game.createMatch(2, { aimRangeDegrees: limit });
    let maximum = 0;
    for (let tick = 0; tick < 720; tick++) {
      match.advance(game.rules.step);
      const angle = Math.abs(match.state.aimAngle * 180 / Math.PI);
      assert.ok(angle <= limit + 1e-10);
      maximum = Math.max(maximum, angle);
    }
    assert.ok(maximum >= limit - 0.01);
    match.state.phase = "round-over";
    match.nextRound();
    assert.equal(match.state.aimRangeDegrees, limit);
  }
  const match = game.createMatch(2, { aimRangeDegrees: NaN });
  assert.equal(match.state.aimRangeDegrees, 83);
  match.setAimRange(100);
  assert.equal(match.state.aimRangeDegrees, 90);
  match.setAimRange(-10);
  assert.equal(match.state.aimRangeDegrees, 0);
});

test("near-parallel launch directions never spawn outside the field or eliminate a player", () => {
  for (const layout of ["desktop", "mobile"]) for (let id = 0; id < (layout === "mobile" ? 2 : 4); id++) {
    const match = game.createMatch(layout === "mobile" ? 2 : 4, { layout, aimRangeDegrees: 90 });
    match.state.orbs = [];
    match.state.activeId = id;
    for (const degrees of [-90, -89.999, -85, 85, 89.999, 90]) {
      match.state.aimAngle = degrees * Math.PI / 180;
      assert.equal(game.getLaunch(match.state.players[id], match.state.aimAngle, match.state.arena), null);
      assert.equal(match.fire(), false);
      assert.equal(match.state.shot, null);
      assert.equal(match.state.shotCount, 0);
      assert.equal(match.state.players[id].alive, true);
      assert.equal(match.state.phase, "aiming");
    }
  }
});

test("the initial speed setting controls the actual shot velocity at every firing angle", () => {
  for (const launchSpeed of [200, 900, 1400]) for (const aimAngle of [-game.rules.aimRange, 0, game.rules.aimRange]) {
    const match = game.createMatch(2, { physics: { launchSpeed } });
    match.state.orbs = [];
    match.state.aimAngle = aimAngle;
    match.fire();
    assert.ok(Math.abs(Math.hypot(match.state.shot.vx, match.state.shot.vy) - launchSpeed) < 1e-9);
  }
});

test("the attraction setting changes bending without changing speed and zero disables attraction", () => {
  const headings = [0, 8, 24].map(gravityTurnRate => {
    const match = game.createMatch(2, { physics: { gravityTurnRate, drag: 0 } });
    match.state.orbs = [orb(630, 390, 85)];
    const shot = launch(match, { x: 500, y: 610, vx: 0, vy: -600 });
    match.advance(game.rules.step);
    assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - 600) < 1e-9);
    return Math.atan2(shot.vx, -shot.vy);
  });
  assert.equal(headings[0], 0);
  assert.ok(headings[1] > 0 && headings[2] > headings[1]);
});

test("drag settings control exponential slowing and zero preserves speed between impacts", () => {
  for (const drag of [0, 0.9, 2]) {
    const match = game.createMatch(2, { physics: { drag } });
    match.state.orbs = [];
    const shot = launch(match, { x: 500, y: 550, vx: 0, vy: -600 });
    match.advance(0.2);
    assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - 600 * Math.exp(-drag * 0.2)) < 1e-8);
  }
});

test("settings changed during flight apply to the next shot and survive round resets", () => {
  const updated = emptyMatch();
  const unchanged = emptyMatch();
  updated.fire();
  unchanged.fire();
  updated.setPhysics({ launchSpeed: 1100, gravityTurnRate: 0, drag: 0 });
  updated.advance(0.2);
  unchanged.advance(0.2);
  for (const key of ["x", "y", "vx", "vy"]) assert.equal(updated.state.shot[key], unchanged.state.shot[key]);
  Object.assign(updated.state.shot, { x: 500, y: 400, vx: 0, vy: 0, age: 0.4 });
  finishTurn(updated);
  updated.fire();
  assert.ok(Math.abs(Math.hypot(updated.state.shot.vx, updated.state.shot.vy) - 1100) < 1e-9);
  assert.deepEqual({ ...updated.state.shot.physics }, { launchSpeed: 1100, gravityTurnRate: 0, drag: 0 });
  updated.state.phase = "round-over";
  updated.nextRound();
  assert.deepEqual({ ...updated.state.physics }, { launchSpeed: 1100, gravityTurnRate: 0, drag: 0 });
  updated.state.phase = "match-over";
  updated.nextRound();
  assert.deepEqual({ ...updated.state.physics }, { launchSpeed: 1100, gravityTurnRate: 0, drag: 0 });
});

test("the automatic sweep reaches both ends of the 83-degree firing range", () => {
  const match = game.createMatch();
  let minimum = 0;
  let maximum = 0;
  for (let tick = 0; tick < 720; tick++) {
    match.advance(game.rules.step);
    const angle = match.state.aimAngle * 180 / Math.PI;
    minimum = Math.min(minimum, angle);
    maximum = Math.max(maximum, angle);
    assert.ok(angle >= -83 && angle <= 83);
  }
  assert.ok(minimum < -82.99 && maximum > 82.99);
});

test("80-degree shots escape a large orb that blocks the previous range, from every station and layout", () => {
  const escapeAngle = 80 * Math.PI / 180;
  for (const layout of ["desktop", "mobile"]) for (let id = 0; id < (layout === "mobile" ? 2 : 4); id++) {
    for (const aim of [0, -1.08, 1.08, -escapeAngle, escapeAngle]) {
      const match = game.createMatch(layout === "mobile" ? 2 : 4, { layout });
      const player = match.state.players[id];
      const base = player.station;
      match.state.activeId = id;
      match.state.orbs = [orb(base.x + base.nx * 220, base.y + base.ny * 220, 220)];
      match.state.aimAngle = aim;
      match.fire();
      const canEscape = Math.abs(aim) === escapeAngle;
      if (aim === 0) assert.equal(player.alive, false, "the direct launch is blocked");
      else {
        const { shot, arena: { field } } = match.state;
        assert.ok(shot, `${layout}, P${id + 1}, angle ${aim}`);
        assert.ok(shot.x >= field.left + game.rules.shotRadius && shot.x <= field.right - game.rules.shotRadius);
        assert.ok(shot.y >= field.top + game.rules.shotRadius && shot.y <= field.bottom - game.rules.shotRadius);
        const obstacle = match.state.orbs[0];
        match.advance(0.1);
        assert.equal(obstacle.hp, canEscape ? 3 : 2, "the wider angle clears an orb hit by the old angle");
        if (canEscape) assert.equal(player.alive, true, "the shot clears the field without immediate elimination");
      }
    }
  }
});

test("every new game starts with a small three-hit orb at the centre", () => {
  for (const count of [2, 3, 4]) {
    const match = game.createMatch(count);
    const centre = match.state.orbs.find(current => current.x === game.rules.width / 2 && current.y === game.rules.height / 2);
    assert.ok(centre, "the centre obstacle must exist before the first shot");
    assert.equal(centre.hp, 3);
    assert.ok(centre.radius >= game.rules.shotRadius && centre.radius <= 30);
    assert.equal(centre.radius, centre.targetRadius);
    assert.equal(match.state.shotCount, 0);
  }
});

test("the centre obstacle intercepts an opening shot aimed straight at the opposite player", () => {
  for (let id = 0; id < 4; id++) {
    const match = game.createMatch(4);
    match.state.activeId = id;
    match.fire();
    match.advance(0.8);
    assert.equal(match.state.orbs[0].hp, 2, "the centre orb must intercept the direct opening shot");
    assert.equal(match.state.orbs.length, 1);
    assert.ok(match.drainEvents().some(event => event.type === "hit"));
  }
});

test("cannon bodies and barrels remain wholly behind their force fields throughout the sweep", () => {
  const match = game.createMatch(4);
  for (const { station: base } of match.state.players) {
    const x = base.cannonX;
    const y = base.cannonY;
    const distance = (x - base.x) * base.nx + (y - base.y) * base.ny;
    assert.ok(distance + game.rules.cannonRadius < 0, "the cannon body must be behind the field");
    for (const aim of [-game.rules.aimRange, 0, game.rules.aimRange]) {
      const angle = base.angle + aim;
      for (const along of [8, game.rules.barrelLength]) for (const across of [-game.rules.barrelHalfWidth, game.rules.barrelHalfWidth]) {
        const tipX = x + Math.cos(angle) * along - Math.sin(angle) * across;
        const tipY = y + Math.sin(angle) * along + Math.cos(angle) * across;
        assert.ok((tipX - base.x) * base.nx + (tipY - base.y) * base.ny < 0, "the entire barrel must stay behind the field");
      }
    }
  }
});

test("new orbs stop growing at the enemy force field instead of the outer wall", () => {
  const match = game.createMatch(4);
  match.state.orbs = [];
  const enemy = match.state.players[2].station;
  launch(match, { x: enemy.x - 110, y: enemy.y, vx: 0, vy: 0, age: 0.4 });
  match.advance(game.rules.step);
  const growing = match.state.orbs.at(-1);
  assert.ok(Math.abs(growing.targetRadius - 110) < 1e-6, "growth must stop at the territory boundary");
  match.advance(0.5);
  assert.ok(growing.x + growing.radius <= enemy.x + 1e-6, "a growing orb must not enter the enemy territory");
});

test("an orb beside an enemy field leaves an angled escape shot for that player", () => {
  const match = game.createMatch(4);
  match.state.orbs = [];
  const enemy = match.state.players[2];
  launch(match, { x: enemy.station.x - 110, y: enemy.station.y, vx: 0, vy: 0, age: 0.4 });
  finishTurn(match);
  match.state.activeId = enemy.id;
  match.state.aimAngle = 80 * Math.PI / 180;
  assert.equal(match.fire(), true);
  assert.equal(enemy.alive, true, "the enemy cannon must not be engulfed by one expanding orb");
  assert.ok(match.state.shot, "the enemy must still be able to shoot at an open angle");
});

test("gravity weakens with shot speed and cannot accelerate a stopped shot", () => {
  function deflection(speed) {
    const match = game.createMatch();
    match.state.orbs = [orb(630, 390, 85)];
    const shot = launch(match, { x: 500, y: 610, vx: 0, vy: -speed });
    match.advance(game.rules.step);
    return { vx: shot.vx, vy: shot.vy };
  }
  const fast = deflection(500);
  const slow = deflection(50);
  assert.ok(fast.vx > 0);
  assert.ok(slow.vx < fast.vx * 0.05, "slow shots must feel much less attraction");
  assert.ok(Math.atan2(slow.vx, -slow.vy) < Math.atan2(fast.vx, -fast.vy), "slow shots must turn more gently");
  const stopped = deflection(0);
  assert.equal(Math.hypot(stopped.vx, stopped.vy), 0);
});

test("gravity preserves the shot's speed while drag slows it independently", () => {
  for (const objects of [[], [orb(650, 350, 85)], [orb(480, 160, 60)], [orb(480, 630, 30)]]) {
    const match = emptyMatch();
    match.state.orbs = objects;
    const speed = 600;
    const shot = launch(match, { x: 480, y: 550, vx: 0, vy: -speed });
    for (let tick = 1; tick <= 60; tick++) {
      match.advance(game.rules.step);
      assert.equal(match.state.phase, "flying");
      assert.ok(objects.every(current => current.hp === 3), "the speed check must precede any collision");
      const expected = speed * Math.exp(-game.rules.drag * tick * game.rules.step);
      assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - expected) < 1e-8, "only drag may change speed before an impact");
    }
  }
});

test("a nearby orb visibly curves a passing shot toward its centre before contact", () => {
  const match = emptyMatch();
  match.state.orbs = [orb(650, 350, 85)];
  const shot = launch(match, { x: 480, y: 550, vx: 0, vy: -600 });
  match.advance(0.5);
  assert.equal(match.state.orbs[0].hp, 3, "the bend must come from attraction, not a collision");
  assert.equal(match.state.phase, "flying");
  assert.ok(shot.x > 500, "attraction must produce a visible curve rather than a subpixel drift");
  assert.ok(shot.vx > 0);
});

test("larger orbs bend the same shot more strongly at the same distance without changing its speed", () => {
  const results = [30, 60, 100].map(radius => {
    const match = emptyMatch();
    match.state.orbs = [orb(650, 350, radius)];
    const shot = launch(match, { x: 480, y: 550, vx: 0, vy: -600 });
    match.advance(game.rules.step);
    return { heading: Math.atan2(shot.vx, -shot.vy), speed: Math.hypot(shot.vx, shot.vy) };
  });
  assert.ok(results[0].heading > 0);
  assert.ok(results[1].heading > results[0].heading);
  assert.ok(results[2].heading > results[1].heading);
  const expected = 600 * Math.exp(-game.rules.drag * game.rules.step);
  assert.ok(results.every(result => Math.abs(result.speed - expected) < 1e-8));
});

test("balanced attraction on opposite sides leaves the heading and drag unchanged", () => {
  const match = emptyMatch();
  match.state.orbs = [orb(350, 350, 60, 3, 98), orb(650, 350, 60, 3, 99)];
  const shot = launch(match, { x: 500, y: 550, vx: 0, vy: -600 });
  match.advance(0.4);
  assert.ok(Math.abs(shot.x - 500) < 1e-8);
  assert.ok(Math.abs(shot.vx) < 1e-8);
  assert.ok(Math.abs(Math.hypot(shot.vx, shot.vy) - 600 * Math.exp(-game.rules.drag * 0.4)) < 1e-8);
});

test("two, three and four players share one fixed rectangle and start with distinct stations", () => {
  const dimensions = [game.rules.width, game.rules.height];
  for (const count of [2, 3, 4]) {
    const match = game.createMatch(count);
    assert.deepEqual([game.rules.width, game.rules.height], dimensions);
    assert.equal(match.state.players.length, count);
    assert.equal(new Set(match.state.players.map(player => player.side)).size, count);
    assert.equal(match.state.activeId, 0);
    assert.equal(match.state.phase, "aiming");
    assert.ok(match.state.players.every(player => player.alive && player.wins === 0));
  }
  for (const count of [1, 5, 2.5, NaN, "3"]) assert.throws(() => game.createMatch(count), /two, three or four/);
});

test("the mobile layout accepts only two players and uses a portrait field", () => {
  const match = game.createMatch(2, { layout: "mobile" });
  const { arena, players, orbs } = match.state;
  assert.ok(arena.height > arena.width);
  assert.equal(players.length, 2);
  assert.deepEqual([orbs[0].x, orbs[0].y, orbs[0].hp], [arena.width / 2, arena.height / 2, 3]);
  assert.equal(players[0].station.x, arena.width / 2);
  assert.equal(players[0].station.y, arena.field.bottom);
  assert.equal(players[1].station.x, arena.width / 2);
  assert.equal(players[1].station.y, arena.field.top);
  for (const count of [3, 4]) assert.throws(() => game.createMatch(count, { layout: "mobile" }), /exactly two/);
  assert.throws(() => game.createMatch(2, { layout: "unknown" }), /Unknown/);
});

test("mobile cannons stay at the top and bottom through rounds and rematches", () => {
  const match = game.createMatch(2, { layout: "mobile" });
  const positions = match.state.players.map(player => ({ ...player.station }));
  for (let round = 0; round < 5; round++) {
    assert.deepEqual(match.state.players.map(player => ({ ...player.station })), positions);
    assert.equal(match.state.activeId, (match.state.roundNumber - 1) % 2);
    match.state.activeId = 0;
    match.state.aimAngle = 0;
    const base = match.state.players[0].station;
    match.state.orbs = [orb(base.x, base.y, 12)];
    match.fire();
    assert.ok(["round-over", "match-over"].includes(match.state.phase));
    assert.equal(match.nextRound(), true);
    assert.equal(match.state.orbs[0].hp, 3);
  }
});

test("the shared fire action shoots for the active player and rejects extra shots until the next turn", () => {
  const match = emptyMatch(4);
  assert.equal(match.fire(), true);
  assert.equal(match.fire(), false);
  match.advance(0.1);
  assert.equal(match.state.players[0].alive, true, "launching inward must not hit the shooter's death line");
  finishTurn(match);
  assert.equal(match.state.activeId, 1);
  assert.equal(match.state.turnNumber, 2);
  assert.equal(match.state.orbs.length, 1);
  assert.equal(match.state.orbs[0].hp, 3);
  assert.equal(match.fire(), true);
  assert.equal(match.drainEvents().filter(event => event.type === "fire").length, 2);
});

test("stationary orbs bend a passing shot toward their centre", () => {
  const match = emptyMatch();
  match.state.orbs.push(orb(630, 390, 85));
  const shot = launch(match, { x: 500, y: 610, vx: 0, vy: -400 });
  match.advance(0.1);
  assert.ok(shot.vx > 0);
  assert.ok(shot.x > 500);
  assert.equal(match.state.orbs[0].hp, 3);
});

test("a fast shot cannot pass through a small orb between simulation steps", () => {
  const match = emptyMatch();
  match.state.orbs.push(orb(500, 400, 7));
  const shot = launch(match, { x: 400, y: 400, vx: 30000, vy: 0 });
  match.advance(game.rules.step);
  assert.equal(match.state.orbs[0].hp, 2);
  assert.ok(shot.vx < 0);
  assert.ok(shot.x < 487);
});

test("a lingering contact removes one hit point, while a separate return impact removes another", () => {
  const match = emptyMatch();
  match.state.orbs.push(orb(500, 400, 80));
  const shot = launch(match, { x: 413.98, y: 400, vx: 3, vy: 0 });
  match.advance(0.1);
  assert.equal(match.state.orbs[0].hp, 2);
  Object.assign(shot, { x: 350, y: 400, vx: 730, vy: 0 });
  match.advance(0.12);
  assert.equal(match.state.orbs[0].hp, 1);
});

test("the third hit destroys an orb and its gravity field", () => {
  const match = emptyMatch();
  match.state.orbs.push(orb(500, 400, 50, 1));
  launch(match, { x: 400, y: 400, vx: 900, vy: 0 });
  match.advance(0.1);
  assert.equal(match.state.orbs.length, 0);
  assert.equal(match.drainEvents().filter(event => event.type === "destroy").length, 1);
});

test("a returning shot is eliminated at its own line and awards exactly one round win", () => {
  const match = game.createMatch();
  const base = match.state.players[0].station;
  launch(match, { x: base.x, y: base.y - 7, vx: 0, vy: 1000 });
  match.advance(0.02);
  assert.equal(match.state.phase, "round-over");
  assert.equal(match.state.players[0].alive, false);
  assert.equal(match.state.winnerId, 1);
  assert.equal(match.state.players[1].wins, 1);
  match.advance(10);
  assert.equal(match.state.players[1].wins, 1);
  assert.equal(match.fire(), false);
});

test("other players' force fields reflect a shot before it can enter their territory", () => {
  const match = emptyMatch(4);
  const shot = launch(match, { x: 450, y: 100, vx: 0, vy: -800 });
  match.advance(0.02);
  assert.equal(match.state.phase, "flying");
  assert.ok(shot.vy > 0);
  assert.ok(shot.y >= game.rules.field.top + game.rules.shotRadius);
  assert.ok(match.state.players.every(player => player.alive));
  Object.assign(shot, { x: 100, y: 350, vx: -800, vy: 0 });
  match.advance(0.02);
  assert.ok(shot.vx > 0);
  assert.ok(shot.x >= game.rules.field.left + game.rules.shotRadius);
  assert.ok(match.state.players.every(player => player.alive));
});

test("unoccupied force fields preserve the same play area for two and three players", () => {
  for (const count of [2, 3]) {
    const match = emptyMatch(count);
    const shot = launch(match, { x: 900, y: 350, vx: 800, vy: 0 });
    match.advance(0.02);
    assert.ok(shot.vx < 0);
    assert.ok(shot.x <= game.rules.field.right - game.rules.shotRadius);
    assert.ok(match.state.players.every(player => player.alive));
  }
});

test("all four cannon orientations enforce only the active shooter's line", () => {
  for (let id = 0; id < 4; id++) {
    const match = game.createMatch(4);
    match.state.activeId = id;
    const base = match.state.players[id].station;
    launch(match, { x: base.x + base.nx * 7, y: base.y + base.ny * 7, vx: -base.nx * 1000, vy: -base.ny * 1000 });
    match.advance(0.02);
    assert.equal(match.state.players[id].alive, false);
    assert.equal(match.state.players.filter(player => player.alive).length, 3);
    match.advance(1.4);
    assert.equal(match.state.activeId, (id + 1) % 4);
    assert.equal(match.state.phase, "aiming");
  }
});

test("a blocked field entry eliminates the shooter instead of placing a shot beyond the orb", () => {
  const match = emptyMatch(3);
  const base = match.state.players[0].station;
  match.state.orbs.push(orb(base.x, base.y - 15, 8));
  assert.equal(match.fire(), true);
  assert.equal(match.state.players[0].alive, false);
  assert.equal(match.state.shot, null);
  assert.equal(match.state.orbs.length, 1);
  match.advance(1.4);
  assert.equal(match.state.activeId, 1);
  finishTurn(match);
  assert.equal(match.state.players.length, 3);
});

test("stopped shots grow to the nearest obstacle without overlapping it", () => {
  for (const obstacle of [null, orb(410, 300, 60)]) {
    const match = emptyMatch();
    if (obstacle) match.state.orbs.push(obstacle);
    launch(match, { x: obstacle ? 300 : 500, y: obstacle ? 300 : 100, vx: 0, vy: 0, age: 0.4 });
    match.advance(game.rules.step);
    assert.equal(match.state.phase, "growing");
    const growing = match.state.orbs.at(-1);
    const expected = obstacle ? Math.hypot(growing.x - obstacle.x, growing.y - obstacle.y) - obstacle.radius : growing.y - game.rules.field.top;
    assert.ok(Math.abs(growing.targetRadius - expected) < 1e-6);
    match.advance(0.5);
    assert.equal(growing.radius, growing.targetRadius);
    if (obstacle) assert.ok(Math.hypot(growing.x - obstacle.x, growing.y - obstacle.y) + 1e-6 >= growing.radius + obstacle.radius);
  }
});

test("fixed simulation steps give the same result at different display refresh rates", () => {
  function simulate(rate) {
    const match = game.createMatch(3);
    match.state.orbs.push(orb(640, 350, 90));
    match.state.aimAngle = 0.4;
    match.fire();
    for (let index = 0; index < rate * 2; index++) match.advance(1 / rate);
    return JSON.parse(JSON.stringify(match.state));
  }
  assert.deepEqual(simulate(30), simulate(60));
  assert.deepEqual(simulate(60), simulate(144));
});

test("rounds preserve scores, rotate stations and starters, and a new match resets every player", () => {
  for (const count of [2, 3, 4]) {
    const match = game.createMatch(count);
    const winnerId = count - 1;
    assert.equal(match.nextRound(), false);
    for (let round = 1; round <= 3; round++) {
      assert.equal(match.state.roundNumber, round);
      assert.equal(match.state.activeId, (round - 1) % count);
      for (let id = 0; id < count - 1; id++) {
        match.state.activeId = id;
        match.state.phase = "aiming";
        match.state.aimAngle = 0;
        const base = match.state.players[id].station;
        match.state.orbs = [orb(base.x, base.y, 12)];
        match.fire();
      }
      assert.equal(match.state.winnerId, winnerId);
      assert.equal(match.state.players[winnerId].wins, round);
      assert.equal(match.state.phase, round === 3 ? "match-over" : "round-over");
      const priorSide = match.state.players[0].side;
      assert.equal(match.nextRound(), true);
      assert.ok(match.state.players.every(player => player.alive));
      assert.equal(match.state.orbs.length, 1);
      const centre = match.state.orbs[0];
      assert.deepEqual([centre.x, centre.y, centre.hp, centre.radius], [game.rules.width / 2, game.rules.height / 2, 3, game.rules.centreRadius]);
      assert.equal(match.state.shot, null);
      assert.equal(match.state.shotCount, 0);
      if (round < 3) assert.equal(match.state.players[0].side, (priorSide + 1) % 4);
    }
    assert.equal(match.state.roundNumber, 1);
    assert.ok(match.state.players.every(player => player.wins === 0));
  }
});

test("desktop and mobile matches finish with finite, non-overlapping orbs", () => {
  for (const { count, layout } of [{ count: 2, layout: "desktop" }, { count: 3, layout: "desktop" }, { count: 4, layout: "desktop" }, { count: 2, layout: "mobile" }]) {
    let seed = 8421 + count;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const match = game.createMatch(count, { layout });
    const { field } = match.state.arena;
    for (let shot = 0; shot < 400 && match.state.phase !== "match-over"; shot++) {
      if (match.state.phase === "round-over") match.nextRound();
      match.state.aimAngle = (random() * 2 - 1) * game.rules.aimRange;
      if (!game.getLaunch(match.state.players[match.state.activeId], match.state.aimAngle, match.state.arena)) {
        assert.equal(match.fire(), false, "directions outside the field wait for a valid angle");
        continue;
      }
      assert.equal(match.fire(), true);
      finishTurn(match);
      for (const current of match.state.orbs) {
        assert.ok([current.x, current.y, current.radius].every(Number.isFinite));
        assert.ok(current.radius >= 0);
        assert.ok(current.x - current.radius >= field.left - 0.02);
        assert.ok(current.y - current.radius >= field.top - 0.02);
        assert.ok(current.x + current.radius <= field.right + 0.02);
        assert.ok(current.y + current.radius <= field.bottom + 0.02);
        for (const other of match.state.orbs) if (other.id !== current.id) {
          assert.ok(Math.hypot(current.x - other.x, current.y - other.y) >= current.radius + other.radius - 0.02, "orbs must not overlap");
        }
      }
    }
    assert.equal(match.state.phase, "match-over", `${count} ${layout} players must be able to finish a match`);
    assert.equal(match.state.players[match.state.winnerId].wins, 3);
  }
});

test("Orbital registers in Games and its classic scripts work with the static route generator", () => {
  const pageContext = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(root, "pages/orbital.js"), "utf8"), pageContext);
  const page = pageContext.window.gagunPageModules[0];
  assert.equal(page.id, "orbital");
  assert.equal(page.sectionId, "games");
  assert.notEqual(page.requiresDesktop, true);
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const controllerIndex = index.indexOf('src="pages/orbital.js');
  for (const source of ["engine", "renderer", "audio", "debug"]) {
    const dependencyIndex = index.indexOf(`src="assets/orbital/${source}.js`);
    assert.ok(dependencyIndex >= 0 && dependencyIndex < controllerIndex);
  }
  vm.runInContext(fs.readFileSync(path.join(root, "locales/en.js"), "utf8"), pageContext);
  const messages = pageContext.window.gagunLocales.en.pages.orbital;
  const controller = fs.readFileSync(path.join(root, "pages/orbital.js"), "utf8") + fs.readFileSync(path.join(root, "assets/orbital/debug.js"), "utf8");
  for (const [, key] of controller.matchAll(/text\("([^"$]+)"/g)) assert.equal(typeof messages[key], "string", `missing UI text: ${key}`);
  for (const phase of ["lobby", "countdown", "aiming", "flying", "growing", "handoff", "paused", "result"]) {
    assert.equal(typeof messages[`${phase}Title`], "string");
  }
});
