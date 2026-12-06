// The simulation behind Starline Recon: a survey interceptor with cannons, a scatter of sites worth
// scanning, scavenger drones that contest them, rocks and ion storms in the way, and the data, scrap,
// fuel and log the player collects. Nothing here reads a clock or an unseeded random: a step takes
// its dt and its commands from the caller, so one seed plus one script of commands always gives the
// same system and the same fight.
import { createRandom } from './random.js';
import {
  MAP, SHIP, GUNS, SHIELD, DRONE, SURVEY, START,
  SITE_COUNT, ROCK_COUNT, DRONE_COUNT, STORM_COUNT, TRAIL_MAX, LOG_MAX,
} from './config.js';

const SITE_NAMES = [
  'Vela Drift', 'Cinder Reach', 'Kepler Well', 'Halo Rift', 'Thalassa Shelf', 'Icarus Fold',
  'Morrow Deep', 'Pale Anchor', 'Ophir Gate', 'Sable Wake', 'Aeon Rise', 'Larch Hollow',
];
const KINDS = [
  { kind: 'planet', yield: 14, ring: true, fuel: 0 },
  { kind: 'moon', yield: 10, ring: false, fuel: 0 },
  { kind: 'relay', yield: 11, ring: true, fuel: 22 },
  { kind: 'derelict', yield: 16, ring: false, fuel: 12 },
  { kind: 'comet', yield: 9, ring: true, fuel: 16 },
];
const FINDINGS = {
  planet: ['a storm band that laps the globe every nineteen hours', 'an ocean held under a lid of cracked ice', 'a canyon system deep enough to hide weather'],
  moon: ['a dust sea that drifts a metre a year', 'ice fangs along the terminator line', 'a magnetic scar from an old impact'],
  relay: ['a dead carrier signal, still looping a survey order', 'a fuel cache left by the first pass', 'a chart fragment pointing further out'],
  derelict: ['a hull folded open along its spine, no crew aboard', 'a black box holding the last nine minutes', 'drive rings still warm after a century'],
  comet: ['a tail of ammonia ice and dust', 'a crust of organics cooking in the sun', 'a pocket of heavy water under the surface'],
};

const pick = (random, list) => list[Math.min(list.length - 1, (random() * list.length) | 0)];
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** A fresh, seeded system: sites, one rare world, rocks, storms and a drone picket. */
function build(seed) {
  const random = createRandom(seed);
  const rareIndex = (random() * SITE_COUNT) | 0;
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
    const rare = index === rareIndex;
    const radius = (rare ? 24 : 18) + random() * (rare ? 12 : 16);
    sites.push({
      name: SITE_NAMES[index % SITE_NAMES.length], kind: kind.kind, x, y, radius,
      ring: kind.ring, yield: kind.yield, fuel: kind.fuel, rare,
      finding: rare
        ? pick(random, ['a warm world with shallow seas and green air', 'a ringed garden world, no ice at all', 'a bright world whose storms spark in the dark'])
        : pick(random, FINDINGS[kind.kind]),
      surveyed: false, progress: 0, phase: random() * Math.PI * 2,
    });
  }
  const storms = [];
  for (let index = 0; index < STORM_COUNT; index += 1) {
    let x = 200;
    let y = 200;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      x = 220 + random() * (MAP.width - 440);
      y = 220 + random() * (MAP.height - 440);
      if (sites.every((site) => Math.hypot(site.x - x, site.y - y) > 210)) break;
    }
    storms.push({ x, y, r: 150 + random() * 80, phase: random() * Math.PI * 2, spin: (random() < 0.5 ? -1 : 1) * (0.1 + random() * 0.2) });
  }
  const rocks = [];
  for (let index = 0; index < ROCK_COUNT; index += 1) {
    rocks.push({
      x: 60 + random() * (MAP.width - 120), y: 60 + random() * (MAP.height - 120),
      size: 9 + random() * 15, spin: (random() - 0.5) * 0.8, angle: random() * Math.PI * 2,
      shape: Array.from({ length: 7 }, () => 0.72 + random() * 0.5),
    });
  }
  const drones = [];
  for (let index = 0; index < DRONE_COUNT; index += 1) {
    const site = sites[(index * 3 + 1) % sites.length];
    drones.push({
      x: site.x + (random() - 0.5) * 260, y: site.y + (random() - 0.5) * 260,
      heading: random() * Math.PI * 2, hp: DRONE.hp, fireCd: 0.6 + (index % 3) * 0.35,
      alive: true, phase: random() * Math.PI * 2,
    });
  }
  return { sites, rocks, storms, drones };
}

