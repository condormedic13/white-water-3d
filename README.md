# Wild Rivers (white-water-3d)

A first-person whitewater rafting game that runs in the browser. Play it at https://white-water-3d.vercel.app

Eighteen rivers, keyboard and touch controls, and rooms for up to 4 players, in the same raft or separate rafts.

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
| `courses.js`, `courses-more.js` | The rivers: length, width, rapids, drops and colors |
| `river.js` | Turns a river's data into water, currents and rocks |
| `scene.js` | Graphics: water, scenery, raft, crew and spray |
| `water.js` | The live water around the raft: waves, wakes and drifting foam |
| `coach.js` | The first-time lesson |
| `game.js` | Physics, sound, camera, controls and scoring |
| `net.js` | Multiplayer rooms, and starting the game |

## Controls

W / S paddle, A / D turn, Space holds on, the mouse looks around, Esc pauses. Phones show buttons.
