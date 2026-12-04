(function () {
  "use strict";
  const game = window.gagunOrbital;

  function createRenderer(canvas) {
    const ctx = canvas.getContext("2d");
    const { wall, cannonRadius, barrelLength, barrelHalfWidth } = game.rules;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const nextHeight = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== nextWidth) canvas.width = nextWidth;
      if (canvas.height !== nextHeight) canvas.height = nextHeight;
    }

    function circle(x, y, radius) {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
    }

    function drawGrid(state, reducedMotion) {
      const { width, height } = state.arena;
      const spacing = 44;
      const points = [];
      for (let y = 0; y <= height + spacing; y += spacing) {
        const row = [];
        for (let x = 0; x <= width + spacing; x += spacing) {
          let offsetX = 0;
          let offsetY = 0;
          if (!reducedMotion) for (const orb of state.orbs) {
            const dx = orb.x - x;
            const dy = orb.y - y;
            const distance = Math.hypot(dx, dy);
            if (distance < orb.radius || distance === 0) continue;
            const pull = Math.min(16, 22 * orb.radius ** 2 / (distance ** 2 + 900));
            offsetX += dx / distance * pull;
            offsetY += dy / distance * pull;
          }
          row.push({ x: x + offsetX, y: y + offsetY });
        }
        points.push(row);
      }
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = "#78a9c316";
      ctx.beginPath();
      for (const row of points) row.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
      for (let x = 0; x < points[0].length; x++) points.forEach((row, index) => index ? ctx.lineTo(row[x].x, row[x].y) : ctx.moveTo(row[x].x, row[x].y));
      ctx.stroke();
      for (let index = 0; index < 45; index++) {
        const x = (index * 317 + 71) % width;
        const y = (index * 193 + 29) % height;
        ctx.fillStyle = index % 4 ? "#a3c6db3d" : "#d1f0ff70";
        ctx.fillRect(x, y, index % 4 ? 1 : 2, index % 4 ? 1 : 2);
      }
    }

    function drawOrb(orb, growing, minimumFont) {
      const radius = orb.radius;
      if (radius < 0.5) return;
      const glow = ctx.createRadialGradient(orb.x, orb.y, radius * 0.6, orb.x, orb.y, radius + 24);
      glow.addColorStop(0, `${orb.color}0a`);
      glow.addColorStop(0.75, `${orb.color}13`);
      glow.addColorStop(1, `${orb.color}00`);
      circle(orb.x, orb.y, radius + 24);
      ctx.fillStyle = glow;
      ctx.fill();
      const fill = ctx.createRadialGradient(orb.x - radius * 0.3, orb.y - radius * 0.35, 0, orb.x, orb.y, radius);
      fill.addColorStop(0, `${orb.color}36`);
      fill.addColorStop(0.75, `${orb.color}10`);
      fill.addColorStop(1, `${orb.color}25`);
      circle(orb.x, orb.y, radius);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = `${orb.color}${growing ? "ff" : "a0"}`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (radius > 20) {
        for (let index = 0; index < 3; index++) {
          ctx.beginPath();
          const start = -Math.PI / 2 + index * Math.PI * 2 / 3 + 0.12;
          ctx.arc(orb.x, orb.y, radius - 5, start, start + Math.PI * 2 / 3 - 0.24);
          ctx.strokeStyle = `${orb.color}${index < orb.hp ? "b0" : "18"}`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        circle(orb.x, orb.y, 2);
        ctx.fillStyle = `${orb.color}50`;
        ctx.fill();
      }
      ctx.font = `500 ${Math.min(48, Math.max(minimumFont, radius * 0.46))}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f0faff";
      ctx.shadowColor = orb.color;
      ctx.shadowBlur = 8;
      ctx.fillText(String(orb.hp), orb.x, orb.y + 1);
      ctx.shadowBlur = 0;
    }

    function drawFields(state, lobby) {
      const { field } = state.arena;
      const sides = [
        [field.left, field.bottom, field.right, field.bottom],
        [field.right, field.top, field.right, field.bottom],
        [field.left, field.top, field.right, field.top],
        [field.left, field.top, field.left, field.bottom],
      ];
      ctx.save();
      sides.forEach(([x1, y1, x2, y2], side) => {
        const player = state.players.find(candidate => candidate.side === side);
        const active = !lobby && player?.alive && player.id === state.activeId && !["round-over", "match-over"].includes(state.phase);
        ctx.strokeStyle = `${player?.color ?? "#8baac1"}${active ? "c0" : "55"}`;
        ctx.lineWidth = active ? 1.7 : 1;
        ctx.setLineDash(active ? [9, 8] : [4, 9]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      });
      ctx.restore();
    }

    function drawStation(player, state, lobby, minimumFont) {
      const base = player.station;
      const active = !lobby && player.alive && player.id === state.activeId && !["round-over", "match-over"].includes(state.phase);
      const aimAngle = active ? state.aimAngle : 0;
      const launch = game.getLaunch(player, aimAngle, state.arena);
      const angle = base.angle + aimAngle;
      ctx.save();
      ctx.globalAlpha = player.alive ? 1 : 0.22;
      ctx.translate(base.cannonX, base.cannonY);
      if (active && state.phase === "aiming" && launch) {
        ctx.beginPath();
        const entryX = launch.x - base.cannonX;
        const entryY = launch.y - base.cannonY;
        ctx.moveTo(entryX, entryY);
        ctx.lineTo(entryX + launch.dx * 58, entryY + launch.dy * 58);
        ctx.strokeStyle = `${player.color}65`;
        ctx.setLineDash([2, 7]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      circle(0, 0, cannonRadius);
      ctx.fillStyle = "#0c1a27";
      ctx.fill();
      ctx.strokeStyle = `${player.color}${active ? "ff" : "70"}`;
      ctx.lineWidth = active ? 2 : 1;
      ctx.shadowColor = player.color;
      ctx.shadowBlur = active ? 18 : 0;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = player.color;
      ctx.beginPath();
      ctx.roundRect(8, -barrelHalfWidth, barrelLength - 8, barrelHalfWidth * 2, 3);
      ctx.fill();
      ctx.restore();
      circle(0, 0, 10);
      ctx.fillStyle = `${player.color}28`;
      ctx.fill();
      circle(0, 0, 4);
      ctx.fillStyle = player.color;
      ctx.fill();
      ctx.font = `600 ${Math.max(13, minimumFont)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = player.color;
      ctx.fillText(`P${player.id + 1}`, -base.ny * 36, base.nx * 36);
      ctx.restore();
    }

    function draw(state, { lobby = false, reducedMotion = false, trails = state.trail ? [state.trail] : [], shots = state.shot ? [state.shot] : [] } = {}) {
      const { width, height, field } = state.arena;
      const minimumFont = Math.max(12, 9 * width / Math.max(1, canvas.clientWidth));
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      const background = ctx.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, "#101e30");
      background.addColorStop(0.5, "#0b1724");
      background.addColorStop(1, "#101c2b");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(field.left, field.top, field.right - field.left, field.bottom - field.top);
      ctx.clip();
      drawGrid(state, reducedMotion);
      for (const orb of state.orbs) drawOrb(orb, orb.id === state.growingId, minimumFont);
      for (const trail of trails) {
        const fade = trail.stoppedAt === null ? 1 : Math.max(0, 1 - (state.elapsed - trail.stoppedAt) / 1.2);
        const points = trail.points;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.strokeStyle = trail.color;
        if (trail.fullPath) {
          ctx.globalAlpha = fade * 0.45;
          ctx.beginPath();
          points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
          ctx.stroke();
        } else {
          for (let index = 1; index < points.length; index++) {
            ctx.globalAlpha = fade * index / points.length * 0.6;
            ctx.beginPath();
            ctx.moveTo(points[index - 1].x, points[index - 1].y);
            ctx.lineTo(points[index].x, points[index].y);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      for (const shot of shots) {
        circle(shot.x, shot.y, game.rules.shotRadius);
        ctx.fillStyle = "#f1ffff";
        ctx.shadowColor = state.players[state.activeId].color;
        ctx.shadowBlur = 18;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      if (!reducedMotion) for (const effect of state.effects) {
        const age = state.elapsed - effect.at;
        const lifetime = effect.type === "destroy" ? 1 : 0.6;
        if (age > lifetime) continue;
        ctx.globalAlpha = Math.max(0, 1 - age / lifetime);
        ctx.strokeStyle = effect.color;
        ctx.fillStyle = effect.color;
        ctx.lineWidth = 1.4;
        circle(effect.x, effect.y, (effect.radius || 4) + age * 75);
        ctx.stroke();
        if (effect.type !== "settle") for (let index = 0; index < 10; index++) {
          const angle = index * Math.PI / 5 + effect.x;
          circle(effect.x + Math.cos(angle) * age * 110, effect.y + Math.sin(angle) * age * 110, 2.5 * (1 - age / lifetime));
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      ctx.strokeStyle = "#8fb5cd32";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(wall, wall, width - wall * 2, height - wall * 2, 5);
      ctx.stroke();
      drawFields(state, lobby);
      for (const player of state.players) drawStation(player, state, lobby, minimumFont);
    }

    resize();
    return { draw, resize };
  }

  game.createRenderer = createRenderer;
}());
