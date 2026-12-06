// The painter: a third-person chase view. The camera sits behind the ship, the world turns around
// it so the nose always points up the screen, and the ship is drawn from behind in detail — hull
// plating, swept wings, wingtip cannons, twin engines with their plumes, running lights, a rotating
// dish, wear from rock strikes and the shimmer of the shield. It reads the simulation and draws a
// frame; it never changes it.
//
// The design lessons come from the five space games read as references, the art does not: Elite
// Dangerous' readable instrument panels over black space, No Man's Sky's waypoint markers and its
// promise of a rare bright world, Kerbal Space Program's awe at the scale of a system, Hardspace:
// Shipbreaker's shift clock and efficiency report, Space Engineers' consumables you must plan for.
import { VIEW, MAP, GUNS } from './config.js';
import { createRandom } from './random.js';

const FONT = '600 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_SM = '500 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_XS = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_TITLE = '700 54px system-ui, -apple-system, Segoe UI, sans-serif';
const FONT_SUB = '500 17px system-ui, -apple-system, Segoe UI, sans-serif';
const CX = VIEW.width / 2;
const CY = VIEW.height * 0.60;      // the ship sits low; the fight happens above it
const KM = 100;                     // one kilometre of space per 100 world units

const KIND = {
  planet: { light: '#8fdcff', dark: '#0e3358', tag: 'GAS WORLD' },
  moon: { light: '#dde5f3', dark: '#323b4a', tag: 'MOON' },
  relay: { light: '#a6ffd4', dark: '#0e4030', tag: 'RELAY' },
  derelict: { light: '#ffca7a', dark: '#452c0f', tag: 'DERELICT' },
  comet: { light: '#cdbcff', dark: '#2a2150', tag: 'COMET' },
};
const RARE = { light: '#ffe58a', dark: '#5b3d07', tag: 'RARE WORLD' };

/** Stars, clouds and a band of light for one seed: laid out once, reused every frame. */
function makeBackdrop(seed) {
  const random = createRandom(seed * 7919 + 13);
  const stars = Array.from({ length: 760 }, () => ({
    x: -500 + random() * 2600, y: -500 + random() * 2000,
    r: 0.5 + random() * 1.8, alpha: 0.25 + random() * 0.6, warm: random() < 0.22,
  }));
  const clouds = Array.from({ length: 12 }, () => ({
    x: -300 + random() * 2200, y: -300 + random() * 1600,
    r: 220 + random() * 340, hue: 185 + random() * 130, alpha: 0.045 + random() * 0.06,
  }));
  return { stars, clouds, band: { angle: -0.3 + random() * 0.2, width: 520 + random() * 240 } };
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(7, 12, 24, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122, 178, 255, 0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (title) {
    ctx.font = FONT_XS;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText(title, x + 11, y + 15);
  }
}

function bar(ctx, x, y, w, h, fraction, color, label, right) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(2, w * Math.max(0, Math.min(1, fraction))), h, h / 2);
  ctx.fill();
  if (label) {
    ctx.font = FONT_XS;
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillStyle = '#dce9ff';
    ctx.fillText(label, right ? x - 8 : x + w + 8, y + h - 1);
  }
}

