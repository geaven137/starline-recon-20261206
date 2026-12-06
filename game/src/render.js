// The painter: a layered starfield, the sites worth reaching, rocks, ion storms, the survey ship
// and its instruments, all on one 2D canvas. It reads the world's state and draws a frame; it
// never changes the simulation.
//
// What it borrows, and from where (design lessons only, no names, art or numbers but this game's):
// Elite Dangerous' scan-and-report feel, where a scan answers with a count of what is left, and its
// lesson that HUD text must stay readable over black space, so every panel here is filled and edged
// rather than floating; No Man's Sky's promise that the next world may be the rare bright one, with
// a waypoint compass and coloured points of interest so the player always knows where to go; Kerbal
// Space Program's persistent, awe-scale system where the map itself is the point; Hardspace:
// Shipbreaker's shift clock and efficiency scoring, and its salvage-and-catalogue mood for
// derelicts; Space Engineers' consumables that must be planned for. The ship, the sites, the finding
// lines, the storms and every label are this game's own.
import { VIEW, MAP } from './config.js';
import { createRandom } from './random.js';

const FONT = '600 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_SM = '500 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_TITLE = '700 58px system-ui, -apple-system, Segoe UI, sans-serif';
const FONT_SUB = '500 18px system-ui, -apple-system, Segoe UI, sans-serif';

const KIND = {
  planet: { light: '#8fdcff', dark: '#0e3358', tag: 'GAS WORLD' },
  moon: { light: '#dde5f3', dark: '#323b4a', tag: 'MOON' },
  relay: { light: '#a6ffd4', dark: '#0e4030', tag: 'RELAY' },
  derelict: { light: '#ffca7a', dark: '#452c0f', tag: 'DERELICT' },
  comet: { light: '#cdbcff', dark: '#2a2150', tag: 'COMET' },
};
const RARE = { light: '#ffe58a', dark: '#5b3d07', tag: 'RARE WORLD' };

/** Stars, clouds and a galactic band for one seed: laid out once, reused every frame. */
function makeBackdrop(seed) {
  const random = createRandom(seed * 7919 + 13);
  const stars = Array.from({ length: 520 }, () => ({
    x: random() * MAP.width,
    y: random() * MAP.height,
    depth: 0.2 + random() * 0.8,
    r: 0.4 + random() * 1.5,
    alpha: 0.2 + random() * 0.65,
    warm: random() < 0.22,
  }));
  const clouds = Array.from({ length: 8 }, () => ({
    x: random() * MAP.width,
    y: random() * MAP.height,
    r: 190 + random() * 300,
    hue: 185 + random() * 130,
    alpha: 0.05 + random() * 0.07,
  }));
  const band = { x: random() * MAP.width, y: random() * MAP.height, angle: -0.32 + random() * 0.2, width: 460 + random() * 220 };
  return { stars, clouds, band };
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(7, 12, 24, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122, 178, 255, 0.34)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText(title, x + 12, y + 17);
    ctx.strokeStyle = 'rgba(122, 178, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 24.5);
    ctx.lineTo(x + w - 1, y + 24.5);
    ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, fraction, color, label) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(2, w * Math.max(0, Math.min(1, fraction))), h, h / 2);
  ctx.fill();
  if (label) {
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dce9ff';
    ctx.fillText(label, x + w + 8, y + h - 1);
  }
}

