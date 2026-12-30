# End-to-end harness

Drives a real Foundry install, with a Gamemaster (canvas on) and a player client, to test auras with
the dnd5e system's own SRD Paladin. The rules are unit-tested (`npm test` at the repo root); this
covers what those can't: tokens, walls, doors and elevation, the effect sheet, scene changes,
what is left behind when an aura ends, one Gamemaster in two tabs, and how long a pass takes.

```sh
npm install
cp config.example.mjs config.mjs    # point it at your Foundry install and data folder
npm run link-module                 # junction the repo into Data/modules (idempotent)
node provision.mjs                  # once: creates the test world
npm test                            # every suite, about a minute
node run.mjs --only=wallSuite       # just one
```

Set `BASE_URL` in `config.mjs` to `https` if your install has a certificate. Close Foundry first: it
locks its data folder. Every run deletes and rebuilds the world's actors and scenes named `[e2e]`.

Any error in a client's console fails the run. `config.mjs`, `*.log` and `*.png` are gitignored.

## Screenshots

`docs/screenshots/` is made by `screenshots.mjs`, with dnd5e's premade characters on Czepeku maps. It
needs ffmpeg, those maps (`MAPS_DIR` in `config.mjs`) and a graphics card, and uses a world of its own.

```sh
node provision.mjs simple-auras-shots    # once
node screenshots.mjs                     # all of them, or --only=hero,in-and-out
```

## Published content

`simple-auras-content` checks the auras as the official books ship them, plus a few aura spells cast from
their chat cards. It needs the premium modules listed for it in `config.mjs`; a check whose module isn't
installed is reported as skipped.

```sh
node provision.mjs simple-auras-content              # once
node run.mjs --world=simple-auras-content
```
