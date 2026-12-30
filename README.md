# Wild Rivers (white-water-3d)

A first-person whitewater rafting game that runs in the browser. Play it at https://white-water-3d.vercel.app

Eighteen rafting rivers, a kayak mode with eleven waterfall rivers, keyboard and touch controls, and rooms for up to 4 players, in the same raft, separate rafts or kayaks.

## Run it on your computer

There is nothing to build. Serve the folder and open http://localhost:8000:

```bash
python3 -m http.server 8000
```

You need an internet connection: three.js, PeerJS and the font load from the web.

## Files

| File | What it does |
|---|---|
| `index.html` | The page, menus and styles |
| `courses.js`, `courses-more.js`, `falls.js` | The rivers (`falls.js` has the kayak ones): length, width, rapids, drops and colors |
| `river.js` | Turns course data into a riverbed, a flow rate and rocks |
| `scene.js` | Graphics: water, scenery, raft, crew and spray |
| `water.js` | The live water: a shallow-water simulation of the river around you |
| `spray.js` | Droplets and mist: thrown up by breaking waves, falls and hulls, then given back to the river |
| `drift.js` | Snow, leaves, embers, fireflies and pollen in the air; froth and leaves floating on the water |
| `coach.js` | The first-time lesson |
| `nature.js` | Grass and pebbles placed on the graphics card (procedural instancing) |
| `post.js` | Planar reflections, volumetric fog, motion blur and colour grading |
| `rocks.js` | Boulder shapes and the stone texture |
| `people.js` | The people: faces, hair, helmets, vests |
| `canoe.js` | Kayak mode: the boat, free fall, landings and rolling |
| `progress.js` | Stars, gear, the ghost of your best run, and replays |
| `fauna.js` | Birds, fish, deer, bears, bighorn sheep and crocodiles |
| `sound.js` | All sound and music, made in the browser: river, waterfalls, animals, crew calls and a band that follows the action |
| `controls.js` | Settings screen, key changes, game controllers, touch pads and vibration |
| `game.js` | Physics, sound, camera, controls and scoring |
| `net.js` | Multiplayer rooms, and starting the game |

## Controls

W / S paddle, A / D turn, Space holds on (in the kayak it braces, and rolls you back up), W / S tilt the kayak in the air, the mouse looks around, Esc pauses. Phones show buttons.

Some wide rivers split around a rocky island: the wide side is safe, the narrow side is a shortcut worth 300 points and a repair kit. `preview.jpg` is the picture shown when someone shares the link.

## Leaderboard

`tops.js` is the screen, `api/scores.js` the server (a Vercel function) and `api/_rivers.json` the limits that reject impossible scores. Scores are kept in a Neon Postgres database, set by `DATABASE_URL` in the Vercel project. Without it the Leaderboard button stays hidden.

```sql
create table scores (river text primary key, list text not null);
```