export function createWorld(seed) {
  const state = {
    seed, time: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0, heading: -Math.PI / 2, thrusting: false, turn: 0, roll: 0, strafe: 0, speed: 0 },
    fuel: START.fuel, hull: START.hull, shield: SHIELD.max, shieldTimer: 99,
    data: 0, scrap: 0, kills: 0, heat: 0, overheat: false, fireCd: 0, shotsFired: 0,
    sites: [], rocks: [], storms: [], drones: [], bolts: [], trail: [], ripples: [], blasts: [], log: [],
    scanning: false, surveyTarget: null, damageFlash: 0, lastHit: -99, stormWarning: -99, heatNote: -99, lastHitNote: -99,
    over: false, done: false, scanned: 0, lastFind: null, rareFound: 0,
  };

  function note(text) {
    state.log.push({ t: state.time, text });
    while (state.log.length > LOG_MAX) state.log.shift();
  }

  function reset() {
    const built = build(seed);
    state.sites = built.sites;
    state.rocks = built.rocks;
    state.storms = built.storms;
    state.drones = built.drones;
    state.time = 0;
    state.ship = { x: MAP.width / 2, y: MAP.height - 120, vx: 0, vy: 0, heading: -Math.PI / 2, thrusting: false, turn: 0, roll: 0, strafe: 0, speed: 0 };
    state.fuel = START.fuel;
    state.hull = START.hull;
    state.shield = SHIELD.max;
    state.shieldTimer = 99;
    state.data = 0;
    state.scrap = 0;
    state.kills = 0;
    state.heat = 0;
    state.overheat = false;
    state.fireCd = 0;
    state.shotsFired = 0;
    state.bolts = [];
    state.trail = [];
    state.ripples = [];
    state.blasts = [];
    state.log = [];
    state.scanning = false;
    state.surveyTarget = null;
    state.damageFlash = 0;
    state.lastHit = -99;
    state.stormWarning = -99;
    state.heatNote = -99;
    state.lastHitNote = -99;
    state.over = false;
    state.done = false;
    state.scanned = 0;
    state.lastFind = null;
    state.rareFound = 0;
    note('patrol logged: eight sites charted, drone picket active');
  }

  function nearestSite() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of state.sites) {
      if (site.surveyed) continue;
      const distance = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
      if (distance < bestDistance) { bestDistance = distance; best = site; }
    }
    return { site: best, distance: bestDistance };
  }

  function hurt(amount) {
    if (state.shield > 0) {
      state.shield = Math.max(0, state.shield - amount);
      if (state.shield === 0) { state.shieldTimer = 0; note('shields collapsed, hull exposed'); }
    } else {
      state.hull = Math.max(0, state.hull - amount);
      if (state.hull <= 0) { state.over = true; note('hull lost, patrol ended'); }
    }
    state.damageFlash = 1;
    state.lastHit = state.time;
  }

  /**
   * One tick. `input` is { turn: -1..1, thrust: 0..1, brake: 0..1, aim: radians off the nose,
   * fire: bool, scan: bool }. Nothing in here reads a clock or an unseeded random.
   */
  function step(dt, input) {
    if (state.over || state.done) return;
    state.time += dt;
    state.damageFlash = Math.max(0, state.damageFlash - dt * 2.5);
    const ship = state.ship;
    const turn = Math.max(-1, Math.min(1, input.turn ?? 0));
    ship.turn = turn;
    ship.heading = wrapAngle(ship.heading + turn * SHIP.turn * dt);
    ship.roll += ((turn * 0.34) - ship.roll) * Math.min(1, dt * 6);
    const thrust = Math.max(0, Math.min(1, input.thrust ?? 0));
    const brake = Math.max(0, Math.min(1, input.brake ?? 0));
    const burning = (thrust > 0 || brake > 0) && state.fuel > 0;
    ship.thrusting = burning;
    if (burning) {
      ship.vx += Math.cos(ship.heading) * (thrust * SHIP.thrust - brake * SHIP.brake) * dt;
      ship.vy += Math.sin(ship.heading) * (thrust * SHIP.thrust - brake * SHIP.brake) * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuel * (thrust + brake * 0.6) * dt);
    }
    ship.vx -= ship.vx * SHIP.drag * dt;
    ship.vy -= ship.vy * SHIP.drag * dt;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) { ship.vx *= SHIP.maxSpeed / speed; ship.vy *= SHIP.maxSpeed / speed; }
    ship.speed = Math.min(speed, SHIP.maxSpeed);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    const margin = 26;
    if (ship.x < margin) { ship.x = margin; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.y < margin) { ship.y = margin; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.x > MAP.width - margin) { ship.x = MAP.width - margin; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y > MAP.height - margin) { ship.y = MAP.height - margin; ship.vy = -Math.abs(ship.vy) * 0.4; }

    state.shieldTimer += dt;
    if (state.shieldTimer > SHIELD.delay) state.shield = Math.min(SHIELD.max, state.shield + SHIELD.regen * dt);
    state.heat = Math.max(0, state.heat - GUNS.cool * dt);
    if (state.overheat && state.heat < 70) state.overheat = false;

    // ---- guns: two barrels, alternating, down the nose plus the aim offset
    state.fireCd = Math.max(0, state.fireCd - dt);
    if (input.fire && !state.overheat && state.fuel > 0 && state.fireCd === 0) {
      state.fireCd = GUNS.interval;
      state.shotsFired += 1;
      const angle = ship.heading + (input.aim ?? 0);
      const side = (state.shotsFired % 2 === 0) ? 1 : -1;
      state.bolts.push({
        x: ship.x + Math.cos(angle) * 26 - Math.sin(angle) * GUNS.barrel * side,
        y: ship.y + Math.sin(angle) * 26 + Math.cos(angle) * GUNS.barrel * side,
        vx: ship.vx + Math.cos(angle) * GUNS.speed,
        vy: ship.vy + Math.sin(angle) * GUNS.speed,
        life: GUNS.life, friendly: true, side,
      });
      state.heat += GUNS.heat;
      if (state.heat >= 100 && state.time - state.heatNote > 5) {
        state.heat = 100;
        state.overheat = true;
        state.heatNote = state.time;
        note('cannons overheated, holding fire');
      } else if (state.heat >= 100) state.heat = 100;
    }

    for (const rock of state.rocks) rock.angle += rock.spin * dt;
    for (const storm of state.storms) storm.phase += storm.spin * dt;

    // ---- ion storms: bleed fuel, drag the ship, jitter the instruments
    let inStorm = false;
    for (const storm of state.storms) {
      const distance = Math.hypot(storm.x - ship.x, storm.y - ship.y);
      if (distance < storm.r) {
        inStorm = true;
        const bite = 1 - distance / storm.r;
        state.fuel = Math.max(4, state.fuel - (0.8 + 1.6 * bite) * dt);
        ship.vx -= ship.vx * 1.5 * bite * dt;
        ship.vy -= ship.vy * 1.5 * bite * dt;
      }
    }
    if (inStorm && state.time - state.stormWarning > 4) {
      state.stormWarning = state.time;
      note('ion storm, instruments jitter, fuel bleeding');
    }

    // ---- rocks: scrape the hull
    for (const rock of state.rocks) {
      const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (distance < rock.size + SHIP.radius - 2) {
        const push = (rock.size + SHIP.radius - distance) / (rock.size + SHIP.radius);
        const nx = (ship.x - rock.x) / (distance || 1);
        const ny = (ship.y - rock.y) / (distance || 1);
        ship.x = rock.x + nx * (rock.size + SHIP.radius);
        ship.y = rock.y + ny * (rock.size + SHIP.radius);
        ship.vx = -ship.vx * 0.3 + nx * 40;
        ship.vy = -ship.vy * 0.3 + ny * 40;
        if (push > 0.35) {
          hurt(6 * push + 3);
          note(`hull scraped rock, hull ${Math.round(state.hull)}% shield ${Math.round(state.shield)}%`);
        }
      }
    }

    // ---- drones: press the ship and shoot back
    for (let index = 0; index < state.drones.length; index += 1) {
      const drone = state.drones[index];
      if (!drone.alive) continue;
      const dx = ship.x - drone.x;
      const dy = ship.y - drone.y;
      const distance = Math.hypot(dx, dy) || 1;
      const off = wrapAngle(Math.atan2(dy, dx) - drone.heading);
      drone.heading = wrapAngle(drone.heading + Math.max(-1, Math.min(1, off * 2.2)) * DRONE.turn * dt);
      // hold a standoff and slide across the ship, so a drone is a fight and not a target dummy
      const closing = distance > 260 ? 1 : distance < 170 ? -0.5 : 0;
      const slide = Math.max(-1, Math.min(1, (260 - distance) / 90));
      drone.x += (Math.cos(drone.heading) * closing + Math.cos(drone.heading + Math.PI / 2) * 0.75 * slide) * DRONE.speed * dt;
      drone.y += (Math.sin(drone.heading) * closing + Math.sin(drone.heading + Math.PI / 2) * 0.75 * slide) * DRONE.speed * dt;
      drone.fireCd -= dt;
      if (drone.fireCd <= 0 && distance < DRONE.range && Math.abs(off) < DRONE.align) {
        drone.fireCd = DRONE.fire + (index % 3) * 0.25;
        state.bolts.push({
          x: drone.x + Math.cos(drone.heading) * 14, y: drone.y + Math.sin(drone.heading) * 14,
          vx: Math.cos(drone.heading) * DRONE.bolt, vy: Math.sin(drone.heading) * DRONE.bolt,
          life: 2.0, friendly: false, side: 0,
        });
      }
    }

    // ---- bolts: fly, hit drones, hit rocks, hit the ship
    for (let index = state.bolts.length - 1; index >= 0; index -= 1) {
      const bolt = state.bolts[index];
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      bolt.life -= dt;
      let gone = bolt.life <= 0;
      if (!gone && bolt.friendly) {
        for (const drone of state.drones) {
          if (!drone.alive) continue;
          if (Math.hypot(drone.x - bolt.x, drone.y - bolt.y) < 17) {
            drone.hp -= GUNS.damage;
            gone = true;
            if (drone.hp <= 0) {
              drone.alive = false;
              state.kills += 1;
              state.data += 6;
              state.scrap += 6;
              state.blasts.push({ x: drone.x, y: drone.y, t: 0 });
              note('drone down, +6 scrap logged');
            }
            break;
          }
        }
      } else if (!gone && Math.hypot(ship.x - bolt.x, ship.y - bolt.y) < 18) {
        hurt(DRONE.damage);
        gone = true;
        if (state.time - state.lastHitNote > 3) {
          state.lastHitNote = state.time;
          note(`hit, shield ${Math.round(state.shield)}% hull ${Math.round(state.hull)}%`);
        }
      }
      if (!gone) {
        for (const rock of state.rocks) {
          if (Math.hypot(rock.x - bolt.x, rock.y - bolt.y) < rock.size) { gone = true; break; }
        }
      }
      if (gone) state.bolts.splice(index, 1);
    }

    // ---- the survey itself
    const near = nearestSite();
    const target = (near.site && near.distance <= SURVEY.range + near.site.radius) ? near.site : null;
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
        if (target.rare) state.rareFound += 1;
        if (target.fuel > 0) state.fuel = Math.min(START.fuel, state.fuel + target.fuel + 12);
        state.ripples.push({ x: target.x, y: target.y, t: 0 });
        state.lastFind = { name: target.name, kind: target.kind, yield: target.yield, fuel: target.fuel, finding: target.finding, rare: target.rare, t: state.time, left: Math.max(0, state.sites.length - state.scanned) };
        note(`${target.name} surveyed, +${target.yield} data${target.fuel ? `, +${target.fuel} fuel` : ''}`);
        note(`${target.name}: ${target.finding}`);
        if (state.scanned >= state.sites.length) {
          state.done = true;
          note(`system surveyed, ${state.scanned} sites logged, ${state.kills} drones down`);
        }
      }
    } else {
      state.scanning = false;
      for (const site of state.sites) if (site.progress > 0 && site.progress < 1) site.progress = Math.max(0, site.progress - dt * 0.6);
    }

    // ---- housekeeping: trail, ripples, blasts
    if (burning) {
      state.trail.push({
        x: ship.x - Math.cos(ship.heading) * 20, y: ship.y - Math.sin(ship.heading) * 20,
        life: 0.9, size: 2 + (state.trail.length % 3) * 0.5,
      });
      while (state.trail.length > TRAIL_MAX) state.trail.shift();
    }
    for (let index = state.trail.length - 1; index >= 0; index -= 1) {
      state.trail[index].life -= dt / 0.9;
      if (state.trail[index].life <= 0) state.trail.splice(index, 1);
    }
    for (let index = state.ripples.length - 1; index >= 0; index -= 1) {
      state.ripples[index].t += dt / 0.9;
      if (state.ripples[index].t >= 1) state.ripples.splice(index, 1);
    }
    for (let index = state.blasts.length - 1; index >= 0; index -= 1) {
      state.blasts[index].t += dt / 0.7;
      if (state.blasts[index].t >= 1) state.blasts.splice(index, 1);
    }
  }

  reset();
  return { state, step, reset, note, nearestSite };
}
