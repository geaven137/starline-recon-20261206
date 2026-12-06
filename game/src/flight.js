// The autopilot the shot scenes fly: steer for a target, close on a drone, hold the guns on it.
// It is deterministic: same state, same commands, so a staged screenshot is reproducible.
import { SURVEY } from './config.js';

const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function createInput() {
  return { turn: 0, thrust: 0, brake: 0, aim: 0, fire: false, scan: false };
}

export function nearestSite(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of state.sites) {
    if (site.surveyed) continue;
    const distance = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (distance < bestDistance) { bestDistance = distance; best = site; }
  }
  return { site: best, distance: bestDistance };
}

export function nearestDrone(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const drone of state.drones) {
    if (!drone.alive) continue;
    const distance = Math.hypot(drone.x - state.ship.x, drone.y - state.ship.y);
    if (distance < bestDistance) { bestDistance = distance; best = drone; }
  }
  return { drone: best, distance: bestDistance };
}

/** Steer the ship toward a point and run the throttle in. */
export function flyTo(state, x, y, input, standoff = 0) {
  const ship = state.ship;
  const distance = Math.hypot(x - ship.x, y - ship.y);
  const off = wrap(Math.atan2(y - ship.y, x - ship.x) - ship.heading);
  input.turn = Math.max(-1, Math.min(1, off * 1.7));
  input.thrust = Math.abs(off) < 0.7 ? 1 : 0.35;
  input.brake = distance < 120 + standoff && Math.abs(off) < 0.7 ? 1 : 0;
  return distance;
}

/** Hold the guns on a point where the ship can see it; the aim offset leads the shot a little. */
export function holdFire(state, x, y, input, range) {
  const ship = state.ship;
  const distance = Math.hypot(x - ship.x, y - ship.y);
  const off = wrap(Math.atan2(y - ship.y, x - ship.x) - ship.heading);
  if (distance < range && Math.abs(off) < 0.6) {
    input.aim = off;
    input.fire = true;
  }
  return { distance, off };
}

/**
 * One autopilot step. mode 'survey' flies the site list and scans what it reaches, 'hunt' closes on
 * the nearest drone with the guns live, and every mode shoots at whatever is in front of it.
 */
export function autopilot(state, input, mode) {
  const ship = state.ship;
  const site = nearestSite(state);
  const drone = nearestDrone(state);
  const contact = nearestDrone(state);
  if (mode === 'hunt' && contact.drone) {
    flyTo(state, contact.drone.x, contact.drone.y, input, -60);
  } else if (site.site) {
    flyTo(state, site.site.x, site.site.y, input, 0);
    input.scan = site.distance <= SURVEY.range + site.site.radius;
  } else {
    input.turn = 0;
    input.thrust = 0.2;
    input.brake = 0;
  }
  if (drone.drone) holdFire(state, drone.drone.x, drone.drone.y, input, 560);
  return { ship, site, drone };
}