export function createRenderer(seed) {
  const backdrop = makeBackdrop(seed);

  function camera(state) {
    return {
      x: Math.max(0, Math.min(MAP.width - VIEW.width, state.ship.x - VIEW.width / 2)),
      y: Math.max(0, Math.min(MAP.height - VIEW.height, state.ship.y - VIEW.height / 2)),
    };
  }

  function drawWorld(ctx, state, cam) {
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // The galactic band, drawn in map space so it drifts with the ship.
    ctx.save();
    ctx.translate(backdrop.band.x - cam.x * 0.35, backdrop.band.y - cam.y * 0.35);
    ctx.rotate(backdrop.band.angle);
    const bandGrad = ctx.createLinearGradient(0, -120, 0, 120);
    bandGrad.addColorStop(0, 'rgba(90, 140, 220, 0)');
    bandGrad.addColorStop(0.5, 'rgba(150, 190, 255, 0.09)');
    bandGrad.addColorStop(1, 'rgba(90, 140, 220, 0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(-1400, -120, 2800, 240);
    ctx.restore();

    for (const cloud of backdrop.clouds) {
      const px = cloud.x - cam.x * 0.55;
      const py = cloud.y - cam.y * 0.55;
      if (px < -cloud.r || py < -cloud.r || px > VIEW.width + cloud.r || py > VIEW.height + cloud.r) continue;
      const grad = ctx.createRadialGradient(px, py, 0, px, py, cloud.r);
      grad.addColorStop(0, `hsla(${cloud.hue}, 72%, 58%, ${cloud.alpha})`);
      grad.addColorStop(1, 'hsla(220, 72%, 42%, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px - cloud.r, py - cloud.r, cloud.r * 2, cloud.r * 2);
    }
    for (const star of backdrop.stars) {
      const px = star.x - cam.x * star.depth;
      const py = star.y - cam.y * star.depth;
      if (px < -4 || py < -4 || px > VIEW.width + 4 || py > VIEW.height + 4) continue;
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = star.warm ? '#ffd9b0' : '#e6f0ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(120, 180, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let x = -(cam.x % 120); x < VIEW.width; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIEW.height);
      ctx.stroke();
    }
    for (let y = -(cam.y % 120); y < VIEW.height; y += 120) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW.width, y);
      ctx.stroke();
    }

    for (const storm of state.storms) {
      const px = storm.x - cam.x;
      const py = storm.y - cam.y;
      if (px < -storm.r - 40 || py < -storm.r - 40 || px > VIEW.width + storm.r + 40 || py > VIEW.height + storm.r + 40) continue;
      const grad = ctx.createRadialGradient(px, py, storm.r * 0.15, px, py, storm.r);
      grad.addColorStop(0, 'rgba(150, 110, 255, 0.05)');
      grad.addColorStop(0.7, 'rgba(126, 92, 230, 0.13)');
      grad.addColorStop(1, 'rgba(110, 80, 210, 0.02)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, storm.r, 0, Math.PI * 2);
      ctx.fill();
      for (let ring = 0; ring < 3; ring += 1) {
        ctx.strokeStyle = `rgba(178, 150, 255, ${0.3 - ring * 0.08})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, storm.r * (0.4 + ring * 0.28), storm.phase + ring, storm.phase + ring + 2.1);
        ctx.stroke();
      }
      ctx.font = FONT_SM;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(196, 176, 255, 0.72)';
      ctx.fillText('ION STORM', px, py + 4);
    }

    for (const rock of state.rocks) {
      const px = rock.x - cam.x;
      const py = rock.y - cam.y;
      if (px < -60 || py < -60 || px > VIEW.width + 60 || py > VIEW.height + 60) continue;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rock.angle);
      ctx.beginPath();
      rock.shape.forEach((factor, index) => {
        const a = (index / rock.shape.length) * Math.PI * 2;
        const r = rock.size * factor;
        if (index === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      });
      ctx.closePath();
      ctx.fillStyle = '#1e2531';
      ctx.fill();
      ctx.strokeStyle = '#3b4553';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    for (const site of state.sites) {
      const px = site.x - cam.x;
      const py = site.y - cam.y;
      if (px < -180 || py < -180 || px > VIEW.width + 180 || py > VIEW.height + 180) continue;
      const color = site.rare ? RARE : (KIND[site.kind] ?? KIND.planet);
      const pulse = 1 + Math.sin(state.time * 1.8 + site.phase) * 0.025;
      // atmosphere halo
      const halo = ctx.createRadialGradient(px, py, site.radius * 0.9, px, py, site.radius * (site.rare ? 2.6 : 2.0));
      halo.addColorStop(0, `rgba(${site.rare ? '255, 228, 150' : '138, 196, 255'}, 0.28)`);
      halo.addColorStop(1, 'rgba(120, 170, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(px, py, site.radius * 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (site.ring) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-0.34);
        ctx.strokeStyle = site.surveyed ? 'rgba(160, 205, 255, 0.3)' : 'rgba(178, 220, 255, 0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, site.radius * 2.2 * pulse, site.radius * 0.7, 0, Math.PI * 0.08, Math.PI * 0.92);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, site.radius * 2.2 * pulse, site.radius * 0.7, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        ctx.restore();
      }
      // body: lit limb, shadowed limb
      const grad = ctx.createRadialGradient(
        px - site.radius * 0.4, py - site.radius * 0.45, site.radius * 0.15,
        px + site.radius * 0.25, py + site.radius * 0.3, site.radius * 1.15,
      );
      grad.addColorStop(0, color.light);
      grad.addColorStop(0.55, color.dark);
      grad.addColorStop(1, '#04060d');
      ctx.beginPath();
      ctx.arc(px, py, site.radius * pulse, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = site.surveyed ? 'rgba(150, 200, 255, 0.4)' : 'rgba(232, 243, 255, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (site.kind === 'relay') {
        ctx.strokeStyle = 'rgba(166, 255, 212, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, py - site.radius - 12);
        ctx.lineTo(px, py - site.radius - 2);
        ctx.moveTo(px - 7, py - site.radius - 12);
        ctx.lineTo(px + 7, py - site.radius - 12);
        ctx.stroke();
      }
      if (site.kind === 'comet') {
        ctx.strokeStyle = 'rgba(205, 188, 255, 0.5)';
        ctx.lineWidth = 2;
        for (let tail = 1; tail <= 3; tail += 1) {
          ctx.beginPath();
          ctx.moveTo(px + site.radius + tail * 8, py - tail * 5);
          ctx.lineTo(px + site.radius + tail * 8 + 14, py - tail * 5 - 3);
          ctx.stroke();
        }
      }
      if (state.surveyTarget === site) {
        ctx.strokeStyle = 'rgba(120, 255, 220, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, site.radius + 15 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        for (let corner = 0; corner < 4; corner += 1) {
          const a = (corner / 4) * Math.PI * 2 + Math.PI / 4;
          const x = px + Math.cos(a) * (site.radius + 23);
          const y = py + Math.sin(a) * (site.radius + 23);
          if (corner === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.font = FONT_SM;
      ctx.textAlign = 'center';
      const label = `${site.name}${site.surveyed ? ' ✓' : ''}`;
      const width = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(6, 10, 20, 0.7)';
      ctx.beginPath();
      ctx.roundRect(px - width / 2 - 6, py - site.radius - 30, width + 12, 17, 4);
      ctx.fill();
      ctx.fillStyle = site.surveyed ? 'rgba(190, 216, 246, 0.85)' : (site.rare ? '#ffe58a' : 'rgba(236, 245, 255, 0.96)');
      ctx.fillText(label, px, py - site.radius - 18);
      if (site.progress > 0 && site.progress < 1) {
        ctx.strokeStyle = 'rgba(120, 255, 220, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, site.radius + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * site.progress);
        ctx.stroke();
      }
      if (site.surveyed) {
        ctx.strokeStyle = 'rgba(120, 255, 200, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, site.radius + 6, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
      }
    }

    for (const ripple of state.ripples) {
      const px = ripple.x - cam.x;
      const py = ripple.y - cam.y;
      ctx.strokeStyle = `rgba(120, 255, 220, ${0.6 * (1 - ripple.t)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, 30 + ripple.t * 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(120, 255, 220, ${0.3 * (1 - ripple.t)})`;
      ctx.beginPath();
      ctx.arc(px, py, 18 + ripple.t * 140, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (state.waypoint) {
      const px = state.waypoint.x - cam.x;
      const py = state.waypoint.y - cam.y;
      ctx.save();
      ctx.setLineDash([6, 9]);
      ctx.strokeStyle = 'rgba(150, 210, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(state.ship.x - cam.x, state.ship.y - cam.y);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(150, 210, 255, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.moveTo(px - 13, py);
      ctx.lineTo(px - 3, py);
      ctx.moveTo(px + 3, py);
      ctx.lineTo(px + 13, py);
      ctx.moveTo(px, py - 13);
      ctx.lineTo(px, py - 3);
      ctx.moveTo(px, py + 3);
      ctx.lineTo(px, py + 13);
      ctx.stroke();
    }

    for (const puff of state.trail) {
      const px = puff.x - cam.x;
      const py = puff.y - cam.y;
      ctx.globalAlpha = Math.max(0, puff.life) * 0.55;
      ctx.fillStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.arc(px, py, puff.size * (0.4 + puff.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const ship = state.ship;
    const px = ship.x - cam.x;
    const py = ship.y - cam.y;
    ctx.save();
    ctx.translate(px, py);
    if (ship.thrusting) {
      const flame = 16 + Math.sin(state.time * 42) * 5;
      ctx.rotate(ship.angle);
      const flameGrad = ctx.createLinearGradient(-10, 0, -10 - flame, 0);
      flameGrad.addColorStop(0, 'rgba(190, 240, 255, 0.95)');
      flameGrad.addColorStop(1, 'rgba(90, 160, 255, 0)');
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-10 - flame, -5);
      ctx.lineTo(-10 - flame, 5);
      ctx.closePath();
      ctx.fillStyle = flameGrad;
      ctx.fill();
      ctx.rotate(-ship.angle);
    }
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(2, 5);
    ctx.lineTo(-6, 10);
    ctx.lineTo(-3, 3);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-3, -3);
    ctx.lineTo(-6, -10);
    ctx.lineTo(2, -5);
    ctx.closePath();
    ctx.fillStyle = state.damageFlash > 0 ? '#ffe0e0' : '#eef4ff';
    ctx.fill();
    ctx.strokeStyle = '#7ab2ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4, 0, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#7fe8ff';
    ctx.fill();
    ctx.restore();

    if (state.scanning) {
      ctx.strokeStyle = 'rgba(120, 255, 220, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 22 + Math.sin(state.time * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** No Man's Sky's waypoint compass: a hex marker per site still to reach, with a distance. */
  function drawCompass(ctx, state) {
    const left = VIEW.width / 2 - 300;
    const width = 600;
    const y = 62;
    panel(ctx, left, y, width, 26, '');
    const heading = (state.ship.vx === 0 && state.ship.vy === 0) ? state.ship.angle : Math.atan2(state.ship.vy, state.ship.vx);
    ctx.font = FONT_SM;
    for (const site of state.sites) {
      const dx = site.x - state.ship.x;
      const dy = site.y - state.ship.y;
      const distance = Math.hypot(dx, dy);
      let relative = Math.atan2(dy, dx) - heading;
      while (relative > Math.PI) relative -= Math.PI * 2;
      while (relative < -Math.PI) relative += Math.PI * 2;
      const clamped = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, relative));
      const x = left + width / 2 + (clamped / (Math.PI / 2)) * (width / 2 - 26);
      const surveyed = site.surveyed;
      ctx.beginPath();
      for (let corner = 0; corner < 6; corner += 1) {
        const a = (corner / 6) * Math.PI * 2 + Math.PI / 6;
        const hx = x + Math.cos(a) * 8;
        const hy = y + 13 + Math.sin(a) * 8;
        if (corner === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fillStyle = surveyed ? 'rgba(120, 160, 200, 0.35)' : (site.rare ? '#ffe58a' : '#8fdcff');
      ctx.fill();
      if (!surveyed && relative === clamped && Math.abs(relative) < Math.PI / 2) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(215, 233, 255, 0.85)';
        ctx.fillText(`${(distance / 120).toFixed(1)}`, x, y + 34);
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(122, 178, 255, 0.75)';
    ctx.fillText('SURVEY COMPASS  ·  HEXES ARE SITES STILL TO REACH', left + width / 2, y + 17);
  }

  function drawMinimap(ctx, state) {
    const w = 208;
    const h = 140;
    const x = VIEW.width - w - 16;
    const y = VIEW.height - h - 16;
    panel(ctx, x, y, w, h, '');
    const scale = Math.min((w - 16) / MAP.width, (h - 16) / MAP.height);
    const ox = x + 8;
    const oy = y + 8;
    for (const storm of state.storms) {
      ctx.fillStyle = 'rgba(150, 110, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(ox + storm.x * scale, oy + storm.y * scale, storm.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const site of state.sites) {
      ctx.fillStyle = site.surveyed ? 'rgba(120, 160, 200, 0.5)' : (site.rare ? '#ffe58a' : '#8fdcff');
      ctx.beginPath();
      ctx.arc(ox + site.x * scale, oy + site.y * scale, site.surveyed ? 2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const cam = camera(state);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + cam.x * scale, oy + cam.y * scale, VIEW.width * scale, VIEW.height * scale);
    ctx.fillStyle = '#eef4ff';
    ctx.beginPath();
    ctx.arc(ox + state.ship.x * scale, oy + state.ship.y * scale, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText('SYSTEM CHART', x + 12, y + 17);
  }

  function drawHud(ctx, state) {
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    panel(ctx, 16, 12, 268, 40, '');
    ctx.font = FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText('STARLINE RECON', 30, 31);
    ctx.font = FONT_SM;
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText(`SYSTEM ${state.seed}  ·  SHIFT T+${state.time.toFixed(0)}s`, 30, 45);
    panel(ctx, 300, 12, 320, 40, '');
    ctx.font = FONT_SM;
    ctx.fillStyle = '#dce9ff';
    ctx.fillText(`DATA ${state.data}`, 314, 45);
    bar(ctx, 380, 30, 76, 8, state.data / state.sites.reduce((sum, site) => sum + site.yield, 0), '#8fdcff');
    ctx.fillStyle = '#dce9ff';
    ctx.fillText('FUEL', 468, 45);
    bar(ctx, 506, 30, 52, 8, state.fuel / 100, state.fuel < 22 ? '#ffb36b' : '#7fe8c8');
    ctx.fillStyle = '#dce9ff';
    ctx.fillText('HULL', 568, 45);
    bar(ctx, 606, 30, 4, 8, state.hull / 100, state.hull < 40 ? '#ff8d8d' : '#cfd8e6');
    panel(ctx, VIEW.width - 216, 12, 200, 40, '');
    ctx.font = FONT_SM;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText(`SITES ${surveyed}/${state.sites.length}`, VIEW.width - 30, 30);
    ctx.fillStyle = state.rareFound > 0 ? '#ffe58a' : '#7ab2ff';
    ctx.fillText(state.rareFound > 0 ? `RARE WORLDS ${state.rareFound}` : 'NO RARE WORLD YET', VIEW.width - 30, 45);

    drawCompass(ctx, state);
    drawMinimap(ctx, state);

    const logHeight = 30 + state.log.length * 19;
    panel(ctx, 16, VIEW.height - logHeight - 16, 470, logHeight, 'SURVEY LOG');
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    state.log.forEach((entry, index) => {
      const fresh = index === state.log.length - 1;
      ctx.fillStyle = fresh ? '#eaf4ff' : 'rgba(198, 219, 246, 0.72)';
      ctx.fillText(`${entry.t.toFixed(0).padStart(3, ' ')}s`, 28, VIEW.height - logHeight + 22 + index * 19);
      ctx.fillStyle = fresh ? '#d6ecff' : 'rgba(190, 212, 240, 0.66)';
      ctx.fillText(entry.text.slice(0, 58), 64, VIEW.height - logHeight + 22 + index * 19);
    });

    const target = state.surveyTarget;
    if (target) {
      const color = target.rare ? RARE : (KIND[target.kind] ?? KIND.planet);
      panel(ctx, 16, 84, 268, 74, 'SCAN');
      ctx.font = FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = target.rare ? '#ffe58a' : '#eaf4ff';
      ctx.fillText(target.name, 30, 116);
      ctx.font = FONT_SM;
      ctx.fillStyle = '#7ab2ff';
      ctx.fillText(`${color.tag}  ·  WORTH ${target.yield} DATA${target.fuel ? `  ·  ${target.fuel} FUEL` : ''}`, 30, 134);
      ctx.fillStyle = state.scanning ? '#7fe8c8' : 'rgba(220, 233, 255, 0.85)';
      ctx.fillText(state.scanning ? 'SCANNING — HOLD THE KEY' : 'IN RANGE — HOLD E OR SPACE', 30, 150);
      if (state.scanning) bar(ctx, 30, 138, 240, 4, target.progress, '#7fe8c8');
    }

    const find = state.lastFind;
    if (find && state.time - find.t < 8) {
      const alpha = Math.min(1, (8 - (state.time - find.t)) / 1.5);
      ctx.globalAlpha = alpha;
      panel(ctx, VIEW.width / 2 - 250, VIEW.height - 96, 500, 76, 'SCAN REPORT');
      ctx.font = FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = find.rare ? '#ffe58a' : '#eaf4ff';
      ctx.fillText(`${find.name}  +${find.yield} DATA${find.fuel ? `  +${find.fuel} FUEL` : ''}`, VIEW.width / 2 - 236, VIEW.height - 62);
      ctx.font = FONT_SM;
      ctx.fillStyle = 'rgba(215, 233, 255, 0.92)';
      ctx.fillText(find.finding.slice(0, 66), VIEW.width / 2 - 236, VIEW.height - 44);
      ctx.fillStyle = '#7ab2ff';
      ctx.fillText(`${find.left === 0 ? 'SYSTEM FULLY SURVEYED' : `${find.left} SITE${find.left === 1 ? '' : 'S'} STILL TO REACH`}  ·  ${find.rare ? 'RARE WORLD' : 'CATALOGUED'}`, VIEW.width / 2 - 236, VIEW.height - 28);
      ctx.globalAlpha = 1;
    }
  }

  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.74)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.save();
    ctx.shadowColor = 'rgba(120, 180, 255, 0.55)';
    ctx.shadowBlur = 26;
    ctx.font = FONT_TITLE;
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText('STARLINE RECON', VIEW.width / 2, 168);
    ctx.restore();
    ctx.font = FONT_SUB;
    ctx.fillStyle = '#8fdcff';
    ctx.fillText('One survey ship, eight charted sites, and a system that is still dark between them', VIEW.width / 2, 206);
    panel(ctx, VIEW.width / 2 - 250, 236, 500, 168, 'FLIGHT CONTROLS');
    ctx.textAlign = 'left';
    ctx.font = FONT_SM;
    const rows = [
      ['W A S D / ARROWS', 'thrust the ship'],
      ['E or SPACE (hold)', 'scan the site you are alongside'],
      ['MOUSE CLICK', 'set a course and fly it'],
      ['R', 'start the survey again'],
    ];
    rows.forEach((row, index) => {
      const y = 268 + index * 30;
      ctx.fillStyle = 'rgba(122, 178, 255, 0.18)';
      ctx.beginPath();
      ctx.roundRect(VIEW.width / 2 - 226, y - 15, 168, 22, 5);
      ctx.fill();
      ctx.fillStyle = '#cfe6ff';
      ctx.fillText(row[0], VIEW.width / 2 - 216, y);
      ctx.fillStyle = 'rgba(210, 228, 250, 0.8)';
      ctx.fillText(row[1], VIEW.width / 2 - 44, y);
    });
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(215, 233, 255, 0.9)';
    ctx.fillText('Scan for DATA, watch FUEL and HULL, and log every find: sites give fuel, storms take it', VIEW.width / 2, 442);
    ctx.fillStyle = Math.sin(state.time * 3) > 0 ? '#7fe8c8' : 'rgba(127, 232, 200, 0.35)';
    ctx.fillText('PRESS ENTER TO LAUNCH', VIEW.width / 2, 486);
  }

  function drawEnd(ctx, state) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.86)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    const efficiency = state.fuel > 0 ? state.data / Math.max(1, state.time / 60) : state.data;
    const rating = state.over ? 'D' : surveyed >= 8 && state.hull > 75 ? 'A' : surveyed >= 8 ? 'B' : surveyed >= 5 ? 'C' : 'D';
    ctx.textAlign = 'center';
    ctx.font = FONT_TITLE;
    ctx.fillStyle = state.over ? '#ff9d9d' : '#7fe8c8';
    ctx.fillText(state.over ? 'SURVEY LOST' : 'SURVEY CLOSED', VIEW.width / 2, 96);
    ctx.font = FONT_SUB;
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText(`Shift log: ${state.data} data from ${surveyed} of ${state.sites.length} sites in T+${state.time.toFixed(0)}s`, VIEW.width / 2, 132);
    panel(ctx, 92, 154, 776, 300, 'SURVEY REPORT');
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    state.sites.forEach((site, index) => {
      const column = index % 2;
      const left = 112 + column * 384;
      const top = 190 + Math.floor(index / 2) * 32;
      const tone = site.rare ? RARE : (KIND[site.kind] ?? KIND.planet);
      ctx.fillStyle = site.surveyed ? '#eaf4ff' : 'rgba(170, 190, 214, 0.45)';
      ctx.fillText(`${site.surveyed ? '✓' : '·'} ${site.name}`, left, top);
      ctx.fillStyle = site.surveyed ? 'rgba(200, 222, 248, 0.75)' : 'rgba(160, 180, 205, 0.4)';
      ctx.fillText(`${site.rare ? 'RARE WORLD' : tone.tag}${site.surveyed ? `  +${site.yield}` : ''}`, left + 150, top);
    });
    ctx.strokeStyle = 'rgba(122, 178, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(112, 444.5);
    ctx.lineTo(848, 444.5);
    ctx.stroke();
    ctx.font = FONT;
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText(`DATA ${state.data}   FUEL LEFT ${Math.round(state.fuel)}%   HULL ${Math.round(state.hull)}%   PACE ${efficiency.toFixed(0)} DATA/MIN   RARE WORLDS ${state.rareFound}`, 112, 430);
    ctx.textAlign = 'center';
    ctx.font = FONT_TITLE;
    ctx.fillStyle = state.over ? '#ff9d9d' : '#ffe58a';
    ctx.fillText(`RATING ${rating}`, VIEW.width / 2, 528);
    ctx.font = FONT;
    ctx.fillStyle = '#8fdcff';
    ctx.fillText('PRESS R TO FLY THE SYSTEM AGAIN', VIEW.width / 2, 566);
  }

  function draw(ctx, state, screen) {
    const cam = camera(state);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawWorld(ctx, state, cam);
    if (screen === 'play') drawHud(ctx, state);
    else if (screen === 'title') drawTitle(ctx, state);
    else if (screen === 'end') drawEnd(ctx, state);
  }

  return { draw };
}
