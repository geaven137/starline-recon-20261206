// The simulation behind Starline Recon: a survey ship, a scatter of sites worth scanning, rocks in
// the way, and the data, fuel and log the player collects. It never reads the clock: a step takes
// its dt from the caller, so one seed plus one script of commands always gives the same system.
import { createRandom } from './random.js';
import { MAP, SHIP, SURVEY, START, SITE_COUNT, ROCK_COUNT, LOG_MAX } from './config.js';

const SITE_NAMES = [
  'Vela Drift', 'Cinder Reach', 'Kepler Well', 'Halo Rift', 'Thalassa Shelf', 'Icarus Fold',
  'Morrow Deep', 'Pale Anchor', 'Ophir Gate', 'Sable Wake', 'Aeon Rise', 'Larch Hollow',
];
const KINDS = [
  { kind: 'planet', yield: 14, ring: true, fuel: 0 },
  { kind: 'moon', yield: 10, ring: false, fuel: 0 },
  { kind: 'relay', yield: 11, ring: true, fuel: 22 },
  { kind: 'derelict', yield: 16, ring: false, fuel: 10 },
  { kind: 'comet', yield: 9, ring: true, fuel: 16 },
];
const FINDINGS = {
  planet: [
    'a storm band that laps the globe every nineteen hours',
    'an ocean held under a lid of cracked ice',
    'a canyon system deep enough to hide weather',
  ],
  moon: [
    'a dust sea that drifts a metre a year',
    'ice fangs along the terminator line',
    'a magnetic scar from an old impact',
  ],
  relay: [
    'a dead carrier signal, still looping a survey order',
    'a fuel cache left by the first pass',
    'a chart fragment pointing further out',
  ],
  derelict: [
    'a hull folded open along its spine, no crew aboard',
    'a black box holding the last nine minutes',
    'drive rings still warm after a century',
  ],
  comet: [
    'a tail of ammonia ice and dust',
    'a crust of organics cooking in the sun',
    'a pocket of heavy water under the surface',
  ],
};

const pick = (random, list) => list[Math.min(list.length - 1, (random() * list.length) | 0)];

/** A fresh, seeded system: eight sites, rocks between them, one ship at the outer beacon. */
function build(seed) {
  const random = createRandom(seed);
  const sites = [];
  for (let index = 0; index < SITE_COUNT; index += 1) {
    const kind = KINDS[(random() * KINDS.length) | 0];
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      x = 140 + random() * (MAP.width - 280);
      y = 140 + random() * (MAP.height - 280);
      if (sites.every((site) => Math.hypot(site.x - x, site.y - y) > 340)) break;
    }
    const radius = 18 + random() * 16;
    sites.push({
      name: SITE_NAMES[index % SITE_NAMES.length],
      kind: kind.kind,
      x, y, radius,
      ring: kind.ring,
      yield: kind.yield,
      fuel: kind.fuel,
      finding: pick(random, FINDINGS[kind.kind]),
      surveyed: false,
      progress: 0,
      phase: random() * Math.PI * 2,
    });
  }
  const rocks = [];
  for (let index = 0; index < ROCK_COUNT; index += 1) {
    const size = 9 + random() * 15;
    rocks.push({
      x: 60 + random() * (MAP.width - 120),
      y: 60 + random() * (MAP.height - 120),
      size,
      spin: (random() - 0.5) * 0.8,
      angle: random() * Math.PI * 2,
      shape: Array.from({ length: 7 }, () => 0.72 + random() * 0.5),
    });
  }
  return { sites, rocks };
}