export function createRenderer(seed) {
  const backdrop = makeBackdrop(seed);

  /** World to screen, using the chase camera: the ship's heading is always up the screen. */
  function project(state, x, y) {
    const h = state.ship.heading;
    const a = -h - Math.PI / 2;
    const dx = x - state.ship.x;
    const dy = y - state.ship.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return { x: CX + dx * c - dy * s, y: CY + dx * s + dy * c, d: Math.hypot(dx, dy) };
  }

  function chase(ctx, state) {
    ctx.translate(CX, CY);
    ctx.rotate(-state.ship.heading - Math.PI / 2);
    ctx.translate(-state.ship.x, -state.ship.y);
  }

  /** Everything in the plane of the system, drawn inside the chase transform. */
  function drawPlane(ctx, state) {
    const ship = state.ship;
    const speed = ship.speed;
    const streak = Math.min(0.06, speed / 5200);

    ctx.fillStyle = '#04060d';
    ctx.fillRect(ship.x - 2400, ship.y - 2400, 4800, 4800);

    ctx.save();
    ctx.rotate(backdrop.band.angle);
    const band = ctx.createLinearGradient(0, -130, 0, 130);
    band.addColorStop(0, 'rgba(90, 140, 220, 0)');
    band.addColorStop(0.5, 'rgba(150, 190, 255, 0.07)');
    band.addColorStop(1, 'rgba(90, 140, 220, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(-2200, -130, 4400, 260);
    ctx.restore();

    for (const cloud of backdrop.clouds) {
      if (Math.abs(cloud.x - ship.x) > 1500 || Math.abs(cloud.y - ship.y) > 1200) continue;
      const grad = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
      grad.addColorStop(0, `hsla(${cloud.hue}, 72%, 58%, ${cloud.alpha})`);
      grad.addColorStop(1, 'hsla(220, 72%, 42%, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cloud.x - cloud.r, cloud.y - cloud.r, cloud.r * 2, cloud.r * 2);
    }
    for (const star of backdrop.stars) {
      if (Math.abs(star.x - ship.x) > 1100 || Math.abs(star.y - ship.y) > 1000) continue;
      if (streak > 0.004) {
        ctx.strokeStyle = star.warm ? `rgba(255, 217, 176, ${star.alpha})` : `rgba(230, 240, 255, ${star.alpha})`;
        ctx.lineWidth = star.r;
        ctx.beginPath();
        ctx.moveTo(star.x, star.y);
        ctx.lineTo(star.x - ship.vx * streak, star.y - ship.vy * streak);
        ctx.stroke();
      } else {
        ctx.globalAlpha = star.alpha;
        ctx.fillStyle = star.warm ? '#ffd9b0' : '#e6f0ff';
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    for (const storm of state.storms) {
      if (Math.abs(storm.x - ship.x) > storm.r + 900 || Math.abs(storm.y - ship.y) > storm.r + 900) continue;
      const grad = ctx.createRadialGradient(storm.x, storm.y, storm.r * 0.15, storm.x, storm.y, storm.r);
      grad.addColorStop(0, 'rgba(150, 110, 255, 0.05)');
      grad.addColorStop(0.7, 'rgba(126, 92, 230, 0.12)');
      grad.addColorStop(1, 'rgba(110, 80, 210, 0.02)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(storm.x, storm.y, storm.r, 0, Math.PI * 2);
      ctx.fill();
      for (let ring = 0; ring < 4; ring += 1) {
        ctx.strokeStyle = `rgba(178, 150, 255, ${0.28 - ring * 0.06})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(storm.x, storm.y, storm.r * (0.3 + ring * 0.2), storm.phase + ring, storm.phase + ring + 2.1);
        ctx.stroke();
      }
    }

    for (const rock of state.rocks) {
      if (Math.abs(rock.x - ship.x) > 800 || Math.abs(rock.y - ship.y) > 800) continue;
      ctx.save();
      ctx.translate(rock.x, rock.y);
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
      if (Math.abs(site.x - ship.x) > 1400 || Math.abs(site.y - ship.y) > 1200) continue;
      const color = site.rare ? RARE : (KIND[site.kind] ?? KIND.planet);
      const pulse = 1 + Math.sin(state.time * 1.8 + site.phase) * 0.025;
      const halo = ctx.createRadialGradient(site.x, site.y, site.radius * 0.9, site.x, site.y, site.radius * 2.4);
      halo.addColorStop(0, `rgba(${site.rare ? '255, 228, 150' : '138, 196, 255'}, 0.26)`);
      halo.addColorStop(1, 'rgba(120, 170, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * 2.4, 0, Math.PI * 2);
      ctx.fill();
      if (site.ring) {
        ctx.save();
        ctx.translate(site.x, site.y);
        ctx.rotate(-0.34);
        ctx.strokeStyle = site.surveyed ? 'rgba(160, 205, 255, 0.3)' : 'rgba(178, 220, 255, 0.55)';
        ctx.lineWidth = 3;
        for (const half of [[0.08, 0.92], [1.08, 1.92]]) {
          ctx.beginPath();
          ctx.ellipse(0, 0, site.radius * 2.2 * pulse, site.radius * 0.7, 0, Math.PI * half[0], Math.PI * half[1]);
          ctx.stroke();
        }
        ctx.restore();
      }
      const grad = ctx.createRadialGradient(
        site.x - site.radius * 0.4, site.y - site.radius * 0.45, site.radius * 0.15,
        site.x + site.radius * 0.25, site.y + site.radius * 0.3, site.radius * 1.15,
      );
      grad.addColorStop(0, color.light);
      grad.addColorStop(0.55, color.dark);
      grad.addColorStop(1, '#04060d');
      ctx.beginPath();
      ctx.arc(site.x, site.y, site.radius * pulse, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = site.surveyed ? 'rgba(150, 200, 255, 0.4)' : 'rgba(232, 243, 255, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (site.progress > 0 && site.progress < 1) {
        ctx.strokeStyle = 'rgba(120, 255, 220, 0.95)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(site.x, site.y, site.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * site.progress);
        ctx.stroke();
      }
      if (site.surveyed) {
        ctx.strokeStyle = 'rgba(120, 255, 200, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(site.x, site.y, site.radius + 7, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
      }
    }

    for (const ripple of state.ripples) {
      ctx.strokeStyle = `rgba(120, 255, 220, ${0.6 * (1 - ripple.t)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, 30 + ripple.t * 220, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(120, 255, 220, ${0.3 * (1 - ripple.t)})`;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, 18 + ripple.t * 150, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const blast of state.blasts) {
      ctx.fillStyle = `rgba(255, 200, 120, ${0.7 * (1 - blast.t)})`;
      ctx.beginPath();
      ctx.arc(blast.x, blast.y, 10 + blast.t * 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 240, 200, ${0.6 * (1 - blast.t)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(blast.x, blast.y, 14 + blast.t * 60, 0, Math.PI * 2);
      ctx.stroke();
    }

    const target = state.surveyTarget;
    if (target && state.scanning) {
      const sx = ship.x + Math.cos(ship.heading) * 30;
      const sy = ship.y + Math.sin(ship.heading) * 30;
      const dx = target.x - sx;
      const dy = target.y - sy;
      const distance = Math.hypot(dx, dy) || 1;
      const nx = -dy / distance;
      const ny = dx / distance;
      const spread = 8 + distance * 0.06;
      const beam = ctx.createLinearGradient(sx, sy, target.x, target.y);
      beam.addColorStop(0, 'rgba(128, 255, 226, 0.3)');
      beam.addColorStop(0.7, 'rgba(128, 255, 226, 0.12)');
      beam.addColorStop(1, 'rgba(128, 255, 226, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(target.x + nx * spread, target.y + ny * spread);
      ctx.lineTo(target.x - nx * spread, target.y - ny * spread);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 255, 236, 0.5)';
      ctx.lineWidth = 1.1;
      for (let step = 0; step < 5; step += 1) {
        const f = (state.time * 1.4 + step * 0.2) % 1;
        const cx = sx + dx * f;
        const cy = sy + dy * f;
        const half = 5 + spread * f;
        ctx.globalAlpha = 1 - f * 0.6;
        ctx.beginPath();
        ctx.moveTo(cx + nx * half, cy + ny * half);
        ctx.lineTo(cx - nx * half, cy - ny * half);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    for (const puff of state.trail) {
      ctx.globalAlpha = Math.max(0, puff.life) * 0.5;
      ctx.fillStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size * (0.4 + puff.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const bolt of state.bolts) {
      const angle = Math.atan2(bolt.vy, bolt.vx);
      ctx.save();
      ctx.translate(bolt.x, bolt.y);
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(-24, 0, 8, 0);
      grad.addColorStop(0, bolt.friendly ? 'rgba(120, 240, 255, 0)' : 'rgba(255, 150, 120, 0)');
      grad.addColorStop(1, bolt.friendly ? 'rgba(190, 250, 255, 0.95)' : 'rgba(255, 210, 150, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-24, -1.6, 32, 3.2, 1.6);
      ctx.fill();
      ctx.fillStyle = bolt.friendly ? '#eaffff' : '#fff0d0';
      ctx.beginPath();
      ctx.arc(4, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const drone of state.drones) {
      if (!drone.alive) continue;
      if (Math.abs(drone.x - ship.x) > 1200 || Math.abs(drone.y - ship.y) > 1200) continue;
      ctx.save();
      ctx.translate(drone.x, drone.y);
      ctx.rotate(drone.heading);
      const glow = ctx.createRadialGradient(-6, 0, 1, -6, 0, 20);
      glow.addColorStop(0, 'rgba(255, 140, 120, 0.5)');
      glow.addColorStop(1, 'rgba(255, 120, 90, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-6, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(2, 5);
      ctx.lineTo(-9, 10);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-9, -10);
      ctx.lineTo(2, -5);
      ctx.closePath();
      ctx.fillStyle = '#3a2a2c';
      ctx.fill();
      ctx.strokeStyle = '#ff9d8a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4, 0, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = Math.sin(state.time * 8 + drone.phase) > 0 ? '#ffd0a0' : '#ff7a5a';
      ctx.fill();
      ctx.restore();
    }
  }

  /** A small read-out chip, used for site and storm labels drawn in screen space. */
  function chip(ctx, x, y, title, detail, accent, strong) {
    ctx.font = FONT_SM;
    const w = Math.max(ctx.measureText(title).width, ctx.measureText(detail).width) + 20;
    const h = 30;
    ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h, w, h, 5);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.fillText(title, x - w / 2 + 10, y - h + 13);
    ctx.fillStyle = strong ? '#eaf4ff' : 'rgba(200, 220, 246, 0.75)';
    ctx.fillText(detail, x - w / 2 + 10, y - h + 25);
  }

  /** Labels, brackets and off-screen chevrons: screen space, so text stays upright. */
  function drawLabels(ctx, state) {
    for (const site of state.sites) {
      const p = project(state, site.x, site.y);
      const color = site.rare ? RARE : (KIND[site.kind] ?? KIND.planet);
      if (p.x > -120 && p.x < VIEW.width + 120 && p.y > -120 && p.y < VIEW.height + 120) {
        const chipX = Math.max(120, Math.min(VIEW.width - 120, p.x));
        const chipY = Math.max(150, Math.min(VIEW.height - 210, p.y - site.radius - 12));
        chip(ctx, chipX, chipY, `${site.name}${site.surveyed ? '  ✓' : ''}`,
          site.surveyed ? 'SURVEYED' : `${color.tag}  ·  ${(p.d / KM).toFixed(1)} km`,
          site.rare ? '#ffe58a' : (site.surveyed ? 'rgba(150, 200, 255, 0.6)' : '#8fdcff'), !site.surveyed);
        if (state.surveyTarget === site) {
          ctx.strokeStyle = 'rgba(120, 255, 220, 0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, site.radius + 16 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (!site.surveyed) {
        const angle = Math.atan2(p.y - CY, p.x - CX);
        const edgeX = Math.max(52, Math.min(VIEW.width - 52, CX + Math.cos(angle) * 460));
        const edgeY = Math.max(120, Math.min(VIEW.height - 100, CY + Math.sin(angle) * 300));
        ctx.save();
        ctx.translate(edgeX, edgeY);
        ctx.rotate(angle);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = site.rare ? '#ffe58a' : '#8fdcff';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-6, 6);
        ctx.lineTo(-6, -6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.font = FONT_XS;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(190, 216, 246, 0.8)';
        ctx.fillText(`${site.name} ${(p.d / KM).toFixed(1)} km`, edgeX, edgeY + 18);
      }
    }
    for (const storm of state.storms) {
      const p = project(state, storm.x, storm.y);
      if (p.x < 40 || p.x > VIEW.width - 40 || p.y < 60 || p.y > VIEW.height - 40) continue;
      chip(ctx, p.x, p.y - 26, 'ION STORM', `RADIUS ${(storm.r / KM).toFixed(1)} km  ·  FUEL BLEED`, 'rgba(180, 150, 255, 0.75)', false);
    }

    // the lock brackets on whatever the guns can reach in front
    let lock = null;
    let lockDistance = Infinity;
    const heading = state.ship.heading;
    for (const drone of state.drones) {
      if (!drone.alive) continue;
      const p = project(state, drone.x, drone.y);
      let off = Math.atan2(drone.y - state.ship.y, drone.x - state.ship.x) - heading;
      while (off > Math.PI) off -= Math.PI * 2;
      while (off < -Math.PI) off += Math.PI * 2;
      if (Math.abs(off) < 0.95 && p.d < lockDistance && p.x > 30 && p.x < VIEW.width - 30 && p.y > 40 && p.y < VIEW.height - 60) {
        lock = { p, drone, off };
        lockDistance = p.d;
      }
    }
    if (lock) {
      const size = 26;
      ctx.strokeStyle = 'rgba(255, 150, 130, 0.95)';
      ctx.lineWidth = 1.6;
      for (const corner of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(lock.p.x + corner[0] * size, lock.p.y + corner[1] * size - corner[1] * 12);
        ctx.lineTo(lock.p.x + corner[0] * size, lock.p.y + corner[1] * size);
        ctx.lineTo(lock.p.x + corner[0] * size - corner[0] * 12, lock.p.y + corner[1] * size);
        ctx.stroke();
      }
      ctx.font = FONT_XS;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 190, 170, 0.95)';
      ctx.fillText(`SCAV DRONE  ${(lock.p.d / KM).toFixed(1)} km`, lock.p.x, lock.p.y - size - 20);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(lock.p.x - 22, lock.p.y + size + 6, 44, 4);
      ctx.fillStyle = '#ff9d8a';
      ctx.fillRect(lock.p.x - 22, lock.p.y + size + 6, 44 * (lock.drone.hp / 40), 4);
    }
  }

  /** The ship, seen from behind: the view a third-person starfighter gives you. */
  function drawShip(ctx, state) {
    const ship = state.ship;
    const hurt = state.hull < 75;
    const badlyHurt = state.hull < 40;
    const flash = state.fireCd > GUNS.interval * 0.5 && !state.overheat && state.fuel > 0;
    const side = state.shotsFired % 2 === 0 ? 1 : -1;
    ctx.save();
    ctx.translate(CX, CY + 36 + Math.sin(state.time * 1.2) * 2);
    ctx.rotate(ship.roll * 0.5);

    if (state.shield < 60 || state.time - state.lastHit < 0.6) {
      const strength = Math.min(0.75, 0.2 + (1 - state.shield / 100) * 0.4 + (state.time - state.lastHit < 0.6 ? 0.2 : 0));
      ctx.strokeStyle = `rgba(140, 225, 255, ${strength})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 6, 92, 56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (ship.thrusting) {
      for (const off of [-30, 30]) {
        const glow = ctx.createRadialGradient(off, 30, 2, off, 30, 62);
        glow.addColorStop(0, 'rgba(150, 215, 255, 0.55)');
        glow.addColorStop(1, 'rgba(90, 150, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(off, 30, 62, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // wings, out to the wingtip cannons
    for (const side_ of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side_ * 16, -18);
      ctx.lineTo(side_ * 74, 16);
      ctx.lineTo(side_ * 82, 34);
      ctx.lineTo(side_ * 30, 26);
      ctx.closePath();
      const wing = ctx.createLinearGradient(0, -18, 0, 34);
      wing.addColorStop(0, '#5b6b86');
      wing.addColorStop(0.5, '#33405a');
      wing.addColorStop(1, '#1d2534');
      ctx.fillStyle = wing;
      ctx.fill();
      ctx.strokeStyle = '#9fd2ff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200, 226, 255, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(side_ * 22, -12);
      ctx.lineTo(side_ * 76, 22);
      ctx.stroke();
      ctx.strokeStyle = '#cfe0ff';
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(207, 224, 255, 0.8)';
      ctx.beginPath();
      ctx.roundRect(side_ * 68 - 4, -34, 8, 52, 3);
      ctx.fillStyle = '#20283a';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side_ * 70, -36, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = side_ === side ? '#fff4c8' : '#3b4763';
      ctx.fill();
      if (side_ === side && flash) {
        const muzzle = ctx.createRadialGradient(side_ * 70, -36, 1, side_ * 70, -36, 22);
        muzzle.addColorStop(0, 'rgba(230, 255, 255, 0.95)');
        muzzle.addColorStop(1, 'rgba(150, 220, 255, 0)');
        ctx.fillStyle = muzzle;
        ctx.beginPath();
        ctx.arc(side_ * 70, -36, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      // engine nacelle at the wing root
      ctx.beginPath();
      ctx.roundRect(side_ * 30 - 11, 16, 22, 26, 5);
      ctx.fillStyle = '#2b3646';
      ctx.fill();
      ctx.strokeStyle = '#9fd2ff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side_ * 30, 44, 10, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = ship.thrusting ? '#bfeaff' : '#2b4a6b';
      ctx.fill();
      if (ship.thrusting) {
        const plume = ctx.createLinearGradient(side_ * 30, 44, side_ * 30, 96);
        plume.addColorStop(0, 'rgba(200, 240, 255, 0.85)');
        plume.addColorStop(1, 'rgba(120, 190, 255, 0)');
        ctx.fillStyle = plume;
        ctx.beginPath();
        ctx.ellipse(side_ * 30, 66, 8, 24 + Math.sin(state.time * 34) * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(side_ * 76, 30, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = side_ > 0 ? '#6bff9e' : '#ff7d7d';
      ctx.globalAlpha = Math.sin(state.time * 5 + (side_ > 0 ? 0 : Math.PI)) > 0 ? 1 : 0.4;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // the fuselage, from the nose above to the tail below
    const bodyPath = () => {
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(17, -30);
      ctx.lineTo(23, 2);
      ctx.lineTo(15, 32);
      ctx.lineTo(-15, 32);
      ctx.lineTo(-23, 2);
      ctx.lineTo(-17, -30);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(2.5, 3);
    bodyPath();
    ctx.fillStyle = 'rgba(3, 6, 14, 0.5)';
    ctx.fill();
    ctx.restore();
    bodyPath();
    const body = ctx.createLinearGradient(-24, 0, 24, 0);
    body.addColorStop(0, '#28313f');
    body.addColorStop(0.45, '#59677f');
    body.addColorStop(0.62, '#3c485d');
    body.addColorStop(1, '#1d2432');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = '#cfe3ff';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190, 216, 255, 0.35)';
    ctx.lineWidth = 0.8;
    for (const y of [-34, -20, -2, 14, 26]) {
      ctx.beginPath();
      ctx.moveTo(-19, y);
      ctx.lineTo(19, y);
      ctx.stroke();
    }

    // the dorsal fin, the canopy and a hint of the seat
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.lineTo(9, -44);
    ctx.lineTo(-9, -44);
    ctx.closePath();
    ctx.fillStyle = '#2b3646';
    ctx.fill();
    ctx.strokeStyle = '#9fd2ff';
    ctx.lineWidth = 1;
    ctx.stroke();
    const canopy = ctx.createLinearGradient(-14, -32, 14, -8);
    canopy.addColorStop(0, '#bff0ff');
    canopy.addColorStop(0.55, '#3f8fbe');
    canopy.addColorStop(1, '#1a3a5c');
    ctx.beginPath();
    ctx.ellipse(0, -22, 15, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = canopy;
    ctx.fill();
    ctx.strokeStyle = '#e6f6ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -14, 9, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 32, 48, 0.85)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -30);
    ctx.lineTo(6, -26);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // hull marking and fittings
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(215, 236, 255, 0.85)';
    ctx.fillText('SR-07', 0, 12);
    ctx.fillStyle = 'rgba(122, 178, 255, 0.5)';
    ctx.fillRect(-20, -4, 8, 3);
    ctx.fillRect(12, -4, 8, 3);
    for (const off of [-12, 12]) {
      ctx.beginPath();
      ctx.roundRect(off - 5, 30, 10, 8, 2);
      ctx.fillStyle = '#16202f';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 44, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = Math.sin(state.time * 6) > 0 ? '#fff3c4' : 'rgba(255, 243, 196, 0.3)';
    ctx.fill();

    if (hurt) {
      ctx.globalAlpha = badlyHurt ? 0.55 : 0.3;
      ctx.fillStyle = '#120a08';
      for (const patch of [[14, -6, 9, 6], [-16, 8, 7, 5], [4, 24, 6, 4]]) {
        ctx.beginPath();
        ctx.ellipse(patch[0], patch[1], patch[2], patch[3], 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (state.damageFlash > 0) {
      ctx.globalAlpha = state.damageFlash * 0.75;
      bodyPath();
      ctx.fillStyle = 'rgba(255, 130, 120, 0.45)';
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffe0a0';
      ctx.lineWidth = 1;
      for (let spark = 0; spark < 6; spark += 1) {
        const a = state.time * 9 + spark * 1.1;
        const r = 26 + ((state.time * 40 + spark * 7) % 14);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** The gun sight, up the screen from the ship, where the bolts converge. */
  function drawReticle(ctx, state, ui) {
    const over = state.overheat;
    const aimX = CX + (ui?.input?.aim ?? 0) * 200;
    const y = CY - 96;
    ctx.save();
    ctx.translate(aimX, y);
    ctx.strokeStyle = over ? 'rgba(255, 140, 120, 0.95)' : 'rgba(150, 235, 255, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 21, Math.sin(a) * 21);
      ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-4, 0);
    ctx.moveTo(4, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();
    ctx.fillStyle = over ? 'rgba(255, 160, 140, 0.95)' : 'rgba(200, 245, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    if (over) {
      ctx.font = FONT_XS;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 160, 140, 0.95)';
      ctx.fillText('CANNONS OVERHEATED', 0, 48);
    }
    ctx.restore();
  }

  /** A plan view of the system around the ship: sites, drones, storms, and the range ring. */
  function drawRadar(ctx, state) {
    const radius = 88;
    const cx = VIEW.width - 116;
    const cy = VIEW.height - 116;
    const range = 900;
    const k = radius / range;
    const heading = state.ship.heading;
    const plot = (x, y) => {
      const dx = x - state.ship.x;
      const dy = y - state.ship.y;
      const a = -heading - Math.PI / 2;
      return { x: cx + (dx * Math.cos(a) - dy * Math.sin(a)) * k, y: cy + (dx * Math.sin(a) + dy * Math.cos(a)) * k };
    };
    ctx.fillStyle = 'rgba(7, 12, 24, 0.82)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(122, 178, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const f of [1 / 3, 2 / 3, 1]) {
      ctx.strokeStyle = 'rgba(122, 178, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, radius * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let tick = 0; tick < 12; tick += 1) {
      const a = (tick / 12) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(122, 178, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.92, cy + Math.sin(a) * radius * 0.92);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    for (const storm of state.storms) {
      const p = plot(storm.x, storm.y);
      if (Math.hypot(p.x - cx, p.y - cy) > radius + 20) continue;
      ctx.strokeStyle = 'rgba(178, 150, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, storm.r * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const site of state.sites) {
      const p = plot(site.x, site.y);
      const near = Math.hypot(p.x - cx, p.y - cy);
      if (near > radius + 8) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, site.rare ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = site.surveyed ? 'rgba(150, 200, 255, 0.5)' : (site.rare ? '#ffe58a' : '#8fdcff');
      ctx.fill();
      if (!site.surveyed) {
        ctx.strokeStyle = 'rgba(143, 220, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const drone of state.drones) {
      if (!drone.alive) continue;
      const p = plot(drone.x, drone.y);
      if (Math.hypot(p.x - cx, p.y - cy) > radius + 8) continue;
      ctx.fillStyle = '#ff8f7a';
      ctx.beginPath();
      ctx.moveTo(p.x + 4, p.y);
      ctx.lineTo(p.x - 3, p.y + 3.4);
      ctx.lineTo(p.x - 3, p.y - 3.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(200, 240, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - radius * 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 242, 255, 0.95)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.font = FONT_XS;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7ab2ff';
    ctx.fillText('PLAN VIEW', cx, cy + radius + 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 216, 246, 0.7)';
    ctx.fillText('RANGE 9 km', cx + radius, cy - radius - 8);
  }

  /** Instruments: the bars, the target panel, the patrol totals, the log and the scan panel. */
  function drawHud(ctx, state, ui) {
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    panel(ctx, 14, 12, 292, 96, 'SR-07 · SURVEY INTERCEPTOR');
    bar(ctx, 96, 30, 148, 8, state.shield / 100, state.shield > 30 ? '#5fd8ff' : '#ff8f7a', `${Math.round(state.shield)}`);
    bar(ctx, 96, 46, 148, 8, state.hull / 100, state.hull > 40 ? '#9fb6d8' : '#ff7a6a', `${Math.round(state.hull)}`);
    bar(ctx, 96, 62, 148, 8, state.fuel / 150, state.fuel > 30 ? '#7dffb2' : '#ffcf6a', `${Math.round(state.fuel)}`);
    bar(ctx, 96, 78, 148, 8, state.heat / 100, state.overheat ? '#ff7a5a' : '#ffc061', `${Math.round(state.heat)}`);
    ctx.font = FONT_XS;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(190, 216, 246, 0.8)';
    for (const [index, label] of ['SHIELD', 'HULL', 'FUEL', 'HEAT'].entries()) ctx.fillText(label, 26, 39 + index * 16);

    panel(ctx, CX - 156, 12, 312, 56, 'TARGET');
    let lock = null;
    let best = Infinity;
    for (const drone of state.drones) {
      if (!drone.alive) continue;
      const p = project(state, drone.x, drone.y);
      let off = Math.atan2(drone.y - state.ship.y, drone.x - state.ship.x) - state.ship.heading;
      while (off > Math.PI) off -= Math.PI * 2;
      while (off < -Math.PI) off += Math.PI * 2;
      if (Math.abs(off) < 0.95 && p.d < best) { best = p.d; lock = { p, drone }; }
    }
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    if (lock) {
      ctx.fillStyle = '#ffd9c8';
      ctx.fillText('SCAV DRONE', CX - 144, 44);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(CX - 144, 50, 180, 6);
      ctx.fillStyle = '#ff8f7a';
      ctx.fillRect(CX - 144, 50, 180 * (lock.drone.hp / 40), 6);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(190, 216, 246, 0.85)';
      ctx.fillText(`${(lock.p.d / KM).toFixed(1)} km`, CX + 144, 44);
    } else {
      ctx.fillStyle = 'rgba(190, 216, 246, 0.8)';
      ctx.fillText('NO CONTACT IN SIGHT', CX - 144, 44);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(190, 216, 246, 0.6)';
      ctx.fillText(`SITES ${surveyed}/${state.sites.length}`, CX + 144, 44);
    }

    panel(ctx, VIEW.width - 224, 12, 210, 122, 'PATROL');
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    const rows = [
      ['SITES SURVEYED', `${surveyed}/${state.sites.length}`],
      ['DATA LOGGED', `${state.data}`],
      ['SCRAP', `${state.scrap}`],
      ['DRONES DOWN', `${state.kills}`],
      ['RARE WORLDS', `${state.rareFound}`],
      ['FLIGHT TIME', `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`],
    ];
    rows.forEach((row, index) => {
      ctx.fillStyle = 'rgba(190, 216, 246, 0.75)';
      ctx.fillText(row[0], VIEW.width - 210, 34 + index * 17);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(row[1], VIEW.width - 26, 34 + index * 17);
      ctx.textAlign = 'left';
    });

    panel(ctx, 14, VIEW.height - 196, 440, 182, 'SURVEY LOG');
    ctx.font = FONT_SM;
    state.log.forEach((line, index) => {
      const age = state.time - line.t;
      ctx.globalAlpha = age < 12 ? 1 : 0.55;
      ctx.fillStyle = age < 2.5 ? '#9ff0d8' : 'rgba(205, 226, 250, 0.9)';
      ctx.fillText(line.text.slice(0, 56), 26, VIEW.height - 172 + index * 22);
      ctx.globalAlpha = 1;
    });
    ctx.font = FONT_XS;
    ctx.fillStyle = 'rgba(122, 178, 255, 0.7)';
    ctx.fillText('W throttle  S brake  A/D steer  MOUSE aim  CLICK fire  E scan  R restart', 26, VIEW.height - 22);

    panel(ctx, CX - 232, VIEW.height - 88, 464, 72, state.scanning ? 'SURVEY RUNNING' : 'SURVEY');
    const target = state.surveyTarget;
    const last = state.lastFind;
    ctx.font = FONT;
    if (target && state.scanning) {
      ctx.fillStyle = '#9ff0d8';
      ctx.fillText(`${target.name}`, CX - 218, VIEW.height - 56);
      ctx.font = FONT_SM;
      ctx.fillStyle = 'rgba(205, 226, 250, 0.85)';
      ctx.fillText('hold E to hold the beam on the site', CX - 218, VIEW.height - 36);
      bar(ctx, CX - 218, VIEW.height - 30, 300, 8, Math.max(0, Math.min(1, target.progress)), '#7dffc8', '', false);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(`${Math.round(target.progress * 100)}%`, CX + 216, VIEW.height - 56);
      ctx.textAlign = 'left';
    } else if (target) {
      const color = target.rare ? RARE : (KIND[target.kind] ?? KIND.planet);
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(target.name, CX - 218, VIEW.height - 56);
      ctx.font = FONT_SM;
      ctx.fillStyle = color.light;
      ctx.fillText(`${color.tag} · in range · hold E to scan`, CX - 218, VIEW.height - 36);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(205, 226, 250, 0.8)';
      ctx.fillText(`+${target.yield} data`, CX + 216, VIEW.height - 56);
      ctx.textAlign = 'left';
    } else if (last && state.time - last.t < 10) {
      ctx.fillStyle = '#9ff0d8';
      ctx.fillText(`${last.name} · ${last.rare ? 'RARE WORLD' : KIND[last.kind].tag}`, CX - 218, VIEW.height - 56);
      ctx.font = FONT_SM;
      ctx.fillStyle = 'rgba(205, 226, 250, 0.9)';
      ctx.fillText(last.finding.slice(0, 62), CX - 218, VIEW.height - 36);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(`+${last.yield} data${last.fuel ? ` +${last.fuel} fuel` : ''}`, CX + 216, VIEW.height - 56);
      ctx.fillText(`${last.left} sites to go`, CX + 216, VIEW.height - 36);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = 'rgba(205, 226, 250, 0.85)';
      const near = state.sites.reduce((best, site) => {
        if (site.surveyed) return best;
        const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
        return d < best.d ? { d, site } : best;
      }, { d: Infinity, site: null });
      ctx.fillText(near.site ? `closest uncharted site ${(near.d / KM).toFixed(1)} km — fly in and hold E` : 'all sites charted — press R to fly it again',
        CX - 218, VIEW.height - 52);
    }
    drawRadar(ctx, state);
  }

  /** The launch screen: what this is, and which hand does what. */
  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf4ff';
    ctx.font = FONT_TITLE;
    ctx.fillText('STARLINE RECON', CX, 152);
    ctx.font = FONT_SUB;
    ctx.fillStyle = '#8fdcff';
    ctx.fillText('eight sites to chart, a drone picket in the way, one rare world', CX, 186);
    panel(ctx, CX - 252, 226, 504, 172, 'FLIGHT CONTROLS');
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    const controls = [
      ['W / S', 'throttle ahead, brake astern'],
      ['A / D', 'yaw the nose left and right'],
      ['MOUSE', 'slide the sight, CLICK or SPACE fires'],
      ['E', 'hold to scan a site in range'],
      ['R', 'restart the patrol'],
    ];
    controls.forEach((row, index) => {
      ctx.fillStyle = '#9fd2ff';
      ctx.fillText(row[0], CX - 232, 254 + index * 27);
      ctx.fillStyle = 'rgba(215, 233, 252, 0.9)';
      ctx.fillText(row[1], CX - 128, 254 + index * 27);
    });
    ctx.textAlign = 'center';
    ctx.font = FONT;
    ctx.fillStyle = Math.sin(state.time * 3) > 0 ? '#9ff0d8' : 'rgba(159, 240, 216, 0.5)';
    ctx.fillText('PRESS ENTER TO LAUNCH', CX, 448);
    ctx.font = FONT_SM;
    ctx.fillStyle = 'rgba(190, 216, 246, 0.7)';
    ctx.fillText('watch fuel, shield and cannon heat: the drones shoot back', CX, 476);
  }

  /** How the patrol reads back: a letter for the shift, then what was charted. */
  function ratingOf(state) {
    const score = state.data + state.scrap * 1.5 + state.kills * 6 - (100 - state.hull) * 1.2;
    if (state.over) return { letter: 'D', score };
    if (score >= 170) return { letter: 'S', score };
    if (score >= 120) return { letter: 'A', score };
    if (score >= 80) return { letter: 'B', score };
    if (score >= 45) return { letter: 'C', score };
    return { letter: 'D', score };
  }

  function drawEnd(ctx, state) {
    ctx.fillStyle = state.over ? 'rgba(34, 6, 10, 0.74)' : 'rgba(4, 7, 15, 0.74)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.font = FONT_TITLE;
    ctx.fillStyle = state.over ? '#ff9d8a' : '#eaf4ff';
    ctx.fillText(state.over ? 'PATROL LOST' : 'SHIFT REPORT', CX, 84);
    ctx.font = FONT_SUB;
    ctx.fillStyle = '#8fdcff';
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    ctx.fillText(`${surveyed} of ${state.sites.length} sites charted · ${state.data} data · ${state.scrap} scrap · ${state.kills} drones down`,
      CX, 112);
    panel(ctx, 60, 140, 530, 268, 'SITES');
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    state.sites.forEach((site, index) => {
      const column = index < Math.ceil(state.sites.length / 2) ? 0 : 1;
      const row = index % Math.ceil(state.sites.length / 2);
      const x = 76 + column * 262;
      const y = 172 + row * 34;
      ctx.fillStyle = site.surveyed ? '#9ff0d8' : 'rgba(190, 216, 246, 0.5)';
      ctx.fillText(site.surveyed ? '✓' : '·', x, y);
      ctx.fillStyle = site.rare ? '#ffe58a' : (site.surveyed ? '#eaf4ff' : 'rgba(190, 216, 246, 0.6)');
      ctx.fillText(`${site.name}`, x + 16, y);
      ctx.fillStyle = 'rgba(190, 216, 246, 0.75)';
      ctx.fillText(`${site.rare ? 'RARE' : KIND[site.kind].tag} · +${site.yield}${site.fuel ? ` +${site.fuel} fuel` : ''}`, x + 16, y + 13);
      if (site.surveyed) {
        ctx.fillStyle = 'rgba(159, 240, 216, 0.6)';
        ctx.fillText(site.finding.slice(0, 40), x + 16, y + 25);
      }
    });
    const rating = ratingOf(state);
    panel(ctx, VIEW.width - 288, 140, 228, 268, 'SHIFT RATING');
    ctx.textAlign = 'center';
    ctx.font = '700 84px ui-monospace, Menlo, monospace';
    ctx.fillStyle = rating.letter === 'S' ? '#ffe58a' : (rating.letter === 'D' ? '#ff9d8a' : '#9ff0d8');
    ctx.fillText(rating.letter, VIEW.width - 174, 246);
    ctx.font = FONT_SM;
    ctx.textAlign = 'left';
    const totals = [
      ['DATA LOGGED', `${state.data}`],
      ['SCRAP', `${state.scrap}`],
      ['DRONES DOWN', `${state.kills}`],
      ['RARE WORLDS', `${state.rareFound}`],
      ['HULL HELD', `${Math.round(state.hull)}%`],
      ['FLIGHT TIME', `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`],
    ];
    totals.forEach((row, index) => {
      ctx.fillStyle = 'rgba(190, 216, 246, 0.75)';
      ctx.fillText(row[0], VIEW.width - 274, 288 + index * 21);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eaf4ff';
      ctx.fillText(row[1], VIEW.width - 72, 288 + index * 21);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.font = FONT;
    ctx.fillStyle = Math.sin(state.time * 3) > 0 ? '#9ff0d8' : 'rgba(159, 240, 216, 0.5)';
    ctx.fillText('PRESS R TO FLY THIS SYSTEM AGAIN', CX, VIEW.height - 34);
  }

  function draw(ctx, state, screen, ui) {
    ctx.save();
    chase(ctx, state);
    drawPlane(ctx, state);
    ctx.restore();
    drawLabels(ctx, state);
    drawShip(ctx, state);
    if (screen === 'title') {
      drawTitle(ctx, state);
    } else {
      drawReticle(ctx, state, ui);
      drawHud(ctx, state, ui);
      if (screen === 'end') drawEnd(ctx, state);
    }
    return ctx;
  }

  return { draw };
}
