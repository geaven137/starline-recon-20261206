# Starline Recon

A space exploration game that plays offline in a desktop browser from its own files. You fly one
survey ship through an uncharted system of eight sites, hold the scan key at each site to log what
it holds, and watch your fuel and hull while you go: the survey log under the map records every
find, and the summary lists which sites you reached.

- `game/` — the game (`game/index.html` and its ES modules, no library, no build step, no network)
- `screenshots/` — three JPEGs of the game itself, the first by name the cover
- `main.ts` — the hand-in program: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — play it locally: `node serve.ts`, then open http://localhost:8080

Controls: WASD or arrows to thrust, E or space (held) to scan a site in range, click to set a
course, Enter to launch, R to fly the system again. Loaded with `?shot=start|play|end&seed=7` it
stages a fixed screenshot scene instead of playing.