export function createWorld(seed) {
  const state = {
    seed,
    time: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false },
    fuel: START.fuel,
    hull: START.hull,
    data: 0,
    sites: [],
    rocks: [],
    log: [],
    waypoint: null,
    scanning: false,
    surveyTarget: null,
    damageFlash: 0,
    over: false,
    done: false,
    scanned: 0,
  };

  function reset() {
    const built = build(seed);
    state.sites = built.sites;
    state.rocks = built.rocks;
    state.time = 0;
    state.ship = { x: MAP.width / 2, y: MAP.height - 90, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false };
    state.fuel = START.fuel;
    state.hull = START.hull;
    state.data = 0;
    state.log = [];
    state.waypoint = null;
    state.scanning = false;
    state.surveyTarget = null;
    state.damageFlash = 0;
    state.over = false;
    state.done = false;
    state.scanned = 0;
    note('mission clock started, eight sites charted');
  }

  function note(text) {
    state.log.push({ t: state.time, text });
    while (state.log.length > LOG_MAX) state.log.shift();
  }

  function nearestSite() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of state.sites) {
      if (site.surveyed) continue;
      const distance = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = site;
      }
    }
    return { site: best, distance: bestDistance };
  }

  /**
   * One tick. `input` is { ax, ay } for thrust (already in ship space or world space, either way
   * normalised here), `scan` while the player holds the survey key, `waypoint` to steer for.
   */
  function step(dt, input) {
    if (state.over || state.done) return;
    state.time += dt;
    state.damageFlash = Math.max(0, state.damageFlash - dt * 2);
    const ship = state.ship;
    let ax = input.ax ?? 0;
    let ay = input.ay ?? 0;
    if (input.waypoint) {
      state.waypoint = input.waypoint;
    }
    if (state.waypoint && ax === 0 && ay === 0) {
      const dx = state.waypoint.x - ship.x;
      const dy = state.waypoint.y - ship.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 16) state.waypoint = null;
      else {
        ax = dx / distance;
        ay = dy / distance;
      }
    }
    const magnitude = Math.hypot(ax, ay);
    if (magnitude > 1) {
      ax /= magnitude;
      ay /= magnitude;
    }
    const burning = (ax !== 0 || ay !== 0) && state.fuel > 0;
    ship.thrusting = burning;
    if (burning) {
      ship.vx += ax * SHIP.thrust * dt;
      ship.vy += ay * SHIP.thrust * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuel * dt);
    }
    ship.vx -= ship.vx * SHIP.drag * dt;
    ship.vy -= ship.vy * SHIP.drag * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    const margin = 26;
    if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.x > MAP.width - margin) { ship.x = MAP.width - margin; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y > MAP.height - margin) { ship.y = MAP.height - margin; ship.vy = -Math.abs(ship.vy) * 0.4; }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 8) ship.angle = Math.atan2(ship.vy, ship.vx);

    for (const rock of state.rocks) {
      rock.angle += rock.spin * dt;
      const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (distance < rock.size + SHIP.radius - 2) {
        const push = (rock.size + SHIP.radius - distance) / (rock.size + SHIP.radius);
        const nx = (ship.x - rock.x) / (distance || 1);
        const ny = (ship.y - rock.y) / (distance || 1);
        ship.x = rock.x + nx * (rock.size + SHIP.radius);
        ship.y = rock.y + ny * (rock.size + SHIP.radius);
        ship.vx = -ship.vx * 0.3 + nx * 40;
        ship.vy = -ship.vy * 0.3 + ny * 40;
        const hurt = 7 * push + 2;
        if (hurt > 3) {
          state.hull = Math.max(0, state.hull - hurt);
          state.damageFlash = 1;
          note(`hull scraped rock, integrity ${Math.round(state.hull)}%`);
          if (state.hull <= 0) {
            state.over = true;
            note('hull lost, survey ended');
            return;
          }
        }
      }
    }

    const near = nearestSite();
    let target = null;
    if (near.site && near.distance <= SURVEY.range + near.site.radius) target = near.site;
    state.surveyTarget = target;
    if (target && input.scan && state.fuel > 0) {
      state.scanning = true;
      target.progress += dt / SURVEY.seconds;
      state.fuel = Math.max(0, state.fuel - (SURVEY.fuel / SURVEY.seconds) * dt);
      if (target.progress >= 1) {
        target.progress = 1;
        target.surveyed = true;
        state.scanned += 1;
        state.data += target.yield;
        if (target.fuel > 0) {
          state.fuel = Math.min(START.fuel, state.fuel + target.fuel);
          note(`${target.name} surveyed, +${target.yield} data, +${target.fuel} fuel`);
        } else {
          note(`${target.name} surveyed, +${target.yield} data`);
        }
        note(`${target.name}: ${target.finding}`);
        if (state.scanned >= state.sites.length) {
          state.done = true;
          note(`mission complete, ${state.scanned} sites logged`);
        }
      }
    } else {
      state.scanning = false;
      for (const site of state.sites) if (site.progress > 0 && site.progress < 1) site.progress = Math.max(0, site.progress - dt * 0.6);
    }
  }

  reset();
  return { state, step, reset, note };
}
