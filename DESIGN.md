# Starline Recon — design notes and the reference games behind it

Five well-known space games were read as references for the *design*, not for the art: the game
here invents its own ship, sites, names, findings, colours and numbers, and ships no borrowed asset.

| Reference | Core loop it is known for | What this game took from it |
| --- | --- | --- |
| Elite Dangerous (Frontier, 2015) | Take a ship into a 1:1 galaxy and blaze a trail through combat, mining, trade or the unknown | The scan-answers-with-a-count feel, a discovery/analysis mode, and the read-ability lesson: its own players note cockpit elements that "blend into the blackness of space" make numbers unreadable, so every panel here is filled and edged |
| No Man's Sky (Hello Games, 2016) | Gather resources to fuel a journey inward while cataloguing undiscovered worlds and earning naming rights | The gamble that the next world may be the rare bright one (one rare world per system, flagged in the HUD), the waypoint compass of hex markers to points of interest, and a scan that pays in a secondary currency |
| Kerbal Space Program (Squad, 2015) | Build a rocket, fly it, explore a persistent fictional solar system | A persistent, awe-scale system that is the point of the map itself, and reporting your science home: the survey log and the closing report |
| Hardspace: Shipbreaker (Blackbird, 2022) | Salvage wrecks inside a timed work shift, sorting material by destination, scored on waste | The shift clock and efficiency figure, the salvage-and-catalogue mood for derelict sites, and per-site write-ups instead of a bare score |
| Space Engineers (Keen, 2019) | Engineer ships and stations while managing consumables and hazards in a destructible sandbox | Consumables you must plan for: fuel that limits how far the survey can reach, hull that rocks take, and ion storms that bleed fuel |

Loop: one survey ship, eight sites, one rare world, three ion storms. Scanning a site costs fuel,
some sites pay fuel back, rocks cost hull, storms bleed fuel and slow the ship, and the report at
the end grades the shift by sites reached, hull kept, data per minute and rare worlds found.

References above are cited in the research notes behind this build: Elite Dangerous store page and
its scanning guides; No Man's Sky store page, exploring wiki and independent guides; Kerbal Space
Program's store page and reviews; Hardspace: Shipbreaker's store page, Metacritic page and reviews;
Space Engineers' store page and official site.

## The third-person turn

The patrol is flown from behind the ship rather than from above it, because the fight is the part a
player watches: the camera sits low behind the interceptor and the whole system turns around it, so
the nose always points up the screen and the battle happens in the space above the ship. The camera
is three canvas calls — translate to the anchor, rotate by minus the heading minus a quarter turn,
then translate by minus the ship's position — and everything in the plane of the system is drawn
inside that transform, while labels, the sight and the panels are drawn after it, in screen space,
so text never lands sideways.

What that buys, in the terms of the references above: the scan report card and the plan-view radar
stay legible the way Elite Dangerous wants its instruments to stay legible; the waypoint chevrons to
each uncharted site and the one rare world keep No Man's Sky's pull outward; the consumables are
Space Engineers' — fuel for the throttle, cannon heat for the trigger, shield and hull for the
drones' fire; and the closing report is Hardspace: Shipbreaker's shift card, now rating a patrol that
also had to shoot.

The guns are the new loop: two wingtip cannons that alternate, fire along the nose plus the sight's
offset, cost heat on every shot and hold you at 100 until they cool, so a long burst is a decision.
Six scavenger drones hold a standoff, slide across your nose and shoot back; their bolts, your bolts
and the shield shimmer are all painter effects over the same deterministic simulation, and nothing
about them is borrowed art — the interceptor, the drones, the palette, the names and the findings are
this game's own.

The simulation still reads no clock and no unseeded random: a step takes its dt and its commands
from the caller, so one seed plus one script of commands gives the same system and the same fight,
which is what makes the four screenshot scenes exactly reproducible.
