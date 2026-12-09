(function () {
  "use strict";

  const game = window.gagunOrbital = window.gagunOrbital || {};
  const width = 1000;
  const height = 760;
  const wall = 36;
  const deathInset = 52;
  function createArena(width, height) {
    return Object.freeze({ width, height, field: Object.freeze({ left: wall + deathInset, top: wall + deathInset, right: width - wall - deathInset, bottom: height - wall - deathInset }) });
  }
  const arenas = Object.freeze({ desktop: createArena(width, height), mobile: createArena(height, width) });
  const rules = Object.freeze({
    width, height, wall, deathInset, arenas,
    field: arenas.desktop.field,
    step: 1 / 120, shotRadius: 6,
    cannonSetback: 34, cannonRadius: 18, barrelLength: 28, barrelHalfWidth: 4,
    centreRadius: 22,
    launchSpeed: 900, drag: 0.9, restitution: 0.86,
    gravityTurnRate: 6, gravitySoftening: 32, maxTurnRate: 3,
    stopSpeed: 26, maxFlight: 7, growthSpeed: 290,
    aimSpeed: 1.18, aimRange: 83 * Math.PI / 180, handoffDuration: 0.85,
    targetWins: 3,
  });
  const physicsControls = Object.freeze({
    launchSpeed: Object.freeze({ min: 200, max: 1400, step: 10, precision: 0, defaultValue: rules.launchSpeed }),
    gravityTurnRate: Object.freeze({ min: 0, max: 24, step: 0.5, precision: 1, defaultValue: rules.gravityTurnRate }),
    drag: Object.freeze({ min: 0, max: 2, step: 0.02, precision: 2, defaultValue: rules.drag }),
  });
  const aimRangeControl = Object.freeze({ min: 0, max: 90, step: 1, precision: 0, defaultValue: Math.round(rules.aimRange * 180 / Math.PI) });

  function normalizeAimRange(value) {
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(90, value)) : aimRangeControl.defaultValue;
  }

  function normalizePhysics(values) {
    return Object.freeze(Object.fromEntries(Object.entries(physicsControls).map(([key, control]) => {
      const value = values[key];
      return [key, typeof value === "number" && Number.isFinite(value) ? Math.max(control.min, Math.min(control.max, value)) : control.defaultValue];
    })));
  }
  const identities = Object.freeze([
    Object.freeze({ id: 0, name: "Aqua", color: "#65e3e4" }),
    Object.freeze({ id: 1, name: "Amber", color: "#ffc56c" }),
    Object.freeze({ id: 2, name: "Violet", color: "#bda3ff" }),
    Object.freeze({ id: 3, name: "Mint", color: "#8be6ac" }),
  ]);
  const seats = [0, 2, 1, 3];

  function station(side, arena) {
    const { field, width, height } = arena;
    const base = [
      { x: width / 2, y: field.bottom, nx: 0, ny: -1, angle: -Math.PI / 2 },
      { x: field.right, y: height / 2, nx: -1, ny: 0, angle: Math.PI },
      { x: width / 2, y: field.top, nx: 0, ny: 1, angle: Math.PI / 2 },
      { x: field.left, y: height / 2, nx: 1, ny: 0, angle: 0 },
    ][side];
    return { ...base, cannonX: base.x - base.nx * rules.cannonSetback, cannonY: base.y - base.ny * rules.cannonSetback };
  }

  function getLaunch(player, aimAngle, arena) {
    const base = player.station;
    const angle = base.angle + aimAngle;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const inward = dx * base.nx + dy * base.ny;
    if (inward < 1e-9) return null;
    const distance = (rules.cannonSetback + rules.shotRadius + 2) / inward;
    const x = base.cannonX + dx * distance;
    const y = base.cannonY + dy * distance;
    const { field } = arena;
    if (x < field.left + rules.shotRadius || x > field.right - rules.shotRadius || y < field.top + rules.shotRadius || y > field.bottom - rules.shotRadius) return null;
    return { angle, dx, dy, distance, x, y };
  }

  function initialOrbs(arena) {
    return [{ id: 0, x: arena.width / 2, y: arena.height / 2, radius: rules.centreRadius, targetRadius: rules.centreRadius, hp: 3, color: "#b9d9e6" }];
  }

  function createMatch(playerCount = 2, { layout = "desktop", physics = {}, aimRangeDegrees = aimRangeControl.defaultValue } = {}) {
    if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > 4) {
      throw new Error("Orbital needs two, three or four players.");
    }
    if (!Object.hasOwn(arenas, layout)) throw new Error("Unknown Orbital layout.");
    if (layout === "mobile" && playerCount !== 2) throw new Error("The mobile layout needs exactly two players.");
    const arena = arenas[layout];
    const state = {
      phase: "aiming", playerCount, layout, arena, physics: normalizePhysics(physics), roundNumber: 1, activeId: 0,
      players: identities.slice(0, playerCount).map(player => ({ ...player, alive: true, wins: 0, side: seats[player.id], station: station(seats[player.id], arena) })),
      orbs: initialOrbs(arena), shot: null, growingId: null, trail: null, effects: [],
      elapsed: 0, aimAngle: 0, aimRangeDegrees: normalizeAimRange(aimRangeDegrees), handoffLeft: 0, turnNumber: 1,
      shotCount: 0, winnerId: null,
    };
    let accumulator = 0;
    let nextOrbId = 1;
    let events = [];

    function setPhysics(values) {
      state.physics = normalizePhysics({ ...state.physics, ...values });
    }

    function setAimRange(degrees) {
      state.aimRangeDegrees = normalizeAimRange(degrees);
      updateAim();
    }

    function emit(type, details = {}) {
      events.push({ type, ...details });
      if (["hit", "destroy", "elimination", "settle"].includes(type)) {
        state.effects.push({ type, at: state.elapsed, ...details });
      }
    }

    function updateAim() {
      state.aimAngle = Math.sin(state.elapsed * rules.aimSpeed + state.activeId * 0.9) * state.aimRangeDegrees * Math.PI / 180;
    }

    function endTrail() {
      if (state.trail) state.trail.stoppedAt = state.elapsed;
    }

    function eliminate() {
      const player = state.players[state.activeId];
      player.alive = false;
      emit("elimination", { playerId: player.id, x: state.shot?.x ?? player.station.x, y: state.shot?.y ?? player.station.y, color: player.color });
      state.shot = null;
      endTrail();
      const survivors = state.players.filter(candidate => candidate.alive);
      if (survivors.length === 1) {
        const winner = survivors[0];
        winner.wins++;
        state.winnerId = winner.id;
        state.phase = winner.wins >= rules.targetWins ? "match-over" : "round-over";
        emit(state.phase, { playerId: winner.id });
      } else {
        state.phase = "handoff";
        state.handoffLeft = rules.handoffDuration + 0.4;
      }
    }

    function fire() {
      if (state.phase !== "aiming") return false;
      const player = state.players[state.activeId];
      const base = player.station;
      const launch = getLaunch(player, state.aimAngle, arena);
      if (!launch) return false;
      const { x, y, dx, dy, distance } = launch;
      state.shotCount++;
      emit("fire", { playerId: player.id });
      // The launch crosses the field, so check that short path before placing the shot inside it.
      const blocked = state.orbs.some(orb => {
        const along = Math.max(0, Math.min(distance, (orb.x - base.cannonX) * dx + (orb.y - base.cannonY) * dy));
        return Math.hypot(orb.x - base.cannonX - along * dx, orb.y - base.cannonY - along * dy) <= orb.radius + rules.shotRadius;
      });
      if (blocked) {
        eliminate();
        return true;
      }
      state.shot = { x, y, vx: dx * state.physics.launchSpeed, vy: dy * state.physics.launchSpeed, physics: state.physics, age: 0, contacts: new Set() };
      state.trail = { points: [{ x, y }], color: player.color, stoppedAt: null };
      state.phase = "flying";
      return true;
    }

    function settle() {
      const shot = state.shot;
      const { field } = arena;
      let radius = Math.min(shot.x - field.left, field.right - shot.x, shot.y - field.top, field.bottom - shot.y);
      for (const orb of state.orbs) radius = Math.min(radius, Math.hypot(shot.x - orb.x, shot.y - orb.y) - orb.radius);
      const orb = {
        id: nextOrbId++, x: shot.x, y: shot.y,
        radius: Math.min(rules.shotRadius, Math.max(0, radius)), targetRadius: Math.max(0, radius),
        hp: 3, color: state.players[state.activeId].color,
      };
      state.orbs.push(orb);
      state.growingId = orb.id;
      state.shot = null;
      state.phase = "growing";
      endTrail();
      emit("settle", { x: orb.x, y: orb.y, color: orb.color });
    }

    function findCollision(shot, duration) {
      const radius = rules.shotRadius;
      const { field } = arena;
      let result = null;
      function consider(time, details) {
        if (time >= -1e-9 && time <= duration + 1e-9 && (!result || time < result.time)) {
          result = { time: Math.max(0, time), ...details };
        }
      }
      const base = state.players[state.activeId].station;
      const distance = (shot.x - base.x) * base.nx + (shot.y - base.y) * base.ny;
      const outward = shot.vx * base.nx + shot.vy * base.ny;
      if (outward < 0) consider((radius - distance) / outward, { type: "death" });

      if (shot.vx < 0) consider((field.left + radius - shot.x) / shot.vx, { type: "wall", nx: 1, ny: 0 });
      if (shot.vx > 0) consider((field.right - radius - shot.x) / shot.vx, { type: "wall", nx: -1, ny: 0 });
      if (shot.vy < 0) consider((field.top + radius - shot.y) / shot.vy, { type: "wall", nx: 0, ny: 1 });
      if (shot.vy > 0) consider((field.bottom - radius - shot.y) / shot.vy, { type: "wall", nx: 0, ny: -1 });

      const speedSquared = shot.vx ** 2 + shot.vy ** 2;
      if (speedSquared < 1e-10) return result;
      for (const orb of state.orbs) {
        const dx = shot.x - orb.x;
        const dy = shot.y - orb.y;
        const dot = dx * shot.vx + dy * shot.vy;
        if (dot >= 0) continue;
        const gap = dx * dx + dy * dy - (orb.radius + radius) ** 2;
        const discriminant = dot * dot - speedSquared * gap;
        if (discriminant < 0) continue;
        consider((-dot - Math.sqrt(discriminant)) / speedSquared, { type: "orb", orb });
      }
      return result;
    }

    function advanceShot() {
      const shot = state.shot;
      shot.age += rules.step;
      const speed = Math.hypot(shot.vx, shot.vy);
      let turnRate = 0;
      for (const orb of state.orbs) {
        const dx = orb.x - shot.x;
        const dy = orb.y - shot.y;
        const distance = Math.hypot(dx, dy);
        if (distance > orb.radius + rules.shotRadius + 1) shot.contacts.delete(orb.id);
        if (speed > 0 && distance > 0) {
          const towardOrb = (shot.vx * dy - shot.vy * dx) / (speed * distance);
          const attraction = orb.radius ** 2 / (distance ** 2 + rules.gravitySoftening ** 2);
          turnRate += shot.physics.gravityTurnRate * attraction * towardOrb;
        }
      }
      const speedScale = Math.min(1, speed / shot.physics.launchSpeed);
      const turn = Math.max(-rules.maxTurnRate, Math.min(rules.maxTurnRate, turnRate)) * speedScale * rules.step;
      const cosine = Math.cos(turn);
      const sine = Math.sin(turn);
      const damping = Math.exp(-shot.physics.drag * rules.step);
      const vx = shot.vx;
      const vy = shot.vy;
      shot.vx = (vx * cosine - vy * sine) * damping;
      shot.vy = (vx * sine + vy * cosine) * damping;

      let remaining = rules.step;
      for (let collisionCount = 0; remaining > 1e-9 && collisionCount < 8; collisionCount++) {
        const hit = findCollision(shot, remaining);
        const travel = hit ? hit.time : remaining;
        shot.x += shot.vx * travel;
        shot.y += shot.vy * travel;
        remaining -= travel;
        if (!hit) break;
        if (hit.type === "death") { eliminate(); return; }
        let nx = hit.nx;
        let ny = hit.ny;
        if (hit.type === "orb") {
          const distance = Math.hypot(shot.x - hit.orb.x, shot.y - hit.orb.y);
          nx = (shot.x - hit.orb.x) / distance;
          ny = (shot.y - hit.orb.y) / distance;
          if (!shot.contacts.has(hit.orb.id)) {
            shot.contacts.add(hit.orb.id);
            hit.orb.hp--;
            emit("hit", { x: shot.x, y: shot.y, color: hit.orb.color, hp: hit.orb.hp });
            if (hit.orb.hp === 0) {
              state.orbs.splice(state.orbs.indexOf(hit.orb), 1);
              emit("destroy", { x: hit.orb.x, y: hit.orb.y, color: hit.orb.color, radius: hit.orb.radius });
            }
          }
        }
        const normalSpeed = shot.vx * nx + shot.vy * ny;
        shot.vx -= (1 + rules.restitution) * normalSpeed * nx;
        shot.vy -= (1 + rules.restitution) * normalSpeed * ny;
        shot.x += nx * 0.01;
        shot.y += ny * 0.01;
      }
      state.trail.points.push({ x: shot.x, y: shot.y });
      if (state.trail.points.length > 130) state.trail.points.shift();
      if (shot.age >= rules.maxFlight || (shot.age > 0.3 && Math.hypot(shot.vx, shot.vy) < rules.stopSpeed)) settle();
    }

    function tick() {
      state.elapsed += rules.step;
      state.effects = state.effects.filter(effect => state.elapsed - effect.at < 1.1);
      if (state.phase === "aiming") updateAim();
      if (state.phase === "flying") advanceShot();
      else if (state.phase === "growing") {
        const orb = state.orbs.find(candidate => candidate.id === state.growingId);
        orb.radius = Math.min(orb.targetRadius, orb.radius + rules.growthSpeed * rules.step);
        if (orb.radius >= orb.targetRadius) {
          state.growingId = null;
          state.phase = "handoff";
          state.handoffLeft = rules.handoffDuration;
        }
      } else if (state.phase === "handoff") {
        state.handoffLeft -= rules.step;
        if (state.handoffLeft <= 0) {
          do { state.activeId = (state.activeId + 1) % state.playerCount; } while (!state.players[state.activeId].alive);
          state.turnNumber++;
          state.phase = "aiming";
          updateAim();
          emit("turn", { playerId: state.activeId });
        }
      }
    }

    function advance(seconds) {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      accumulator += seconds;
      while (accumulator + 1e-10 >= rules.step) {
        tick();
        accumulator -= rules.step;
      }
    }

    function nextRound() {
      if (!["round-over", "match-over"].includes(state.phase)) return false;
      const newMatch = state.phase === "match-over";
      state.roundNumber = newMatch ? 1 : state.roundNumber + 1;
      for (const player of state.players) {
        player.alive = true;
        if (newMatch) player.wins = 0;
        player.side = (seats[player.id] + (layout === "mobile" ? 0 : state.roundNumber - 1)) % 4;
        player.station = station(player.side, arena);
      }
      Object.assign(state, {
        phase: "aiming", activeId: (state.roundNumber - 1) % state.playerCount,
        orbs: initialOrbs(arena), shot: null, growingId: null, trail: null, effects: [],
        elapsed: 0, handoffLeft: 0, turnNumber: 1, shotCount: 0, winnerId: null,
      });
      accumulator = 0;
      nextOrbId = 1;
      events = [];
      updateAim();
      return true;
    }

    return { state, fire, advance, nextRound, setPhysics, setAimRange, drainEvents() { const pending = events; events = []; return pending; } };
  }

  Object.assign(game, { rules, physicsControls, aimRangeControl, identities, getLaunch, createMatch });
}());
