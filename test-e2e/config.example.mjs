/**
 * Configuration for the end-to-end harness. Copy to config.mjs (gitignored) and adjust the paths.
 *
 * The harness drives a *real* Foundry install, so the paths below are specific to the machine it
 * runs on.
 */

/** Where Foundry Virtual Tabletop itself is installed (the dir holding `main.mjs`). */
export const FOUNDRY_ROOT = "C:/FoundryVTT";

/** Foundry's user data root (the dir holding `Data/`, `Config/`, `Logs/`). */
export const DATA_PATH = "C:/Users/you/AppData/Local/FoundryVTT";

/** Foundry's `Data/` dir, where worlds/modules/systems live. */
export const DATA_DIR = `${DATA_PATH}/Data`;

/**
 * Port for the harness's own Foundry instance. None of 30000 (a Foundry you already have running)
 * or the sibling harnesses' 30094–30099. Foundry's data-directory lock still means only one of
 * them can run at a time.
 */
export const PORT = 30093;

export const BASE_URL = `http://127.0.0.1:${PORT}`;

/** The module under test, junction-linked into `Data/modules` by `npm run link-module`. */
export const MODULE_ID = "sogrom-simple-auras";

/** The repo root, i.e. the junction target. */
export const MODULE_SOURCE = "C:/path/to/Simple-Auras";

/** The system the test world runs, and the version this harness was written against. */
export const SYSTEM = "dnd5e";
export const SYSTEM_VERSION = "6.1.2";
export const CORE_VERSION = "14.371";

/** The test world. `id` doubles as the directory name under `Data/worlds`. */
export const WORLDS = {
  "simple-auras-e2e": {
    id: "simple-auras-e2e",
    title: "Simple Auras (e2e)",
    description: "<p>Automated harness for the Simple Auras. Actors and scenes named "
      + "[e2e] are rebuilt every run.</p>",
    modules: [MODULE_ID]
  },
  // Only for `node screenshots.mjs`, which rebuilds everything in it.
  "simple-auras-shots": {
    id: "simple-auras-shots",
    title: "Simple Auras (screenshots)",
    description: "<p>Scenes for the Simple Auras documentation. Rebuilt every time.</p>",
    modules: [MODULE_ID],
    screenshots: true
  },
  // Only for `node run.mjs --world=simple-auras-content`: the D&D modules you own. A feature from a
  // module that isn't listed is skipped.
  "simple-auras-content": {
    id: "simple-auras-content",
    title: "Simple Auras (published content)",
    description: "<p>Tests Simple Auras against the features and spells in published modules.</p>",
    modules: [MODULE_ID, "dnd-players-handbook", "dnd-heroes-faerun", "dnd-adventures-faerun", "dnd-tashas-cauldron", "dnd-monster-manual", "dnd-world-warcraft",
      "dnd-arcana-unleashed", "sogrom-everquest-5e"],
    content: true
  }
};

/** For `node screenshots.mjs`: a folder of Czepeku map modules, and the ffmpeg to crop them with. */
export const MAPS_DIR = "D:/Maps/czepeku-maps";
export const FFMPEG = "ffmpeg";

/** The Gamemaster Foundry auto-creates on a world with none. */
export const GM_USER = "Gamemaster";

/** One player, who owns the ally. */
export const PLAYERS = [{ name: "Player One", owns: "[e2e] Ally" }];

/** Set true to watch the browser drive Foundry. `HEADED=1 npm test` also flips it. */
export const HEADED = process.env.HEADED === "1";

export const SERVER_TIMEOUT_MS = 45_000;
export const WORLD_READY_TIMEOUT_MS = 45_000;
