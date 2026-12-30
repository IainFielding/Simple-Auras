/**
 * The documentation's scenes, built and posed inside Foundry for screenshots.mjs.
 *
 * Positions are in squares of the original map, so a gridded print of the map is enough to pose by.
 */

import { sleep } from "./harness.mjs";
import { MODULE } from "./provision.mjs";

const GRID = 140;
const PACK = "Compendium.dnd5e.actors24.Actor.";
const TOKENS = "systems/dnd5e/tokens";
const PAGE_STYLE = "#interface, #notifications, #pause, #tooltip, .tour, #camera-views { display: none !important; }";

/** [compendium id, token art] */
const CAST = {
  Krusk: ["KruskLv110000000", "heroes/PaladinHammer.webp"],
  Akra: ["AkraLv1100000000", "heroes/ClericDragonborn.webp"],
  Merric: ["MerricLv11000000", "heroes/BarbarianAxe.webp"],
  Morthos: ["MorthosLv1100000", "heroes/SorcererTiefling.webp"],
  Quillathe: ["QuillatheLv11000", "heroes/RangerBow.webp"],
  Riswynn: ["RiswynnLv1100000", "heroes/RogueHuman.webp"],
  Zanna: ["ZannaLv110000000", "heroes/WizardTome.webp"],
  Lich: ["mmLich0000000000", "undead/LichCasting.webp"],
  Skeleton: ["mmSkeleton000000", "undead/SkeletonArmed.webp"],
  Wight: ["mmWight000000000", "undead/Wight.webp"],
  Wraith: ["mmWraith00000000", "undead/Wraith.webp"],
  Ghast: ["mmGhast000000000", "undead/Ghast.webp"],
  Azer: ["mmAzerSentinel00", "elemental/Azer.webp"],
  "Pit Fiend": ["mmPitFiend000000", "fiend/PitFiend.webp"]
};

/** Who stands where, `[name, column, row, turn]`; the art faces south at 0. */
const POSES = {
  hero: {
    view: [21, 60.5, 19],
    cast: [
      ["Krusk", 20, 60, 0], ["Akra", 21, 61, 330], ["Merric", 18, 60, 60], ["Morthos", 21, 58, 220], ["Zanna", 19, 59, 150],
      ["Riswynn", 22, 60, 280], ["Quillathe", 25, 61, 90],
      ["Skeleton", 15, 59, 270], ["Skeleton", 16, 61, 260], ["Wight", 17, 63, 230], ["Wraith", 20, 64, 180], ["Skeleton", 23, 64, 160]
    ]
  },
  // The picture on Foundry's setup screen, which is small: one aura, up close.
  cover: {
    view: [20.5, 60.5, 10.5],
    cast: [
      ["Krusk", 20, 60, 0], ["Akra", 21, 61, 330], ["Merric", 18, 60, 60], ["Morthos", 21, 58, 220], ["Zanna", 19, 59, 150],
      ["Riswynn", 22, 60, 280], ["Skeleton", 16, 61, 260], ["Wight", 24, 62, 100], ["Skeleton", 24, 59, 90]
    ]
  },
  walls: {
    view: [21.5, 47.6, 15],
    cast: [
      ["Krusk", 22, 47, 0], ["Akra", 23, 48, 300], ["Zanna", 24, 46, 60], ["Morthos", 20, 46, 90],
      ["Wight", 18, 46, 270], ["Skeleton", 18, 48, 240]
    ]
  },
  homemade: {
    view: [20, 17.4, 16],
    cast: [
      ["Lich", 19, 16, 0], ["Morthos", 20, 18, 170], ["Akra", 22, 17, 90], ["Merric", 17, 18, 215],
      ["Quillathe", 24, 18, 100], ["Zanna", 14, 18, 260]
    ]
  },
  reminders: {
    view: [20.5, 17.4, 18],
    cast: [
      ["Pit Fiend", 19, 15, 0], ["Ghast", 15, 18, 270], ["Azer", 25, 18, 60],
      ["Krusk", 20, 20, 180], ["Akra", 23, 20, 200], ["Merric", 16, 20, 150], ["Zanna", 18, 21, 180]
    ]
  },
  "in-and-out": {
    view: [20.5, 61, 13],
    cast: [["Krusk", 20, 60, 0], ["Akra", 21, 61, 330], ["Merric", 19, 59, 60], ["Riswynn", 25, 60, 90]]
  },
  "on-the-move": {
    view: [20.5, 60.8, 15.5],
    cast: [
      ["Krusk", 16, 60, 270], ["Merric", 15, 61, 300], ["Zanna", 18, 58, 20], ["Skeleton", 19, 62, 200],
      ["Akra", 21, 62, 180], ["Riswynn", 23, 58, 0], ["Morthos", 25, 61, 90]
    ]
  }
};

let origins = {};

