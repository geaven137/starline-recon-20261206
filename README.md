# Starline Recon

A space exploration game that plays offline in a desktop browser from its own files, flown from
behind the ship the way an arcade starfighter is. You fly one survey interceptor through an uncharted
system of eight sites, hold the scan key at each site to log what it holds, and fight off the six
scavenger drones that contest them with two cannons that heat up as you hold the trigger. Fuel,
shield and hull are on the panel; the survey log records every find and every kill, and the closing
shift report lists what you charted and rates the patrol.

- `game/` — the game (`game/index.html` and its ES modules, no library, no build step, no network)
- `screenshots/` — four JPEGs of the game itself, the first by name the cover
- `main.ts` — the hand-in program: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — play it locally: `node serve.ts`, then open http://localhost:8080

Controls: W and S run the throttle ahead and the brake astern, A and D yaw the nose, the mouse slides
the gun sight and click or space fires the cannons, E (held) scans a site in range, R flies the system
again, Enter launches from the title screen. Loaded with `?shot=start|play|scan|end&seed=7` it stages
a fixed screenshot scene instead of playing, and the same seed and the same scripted commands always
give the same frame.
