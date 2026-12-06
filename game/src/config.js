// Starline Recon: the numbers the simulation, the autopilot and the painter share.
export const VIEW = { width: 960, height: 600 };
export const MAP = { width: 1600, height: 1000 };
export const STEP = 1 / 60;
export const STORM_COUNT = 3;
export const TRAIL_MAX = 220;
export const ROCK_COUNT = 18;
export const SITE_COUNT = 8;
export const DRONE_COUNT = 6;
export const LOG_MAX = 7;
// The ship flies like a starfighter: a heading it turns, thrust ahead, a brake astern.
export const SHIP = { thrust: 340, brake: 170, turn: 2.4, drag: 1.15, fuel: 1.25, radius: 15, maxSpeed: 270 };
export const GUNS = { interval: 0.16, speed: 760, damage: 9, life: 1.2, heat: 6.5, cool: 26, barrel: 9.5 };
export const SHIELD = { max: 100, regen: 3.2, delay: 3 };
export const DRONE = { speed: 150, turn: 1.7, hp: 40, fire: 1.5, range: 430, align: 0.5, damage: 9, bolt: 520 };
export const SURVEY = { range: 52, seconds: 1.7, fuel: 7 };
export const START = { fuel: 150, hull: 100 };
export const SHOT_PLAY_SECONDS = 26;
export const SHOT_HUNT_SECONDS = 18;
export const SHOT_END_LIMIT_SECONDS = 420;
