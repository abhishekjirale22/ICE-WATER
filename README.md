# ICE WATER: website, server and Android app

One folder runs everything. The website is at `/`, the game at `/play`, and the Android download at `/ice-water.apk`.

## Free and always on: GitHub Pages (no server)

`docs/` is the whole website. In the repository open **Settings > Pages**, choose **Deploy from a branch**, branch `main`, folder `/docs`, and save.

Players find each other through free public message services (EMQX, HiveMQ, Mosquitto) and then connect directly to the match host. If a network blocks that, a relay or the message services carry the match instead. Usernames, coins and items are saved on each player's device.

After changing the game: `android/build.sh`, then `python3 build-pages.py`, then push.

## With your own server (logins, saved accounts, cheat protection)

Double-click `put-online.bat` (or run `node put-online.js`). Sign in to Railway when the browser opens. It uploads the game, adds storage, and shows your public address. Run it again to upload a newer version. Unzip a new version over this same folder so it keeps `.online-steps.json` and updates the same site.

## Play on this PC (Windows)

1. Double-click `start-windows.bat`. The game opens at http://localhost:3000/play.
2. To play with friends elsewhere, also double-click `share-with-friends.bat` and send them the address it shows.

## Any computer

Needs Node.js 22.13 or newer.

```
npm install
npm start
```

Open http://localhost:3000.

## Put it online

Use any host that runs a Docker container or Node.js, allows WebSockets, and offers a disk that is kept between restarts (Railway, Render and Fly.io all do). A static host such as GitHub Pages is not enough, because matches run on the server.

1. Deploy this folder. The `Dockerfile` is ready.
2. Attach a disk (volume) at `/data`. It holds every login, coin and item, so without it they are lost at each restart.
3. Run one copy only. All players must connect to the same process.

| Setting | Meaning | Default |
| --- | --- | --- |
| `PORT` | Port to listen on | 3000 |
| `DB` | Path of the database file | `icewater.db` (`/data/icewater.db` in Docker) |
| `BOT_WAIT` | Seconds before empty places start to fill | 3 |
| `TRUST_PROXY` | `1` when the host puts a proxy in front, so login limits count each visitor separately | off (`1` in Docker) |

## Connect the Android app to your site

```
android/build.sh https://your-site.com
```

This rebuilds `public/ice-water.apk` so it opens straight into online play. The first line of the script lists what to install. Without an address the app uses the same direct connections as the GitHub Pages site, so app and website players meet.

`android/release.jks` and `android/release.pass` are your signing key. Keep both private and backed up: Android only accepts an update signed with the same key. Never put them in a public repository.

## Where things are

| File | What it does |
| --- | --- |
| `server.js` | Logins, database, matchmaking, private rooms, purchases, limits |
| `public/sim.js` | Match rules, lives, scoring and bots |
| `public/world.js` | The five maps, collision and movement |
| `public/data.js` | Shop items, prices, levels and `RULES` (speeds, lives, timers, rewards) |
| `public/site.html` | The website's front page |
| `public/index.html`, `main.js`, `net.js`, `gfx.js`, `audio.js` | The game itself |
| `android/` | The Android app's source |

To add a shop item, append one line in `data.js`. Never reorder the list, because its order is what gets saved.

`npm test` checks the maps, plays bot matches, and attacks the server with cheating attempts.
