// The page's own loop: it fits the 960 x 600 view to the window, reads the keyboard and the mouse,
// steps the simulation at a fixed rate, and paints a frame. Loaded with ?shot=start|play|end it
// stages one of the screenshot scenes instead and draws that one frame, so shots repeat exactly.
import { VIEW, MAP, STEP, SHOT_START_SECONDS, SHOT_PLAY_SECONDS, SHOT_END_LIMIT_SECONDS } from './config.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;

const world = createWorld(seed);
const renderer = createRenderer(seed);
const input = { ax: 0, ay: 0, scan: false, waypoint: null };
let screen = 'title';
let offsetX = 0;
let offsetY = 0;
let scale = 1;

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  scale = Math.min(width / VIEW.width, height / VIEW.height) * dpr;
  offsetX = (canvas.width - VIEW.width * scale) / 2;
  offsetY = (canvas.height - VIEW.height * scale) / 2;
}

function camera(state) {
  return {
    x: Math.max(0, Math.min(MAP.width - VIEW.width, state.ship.x - VIEW.width / 2)),
    y: Math.max(0, Math.min(MAP.height - VIEW.height, state.ship.y - VIEW.height / 2)),
  };
}

function paint() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  renderer.draw(ctx, world.state, screen);
  window.__shotReady = true;
  document.title = `Starline Recon — ${screen}`;
  statusLine.textContent = `Starline Recon, ${screen}. Data ${world.state.data} of 60, fuel ${Math.round(world.state.fuel)} percent, hull ${Math.round(world.state.hull)} percent, ${world.state.sites.filter((site) => site.surveyed).length} of ${world.state.sites.length} sites surveyed.`;
}

/** Point the ship at the nearest site it has not scanned, and scan the moment it is in range. */
function autopilot(seconds, stopWhenDone) {
  const dt = STEP;
  for (let index = 0; index < seconds / dt; index += 1) {
    const state = world.state;
    if (state.over || (stopWhenDone && state.done)) break;
    let target = null;
    let best = Infinity;
    for (const site of state.sites) {
      if (site.surveyed) continue;
      const distance = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
      if (distance < best) {
        best = distance;
        target = site;
      }
    }
    input.ax = 0;
    input.ay = 0;
    input.waypoint = target ? { x: target.x, y: target.y } : null;
    input.scan = target !== null && best <= 52 + target.radius;
    world.step(dt, input);
  }
}

function stageShot(name) {
  world.reset();
  input.ax = 0;
  input.ay = 0;
  input.scan = false;
  input.waypoint = null;
  if (name === 'play') {
    autopilot(SHOT_PLAY_SECONDS, false);
    return 'play';
  }
  if (name === 'scan') {
    // Fly until the ship is alongside a site and the scan is part through, so a screenshot can
    // show the scan itself: the progress ring on the site, the bar in the scan panel and a ripple.
    const dt = STEP;
    for (let index = 0; index < 240 / dt; index += 1) {
      let target = null;
      let best = Infinity;
      for (const site of world.state.sites) {
        if (site.surveyed) continue;
        const distance = Math.hypot(site.x - world.state.ship.x, site.y - world.state.ship.y);
        if (distance < best) {
          best = distance;
          target = site;
        }
      }
      input.ax = 0;
      input.ay = 0;
      input.waypoint = target ? { x: target.x, y: target.y } : null;
      input.scan = target !== null && best <= 52 + target.radius;
      world.step(dt, input);
      if (world.state.scanning && target.progress > 0.3) break;
    }
    return 'play';
  }
  if (name === 'end') {
    autopilot(SHOT_END_LIMIT_SECONDS, true);
    return 'end';
  }
  for (let index = 0; index < SHOT_START_SECONDS / STEP; index += 1) {
    input.ay = -0.35;
    input.ax = 0.25;
    world.step(STEP, input);
  }
  return 'title';
}

const KEY_THRUST = new Map([
  ['KeyW', [0, -1]], ['ArrowUp', [0, -1]],
  ['KeyS', [0, 1]], ['ArrowDown', [0, 1]],
  ['KeyA', [-1, 0]], ['ArrowLeft', [-1, 0]],
  ['KeyD', [1, 0]], ['ArrowRight', [1, 0]],
]);
const held = new Set();

function readKeys() {
  input.ax = 0;
  input.ay = 0;
  for (const code of held) {
    const pair = KEY_THRUST.get(code);
    if (pair) {
      input.ax += pair[0];
      input.ay += pair[1];
    }
  }
  input.scan = held.has('KeyE') || held.has('Space');
}

window.addEventListener('keydown', (event) => {
  if (KEY_THRUST.has(event.code) || event.code === 'Space' || event.code === 'KeyE') {
    held.add(event.code);
    readKeys();
    event.preventDefault();
  }
  if (event.code === 'Enter' && screen === 'title') {
    screen = 'play';
    world.reset();
    paint();
  }
  if (event.code === 'KeyR') {
    world.reset();
    screen = 'play';
    input.waypoint = null;
    paint();
  }
});
window.addEventListener('keyup', (event) => {
  held.delete(event.code);
  readKeys();
});
canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const logicalX = (event.clientX * (canvas.width / rect.width) - offsetX) / scale;
  const logicalY = (event.clientY * (canvas.height / rect.height) - offsetY) / scale;
  const cam = camera(world.state);
  input.waypoint = { x: logicalX + cam.x, y: logicalY + cam.y };
  if (screen === 'title') screen = 'play';
  paint();
});

window.addEventListener('resize', () => {
  fit();
  if (!shotName) paint();
});

fit();
if (shotName) {
  screen = stageShot(shotName);
  paint();
} else {
  screen = 'title';
  paint();
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      if (screen !== 'title') world.step(STEP, input);
      accumulator -= STEP;
    }
    paint();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
