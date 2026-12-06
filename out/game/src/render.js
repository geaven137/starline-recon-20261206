// The painter: a parallax starfield, the sites, the ship and the ship's instruments, all on one
// 2D canvas. It reads the world's state and draws a frame; it never changes the simulation.
import { VIEW, MAP } from './config.js';
import { createRandom } from './random.js';

const HUD_FONT = '600 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SMALL_FONT = '500 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const TITLE_FONT = '700 62px system-ui, -apple-system, Segoe UI, sans-serif';
const SUB_FONT = '500 19px system-ui, -apple-system, Segoe UI, sans-serif';

const KIND_COLOR = {
  planet: { light: '#7fd4ff', dark: '#123a63' },
  moon: { light: '#cfd8e6', dark: '#3a4354' },
  relay: { light: '#9dffc9', dark: '#12452f' },
  derelict: { light: '#ffc46b', dark: '#4a3013' },
  comet: { light: '#c9b6ff', dark: '#2c2350' },
};

/** Stars and nebulae for one seed, laid out once and reused every frame. */
function makeBackdrop(seed) {
  const random = createRandom(seed * 7919 + 13);
  const stars = Array.from({ length: 420 }, () => ({
    x: random() * MAP.width,
    y: random() * MAP.height,
    depth: 0.25 + random() * 0.75,
    r: 0.5 + random() * 1.4,
    alpha: 0.25 + random() * 0.6,
  }));
  const clouds = Array.from({ length: 7 }, () => ({
    x: random() * MAP.width,
    y: random() * MAP.height,
    r: 180 + random() * 260,
    hue: 190 + random() * 120,
    alpha: 0.05 + random() * 0.07,
  }));
  return { stars, clouds };
}

