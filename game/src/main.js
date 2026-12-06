// The page's own loop: it fits the 960 x 600 view to the window, reads the keyboard and the mouse,
// steps the simulation at a fixed rate, and paints a frame. Loaded with ?shot=start|play|scan|end
// it stages one of the screenshot scenes instead and draws that one frame, so shots repeat exactly.
import { VIEW, STEP, SHOT_END_LIMIT_SECONDS } from './config.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput, autopilot } from './flight.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;

const world = createWorld(seed);
const renderer = createRenderer(seed);
const input = createInput();
const pointer = { x: VIEW.width / 2, y: VIEW.height * 0.6, down: false, moved: false };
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

function paint() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  renderer.draw(ctx, world.state, screen, { input, pointer });
  window.__shotReady = true;
  document.title = `Starline Recon — ${screen}`;
  const state = world.state;
  const surveyed = state.sites.filter((site) => site.surveyed).length;
  statusLine.textContent = `Starline Recon, ${screen}. Data ${state.data}, scrap ${state.scrap}, ${state.kills} drones down, `
    + `${surveyed} of ${state.sites.length} sites surveyed, shield ${Math.round(state.shield)} percent, `
    + `hull ${Math.round(state.hull)} percent, fuel ${Math.round(state.fuel)} percent.`;
}

/** Fly the staged scene with the autopilot, so every run of one seed gives the same frame. */
function stage(name) {
  const ticks = (seconds) => Math.round(seconds / STEP);
  if (name === 'play') {
    for (let index = 0; index < ticks(18); index += 1) {
      autopilot(world.state, input, 'survey');
      world.step(STEP, input);
    }
    for (let index = 0; index < ticks(9); index += 1) {
      autopilot(world.state, input, 'hunt');
      world.step(STEP, input);
    }
    // one last tick with the throttle and the guns live, so the frame shows the plume and the flash
    input.thrust = 1;
    input.brake = 0;
    input.fire = true;
    world.step(STEP, input);
    return 'play';
  }
  if (name === 'scan') {
    for (let index = 0; index < ticks(240); index += 1) {
      autopilot(world.state, input, 'survey');
      world.step(STEP, input);
      const target = world.state.surveyTarget;
      if (world.state.scanning && target && target.progress > 0.34) break;
    }
    return 'play';
  }
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    // the launch screen drifts toward the nearest site, so its backdrop has somewhere to look
    for (let index = 0; index < ticks(6); index += 1) {
      autopilot(world.state, input, 'survey');
      world.step(STEP, input);
    }
    return 'title';
  }
  if (name === 'end') {
    for (let index = 0; index < ticks(SHOT_END_LIMIT_SECONDS); index += 1) {
      autopilot(world.state, input, 'survey');
      world.step(STEP, input);
      if (world.state.done || world.state.over) break;
    }
    return 'end';
  }
  return 'title';
}

/** The keyboard: W and S run the throttle, A and D turn, E scans, space or the mouse fires. */
const held = new Set();

function readKeys() {
  if (screen !== 'play') {
    input.turn = 0;
    input.thrust = 0;
    input.brake = 0;
    input.scan = false;
    input.fire = false;
    return;
  }
  input.turn = (held.has('KeyA') || held.has('ArrowLeft') ? -1 : 0) + (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0);
  input.thrust = (held.has('KeyW') || held.has('ArrowUp')) ? 1 : 0;
  input.brake = (held.has('KeyS') || held.has('ArrowDown')) ? 1 : 0;
  input.scan = held.has('KeyE');
  input.fire = pointer.down || held.has('Space');
  input.aim = pointer.moved ? Math.max(-0.42, Math.min(0.42, ((pointer.x - VIEW.width / 2) / (VIEW.width / 2)) * 0.42)) : 0;
}

window.addEventListener('keydown', (event) => {
  const codes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'Space'];
  if (codes.includes(event.code)) {
    held.add(event.code);
    readKeys();
    event.preventDefault();
  }
  if (event.code === 'Enter' && screen === 'title') {
    screen = 'play';
    world.reset();
    readKeys();
    paint();
  }
  if (event.code === 'KeyR') {
    world.reset();
    screen = 'play';
    readKeys();
    paint();
  }
});
window.addEventListener('keyup', (event) => {
  held.delete(event.code);
  readKeys();
});
canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (event.clientX * (canvas.width / rect.width) - offsetX) / scale;
  pointer.y = (event.clientY * (canvas.height / rect.height) - offsetY) / scale;
  pointer.down = true;
  pointer.moved = true;
  if (screen === 'title') {
    screen = 'play';
    world.reset();
  }
  readKeys();
  paint();
});
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (event.clientX * (canvas.width / rect.width) - offsetX) / scale;
  pointer.y = (event.clientY * (canvas.height / rect.height) - offsetY) / scale;
  pointer.moved = true;
});
window.addEventListener('pointerup', () => {
  pointer.down = false;
  readKeys();
});
window.addEventListener('resize', () => {
  fit();
  if (!shotName) paint();
});

fit();
if (shotName) {
  screen = stage(shotName);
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