export async function build(scenes) {
  origins = Object.fromEntries(scenes.map(s => [s.name, s.origin]));
  if ( !document.getElementById("shots-style") ) {
    const style = Object.assign(document.createElement("style"), { id: "shots-style", textContent: PAGE_STYLE });
    document.head.append(style);
  }
  if ( game.paused ) await game.togglePause(false, { broadcast: true });
  await ChatMessage.implementation.deleteDocuments([], { deleteAll: true });

  const actors = await Promise.all(Object.entries(CAST).map(async ([name, [id, art]]) => {
    const data = (await fromUuid(PACK + id)).toObject();
    const src = `${TOKENS}/${art}`;
    const hero = data.type === "character";
    foundry.utils.mergeObject(data, {
      _id: id, name, img: src, folder: null,
      prototypeToken: {
        name, actorLink: hero, disposition: hero ? 1 : -1, displayName: CONST.TOKEN_DISPLAY_MODES.ALWAYS,
        displayBars: CONST.TOKEN_DISPLAY_MODES.NONE, randomImg: false, lockRotation: false, "==ring": { enabled: false },
        texture: { src, scaleX: 1, scaleY: 1 }
      }
    });
    return data;
  }));
  await Actor.implementation.deleteDocuments(actors.filter(a => game.actors.has(a._id)).map(a => a._id));
  await Actor.implementation.createDocuments(actors, { keepId: true });

  const krusk = game.actors.getName("Krusk");
  await krusk.items.find(i => i.system.identifier === "aura-of-protection").effects.contents[0]
    .setFlag(MODULE, "aura", { show: true, color: "#ffcf4d" });
  await game.actors.getName("Lich").createEmbeddedDocuments("ActiveEffect", [{
    name: "Aura of Decay", img: "icons/magic/death/skull-energy-light-purple.webp", statuses: ["poisoned"],
    description: "<p>The Lich's enemies are Poisoned while they stand within 15 feet of it.</p>",
    flags: { [MODULE]: { aura: { enabled: true, radius: "15", targets: "enemies", self: false, show: true, color: "#c04dff" } } }
  }]);

  for ( const { name, src, width, height, walls } of scenes ) {
    let scene = game.scenes.getName(name);
    if ( !scene ) {
      scene = await Scene.implementation.create({
        name, width, height, padding: 0, tokenVision: false, navigation: false,
        grid: { type: 1, size: GRID, distance: 5, units: "ft", alpha: 0 }
      });
      await scene.createEmbeddedDocuments("Wall", walls);
    }
    await scene.levels.contents[0].update({ "background.src": src });
  }
}

/** Pose a shot and wait until the auras and the camera have settled. */
export async function stage({ shot, scene: name }) {
  const { view: [x, y, across], cast } = POSES[shot];
  const [left, top] = origins[name];
  const scene = game.scenes.getName(name);
  if ( scene.tokens.size ) await scene.deleteEmbeddedDocuments("Token", [...scene.tokens.keys()]);
  await game.settings.set(MODULE, "reminders", shot === "reminders");
  await scene.activate();
  for ( let i = 0; (i < 200) && !(canvas.ready && (canvas.scene === scene)); i++ ) await sleep(50);

  const tokens = await Promise.all(cast.map(async ([who, col, row, rotation]) => (await game.actors.getName(who)
    .getTokenDocument({ x: (col - left) * GRID, y: (row - top) * GRID, rotation }, { parent: scene })).toObject()));
  await scene.createEmbeddedDocuments("Token", tokens);
  canvas.tokens.releaseAll();
  await canvas.animatePan({
    x: (x - left) * GRID, y: (y - top) * GRID, scale: window.innerWidth / (across * GRID), duration: 0
  });
  await sleep(2500);
}

/** Who walks in each film: squares east (or west, below 0), then how long they stand there, in ms. */
const WALKS = {
  "in-and-out": { who: "Riswynn", steps: [[-3, 1700], [3, 1100]] },
  "on-the-move": { who: "Krusk", steps: [[4, 1000], [3, 1500], [-7, 1100]] }
};

/** Play a film: someone walks a square at a time, and ends where they began so it loops. */
export async function walk(name) {
  const { who, steps } = WALKS[name];
  const token = canvas.scene.tokens.getName(who);
  await sleep(900);
  for ( const [squares, wait] of steps ) {
    const rotation = squares > 0 ? 270 : 90;
    for ( let i = 0; i < Math.abs(squares); i++ ) {
      await token.update({ x: token.x + (Math.sign(squares) * GRID), rotation }, { animation: { duration: 450 } });
      await sleep(450);
    }
    await sleep(wait);
  }
}

/** Open a window to photograph. Returns its selector. */
export async function open(name) {
  const krusk = game.actors.getName("Krusk");
  const rogue = game.actors.getName("Riswynn");
  if ( name === "effects" ) {
    await stage({ shot: "hero", scene: "cathedral" });
    await rogue.sheet.render({ force: true });
    rogue.sheet.changeTab("effects", "primary");
    for ( const effect of rogue.effects.filter(e => e.flags[MODULE]?.copy) ) {
      rogue.sheet.element.querySelector(`[data-effect-id="${effect.id}"] [data-action="toggleExpand"], [data-effect-id="${effect.id}"] [data-toggle-description]`).click();
    }
    await sleep(800);
    return `[id="${rogue.sheet.id}"]`;
  }
  const effect = (name === "preset-tab")
    ? krusk.items.find(i => i.system.identifier === "aura-of-protection").effects.contents[0]
    : game.actors.getName("Lich").effects.getName("Aura of Decay");
  await effect.sheet.render({ force: true });
  effect.sheet.changeTab("aura", "sheet");
  return `[id="${effect.sheet.id}"]`;
}

export async function closeAll() {
  for ( const app of foundry.applications.instances.values() ) if ( app.document ) await app.close({ animate: false });
}