export function createRenderer(seed) {
  const backdrop = makeBackdrop(seed);
  let cached = null;

  function camera(state) {
    const x = Math.max(0, Math.min(MAP.width - VIEW.width, state.ship.x - VIEW.width / 2));
    const y = Math.max(0, Math.min(MAP.height - VIEW.height, state.ship.y - VIEW.height / 2));
    return { x, y };
  }

  function drawWorld(ctx, state) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cam = camera(state);
    for (const cloud of backdrop.clouds) {
      const px = cloud.x - cam.x * 0.55;
      const py = cloud.y - cam.y * 0.55;
      const grad = ctx.createRadialGradient(px, py, 0, px, py, cloud.r);
      grad.addColorStop(0, `hsla(${cloud.hue}, 70%, 55%, ${cloud.alpha})`);
      grad.addColorStop(1, 'hsla(220, 70%, 40%, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px - cloud.r, py - cloud.r, cloud.r * 2, cloud.r * 2);
    }
    for (const star of backdrop.stars) {
      const px = star.x - cam.x * star.depth;
      const py = star.y - cam.y * star.depth;
      if (px < -4 || py < -4 || px > VIEW.width + 4 || py > VIEW.height + 4) continue;
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = '#e8f1ff';
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // The ship's own chart frame, so the map reads as a survey grid.
    ctx.strokeStyle = 'rgba(120, 180, 255, 0.07)';
    ctx.lineWidth = 1;
    const grid = 120;
    for (let x = -cam.x % grid; x < VIEW.width; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIEW.height);
      ctx.stroke();
    }
    for (let y = -cam.y % grid; y < VIEW.height; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW.width, y);
      ctx.stroke();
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
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#232a38';
      ctx.fill();
      ctx.strokeStyle = '#39424f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    for (const site of state.sites) {
      const px = site.x - cam.x;
      const py = site.y - cam.y;
      if (px < -140 || py < -140 || px > VIEW.width + 140 || py > VIEW.height + 140) continue;
      const color = KIND_COLOR[site.kind] ?? KIND_COLOR.planet;
      const pulse = 1 + Math.sin(state.time * 2 + site.phase) * 0.03;
      if (site.ring) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-0.35);
        ctx.strokeStyle = site.surveyed ? 'rgba(150, 200, 255, 0.28)' : 'rgba(150, 200, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, site.radius * 2.1 * pulse, site.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const grad = ctx.createRadialGradient(px - site.radius * 0.35, py - site.radius * 0.4, site.radius * 0.2, px, py, site.radius);
      grad.addColorStop(0, color.light);
      grad.addColorStop(1, color.dark);
      ctx.beginPath();
      ctx.arc(px, py, site.radius * pulse, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = site.surveyed ? 'rgba(160, 220, 255, 0.55)' : 'rgba(235, 245, 255, 0.85)';
      ctx.lineWidth = site.surveyed ? 1.5 : 2;
      ctx.stroke();
      if (state.surveyTarget === site) {
        ctx.strokeStyle = 'rgba(120, 255, 220, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, site.radius + 16 + Math.sin(state.time * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        for (let corner = 0; corner < 4; corner += 1) {
          const a = (corner / 4) * Math.PI * 2 + Math.PI / 4;
          const x = px + Math.cos(a) * (site.radius + 24);
          const y = py + Math.sin(a) * (site.radius + 24);
          if (corner === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.font = SMALL_FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = site.surveyed ? 'rgba(180, 210, 240, 0.75)' : 'rgba(233, 244, 255, 0.95)';
      ctx.fillText(site.surveyed ? `${site.name} ✓` : site.name, px, py - site.radius - 14);
      if (site.progress > 0 && site.progress < 1) {
        ctx.strokeStyle = 'rgba(120, 255, 220, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, site.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * site.progress);
        ctx.stroke();
      }
    }

    if (state.waypoint) {
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(150, 210, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(state.ship.x - cam.x, state.ship.y - cam.y);
      ctx.lineTo(state.waypoint.x - cam.x, state.waypoint.y - cam.y);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(150, 210, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(state.waypoint.x - cam.x, state.waypoint.y - cam.y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    const ship = state.ship;
    const px = ship.x - cam.x;
    const py = ship.y - cam.y;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flame = 14 + Math.sin(state.time * 40) * 5;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-9 - flame, -4);
      ctx.lineTo(-9 - flame, 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(120, 210, 255, 0.85)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fillStyle = state.damageFlash > 0 ? '#ffd0d0' : '#eef4ff';
    ctx.fill();
    ctx.strokeStyle = '#8ab4ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    if (state.scanning) {
      ctx.strokeStyle = 'rgba(120, 255, 220, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 20 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    return cam;
  }

  function drawHud(ctx, state) {
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, 52);
    ctx.fillStyle = 'rgba(120, 180, 255, 0.25)';
    ctx.fillRect(0, 52, VIEW.width, 1);
    ctx.font = HUD_FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8ab4ff';
    ctx.fillText('STARLINE RECON', 18, 32);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillText(`DATA ${state.data}`, 250, 32);
    const fuelColor = state.fuel < 22 ? '#ffb36b' : '#9dffc9';
    ctx.fillStyle = fuelColor;
    ctx.fillText(`FUEL ${Math.round(state.fuel)}%`, 400, 32);
    const hullColor = state.hull < 40 ? '#ff8d8d' : '#cfd8e6';
    ctx.fillStyle = hullColor;
    ctx.fillText(`HULL ${Math.round(state.hull)}%`, 560, 32);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillText(`SITES ${surveyed}/${state.sites.length}`, 668, 32);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(190, 214, 245, 0.75)';
    ctx.fillText(`T+${state.time.toFixed(0)}s  SEED ${state.seed}`, VIEW.width - 18, 32);

    // The log: what the survey has found so far.
    const logHeight = 26 + state.log.length * 20;
    ctx.fillStyle = 'rgba(6, 10, 20, 0.62)';
    ctx.fillRect(14, VIEW.height - logHeight - 14, 470, logHeight);
    ctx.strokeStyle = 'rgba(120, 180, 255, 0.25)';
    ctx.strokeRect(14.5, VIEW.height - logHeight - 13.5, 469, logHeight);
    ctx.font = SMALL_FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8ab4ff';
    ctx.fillText('SURVEY LOG', 26, VIEW.height - logHeight + 2);
    state.log.forEach((entry, index) => {
      ctx.fillStyle = index === state.log.length - 1 ? '#eaf4ff' : 'rgba(200, 220, 245, 0.72)';
      ctx.fillText(`${entry.t.toFixed(0).padStart(3, ' ')}s  ${entry.text}`.slice(0, 62), 26, VIEW.height - logHeight + 22 + index * 20);
    });

    if (state.surveyTarget) {
      ctx.font = HUD_FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9dffc9';
      ctx.fillText(state.scanning ? `SCANNING ${state.surveyTarget.name.toUpperCase()}` : `IN RANGE: HOLD E TO SCAN ${state.surveyTarget.name.toUpperCase()}`, VIEW.width / 2, VIEW.height - 30);
    }
    ctx.restore();
  }

  function drawTitle(ctx, state) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.font = TITLE_FONT;
    ctx.fillStyle = '#eaf4ff';
    ctx.fillText('STARLINE RECON', VIEW.width / 2, 190);
    ctx.font = SUB_FONT;
    ctx.fillStyle = '#8ab4ff';
    ctx.fillText('Survey an uncharted system, eight sites, one ship', VIEW.width / 2, 232);
    ctx.font = SMALL_FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(215, 232, 255, 0.9)';
    const lines = [
      'WASD or arrows   thrust',
      'E or SPACE       hold to scan a site in range',
      'MOUSE CLICK      set a course (the ship flies it)',
      'R                restart the survey',
      '',
      'Scan sites for DATA, watch FUEL and HULL,',
      'log what each find is: below the map.',
    ];
    lines.forEach((line, index) => ctx.fillText(line, 250, 320 + index * 26));
    ctx.font = SUB_FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9dffc9';
    ctx.fillText('PRESS ENTER TO LAUNCH', VIEW.width / 2, 540);
    ctx.restore();
  }

  function drawEnd(ctx, state) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.84)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.font = TITLE_FONT;
    ctx.fillStyle = state.over ? '#ff9d9d' : '#9dffc9';
    ctx.fillText(state.over ? 'SURVEY LOST' : 'SURVEY COMPLETE', VIEW.width / 2, 150);
    ctx.font = SUB_FONT;
    ctx.fillStyle = '#eaf4ff';
    const surveyed = state.sites.filter((site) => site.surveyed).length;
    ctx.fillText(`${state.data} data from ${surveyed} of ${state.sites.length} sites, clock T+${state.time.toFixed(0)}s`, VIEW.width / 2, 196);
    ctx.font = SMALL_FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(215, 232, 255, 0.92)';
    state.sites.forEach((site, index) => {
      const left = 150 + (index % 2) * 380;
      const top = 260 + Math.floor(index / 2) * 30;
      ctx.fillStyle = site.surveyed ? '#9dffc9' : 'rgba(180, 200, 225, 0.5)';
      ctx.fillText(`${site.surveyed ? '✓' : '·'} ${site.name} — ${site.kind}`, left, top);
    });
    ctx.textAlign = 'center';
    ctx.font = SUB_FONT;
    ctx.fillStyle = '#8ab4ff';
    ctx.fillText('PRESS R TO FLY THE SYSTEM AGAIN', VIEW.width / 2, 540);
    ctx.restore();
  }

  function draw(ctx, state, screen) {
    ctx.save();
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawWorld(ctx, state);
    if (screen === 'play') drawHud(ctx, state);
    else if (screen === 'title') drawTitle(ctx, state);
    else if (screen === 'end') drawEnd(ctx, state);
    ctx.restore();
    cached = screen;
    return cached;
  }

  return { draw };
}
