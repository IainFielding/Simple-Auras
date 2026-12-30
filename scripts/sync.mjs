/**
 * Keeping the world in step with its auras.
 *
 * There is one operation: work out who should have which aura, compare it with who does, and write
 * the difference. Every hook only asks for that to happen again. Nothing tracks who walked in or
 * out, so nothing can drift, and whatever happened while no Gamemaster was online is put right by
 * the next pass.
 *
 * Only the active Gamemaster's client does any of this, and every client hears every hook, so nobody
 * has to ask it to. The module's one socket message is for a Gamemaster logged in twice.
 *
 * Auras run on the **active scene** only. A character often has old tokens on earlier maps, and
 * they must not keep an aura going from there.
 */

import { MODULE_ID, SETTINGS } from "./config.mjs";
import { auraFor, copyData, evaluate, isDown, isNative, radiusOf, runningAuras, toSceneUnits } from "./auras.mjs";
import { loadBuiltIns, reminderAreas, replacesArea } from "./builtin.mjs";
import { Lead } from "./data/lead.mjs";
import { DISPOSITION, affectsSide, beats, diff, stableId, stackKey, strength } from "./data/rules.mjs";

/** Marks our own writes, so the hooks they cause don't ask for another pass. */
const OWN = { [MODULE_ID]: true, animate: false };

/** A pass can change what the next one sees (an aura that stuns a Paladin). Stop after this many. */
const MAX_PASSES = 3;

const DELAY_MS = 50;

const REMINDER_COLOR = "#e2603c";

/** How long Foundry gets to delete a deleted token's regions before we do. */
const ORPHAN_MS = 2000;

/** Actor types that receive auras: not groups, encounters or vehicles. */
const CREATURES = new Set(["character", "npc"]);

/* -------------------------------------------- */
/*  Scheduling                                  */
/* -------------------------------------------- */

let timer = null;
let running = false;
let sweepNext = false;
let orphanTimer = null;

/** Settles which client works when a Gamemaster is logged in twice. @type {Lead} */
let lead = null;

/**
 * Ask for a pass. Calls close together share one.
 * @param {object} [options]
 * @param {boolean} [options.sweep]  Also clean up actors and scenes beyond the active one.
 */
export function requestSync({ sweep = false } = {}) {
  if ( !game.user.isActiveGM ) return;
  sweepNext ||= sweep;
  if ( running ) return void (timer ??= -1); // picked up when the current one ends
  timer ??= setTimeout(run, DELAY_MS);
}

async function run() {
  timer = null;
  running = true;
  const sweep = sweepNext;
  sweepNext = false;
  try {
    if ( !(await lead.isMine()) ) return;
    for ( let i = 0; i < MAX_PASSES; i++ ) if ( !(await pass(sweep)) ) break;
    if ( sweep ) {
      clearTimeout(orphanTimer);
      orphanTimer = setTimeout(clearOrphans, ORPHAN_MS);
    }
  } catch ( err ) {
    console.error(`${MODULE_ID} | could not update auras`, err);
  } finally {
    running = false;
    if ( timer ) timer = setTimeout(run, DELAY_MS);
  }
}

/* -------------------------------------------- */
/*  A pass                                      */
/* -------------------------------------------- */

/** One pass. Returns whether creatures' effects changed. */
async function pass(sweep) {
  const scene = game.scenes.active;
  if ( scene ) await loadBuiltIns(scene);
  const { auras, actors, wanted } = plan(scene);
  if ( sweep ) for ( const actor of strays(scene) ) if ( !actors.has(actor.uuid) ) actors.set(actor.uuid, { actor });

  const effects = [...actors.values()].flatMap(({ actor }) => effectOperations(actor, wanted.get(actor.uuid)));
  const regions = [
    ...(scene ? regionOperations(scene, [...auras.filter(a => a.aura.show), ...collectReminders(scene)]) : []),
    ...(sweep ? game.scenes.filter(s => s !== scene).flatMap(s => regionOperations(s, [])) : [])
  ];
  for ( const operation of regions ) if ( operation.action === "delete" ) detach(operation);
  if ( effects.length || regions.length ) await foundry.documents.modifyBatch([...effects, ...regions]);
  return effects.length > 0;
}

/** Everything a pass works out before it writes. Exported so the end-to-end harness can time it. */
export function plan(scene) {
  const auras = scene ? collectAuras(scene) : [];
  const actors = scene ? creatures(scene) : new Map();
  return { auras, actors, wanted: chooseCopies(auras, actors) };
}

/* -------------------------------------------- */
/*  Working out who gets what                   */
/* -------------------------------------------- */

/** Every aura on the scene, one entry per token giving it off. A hidden token's would give it away. */
function collectAuras(scene) {
  const auras = [];
  for ( const token of scene.tokens ) {
    if ( token.hidden || !token.actor ) continue;
    for ( const { effect, aura, isSpell, types } of runningAuras(token.actor) ) {
      const radius = radiusOf(effect, aura, scene);
      if ( radius > 0 ) auras.push({ token, effect, aura, radius, isSpell, types });
    }
  }
  return auras;
}

/** Monsters' other areas, drawn for the Gamemaster alone if they asked for that. */
function collectReminders(scene) {
  if ( !game.settings.get(MODULE_ID, SETTINGS.reminders) ) return [];
  const aura = { walls: true, color: foundry.utils.Color.from(REMINDER_COLOR) };
  return scene.tokens.contents.flatMap(token => {
    if ( token.hidden || !token.actor || isDown(token.actor) ) return [];
    return Array.from(reminderAreas(token.actor), ({ item, feet }) =>
      ({ token, effect: item, aura, radius: toSceneUnits(feet, scene), isReminder: true }));
  });
}

/** The creatures on a scene by actor uuid, each with its tokens. */
function creatures(scene) {
  const actors = new Map();
  for ( const token of scene.tokens ) {
    const actor = token.actor;
    if ( !CREATURES.has(actor?.type) ) continue;
    if ( !actors.has(actor.uuid) ) actors.set(actor.uuid, { actor, tokens: [] });
    actors.get(actor.uuid).tokens.push(token);
  }
  return actors;
}

/**
 * The effect copies each creature should have.
 * @returns {Map<string, Map<string, object>>}  Actor uuid to copy id to effect data.
 */
function chooseCopies(auras, actors) {
  const winners = new Map(); // actor uuid -> stack key -> candidate
  for ( const { token, effect, aura, radius, types } of auras ) {
    const data = copyOf(effect);
    const candidate = { data, uuid: effect.uuid, strength: strength(data.system.changes, evaluate) };
    let area = null; // worked out only once somebody is near enough for it to matter
    for ( const { actor, tokens } of actors.values() ) {
      if ( types && !types.includes(actor.system.details?.type?.value) ) continue;
      const isBearer = actor === token.actor;
      const reached = isBearer ? aura.self : tokens.some(other =>
        affectsSide(aura.targets, token.disposition, other.disposition) && isNear(token, other, radius)
          && other.testInsideRegion(area ??= areaOf(token, aura, radius)));
      if ( !reached ) continue;

      const key = stackKey(effect.name);
      if ( !isBearer && isAppliedByHand(actor, key) ) continue;
      if ( !winners.has(actor.uuid) ) winners.set(actor.uuid, new Map());
      const best = winners.get(actor.uuid);
      const mine = { ...candidate, native: isBearer && isNative(effect) };
      if ( isBearer ) mine.data = withoutIcon(data);
      const current = copyData(actor.effects.get(data._id) ?? {})?.from;
      if ( !best.has(key) || beats(mine, best.get(key), current) ) best.set(key, mine);
    }
  }

  const wanted = new Map();
  for ( const [uuid, best] of winners ) {
    // A bearer whose own effect won already has it.
    const copies = [...best.values()].filter(c => !c.native).map(c => [c.data._id, c.data]);
    wanted.set(uuid, new Map(copies));
  }
  return wanted;
}

/** Whether a creature has an aura's effect already, from a chat card or from dnd5e's own area. */
const isAppliedByHand = (actor, key) => actor.effects.some(e =>
  (e.type === "base") && !e.disabled && !copyData(e) && (stackKey(e.name) === key) && !auraFor(e));

/**
 * Whether a token could be in an aura at all, by the boxes around the two. It leaves a square to
 * spare: it only saves working out areas that reach nobody, and never decides who is in one.
 */
function isNear(token, other, radius) {
  const { distancePixels, size } = token.parent.dimensions;
  const reach = (radius * distancePixels) + size;
  const [a, b] = [token, other].map(({ _source: t }) => t);
  const [sizeA, sizeB] = [token.getSize(a), other.getSize(b)];
  return (b.x <= a.x + sizeA.width + reach) && (a.x <= b.x + sizeB.width + reach)
    && (b.y <= a.y + sizeA.height + reach) && (a.y <= b.y + sizeB.height + reach);
}

/**
 * The area an aura covers, as a throwaway Region document. Foundry's own rules then decide the
 * rest: elevation, scene levels, walls and doors.
 *
 * It's a true emanation, rounded at the corners, like the areas dnd5e places. Foundry goes by
 * the middle of each square a creature stands on, which comes to "more than half the square".
 *
 * Built fresh from the token's position every time, because a saved region follows its token a
 * moment later. Walls can only be worked out for the scene this client is looking at.
 */
function areaOf(token, aura, radius) {
  const Region = foundry.documents.RegionDocument.implementation;
  const area = new Region(areaData(token, aura, radius), { parent: token.parent });
  if ( aura.walls && token.parent.isView ) area.updateShapeConstraints();
  return area;
}

function areaData(token, aura, radius) {
  const { x, y, elevation, width, height, depth, shape, level } = token._source;
  const { distance, distancePixels } = token.parent.dimensions;
  return {
    name: MODULE_ID,
    shapes: [{
      type: "emanation",
      base: { type: "token", x, y, width, height, shape },
      radius: radius * distancePixels
    }],
    elevation: { bottom: elevation - radius, top: elevation + (depth * distance) + radius, topInclusive: true },
    levels: [level],
    restriction: { enabled: aura.walls, type: "move" }
  };
}

/**
 * The effect a creature in the aura gets: the same changes, with the bearer's numbers filled in.
 * "+ @abilities.cha.mod" has to mean the Paladin's Charisma, not the ally's.
 */
function copyOf(effect) {
  const { name, img, tint, description, statuses, system } = effect.toObject();
  const rollData = effect.parent.getRollData();
  const actor = effect.system.actor;
  // An effect applied from a chat card knows only the activity it came from.
  const item = effect.system.item?.uuid ?? system.origin?.item ?? system.origin?.activity?.split(".Activity.")[0] ?? null;
  const key = stackKey(name);
  const data = {
    name, img, tint, description,
    // dnd5e makes a rider status its own condition, which would stay behind when the copy goes.
    statuses: [...new Set([...statuses, ...(system.rider?.statuses ?? [])])],
    type: "base",
    transfer: false,
    system: {
      ...system,
      rider: { statuses: [] },
      changes: system.changes.map(change => {
        // A change the author marked as the target's own numbers is left for the target to resolve.
        if ( (typeof change.value !== "string") || (change.replacement === "target") ) return change;
        return { ...change, value: Roll.replaceFormulaData(change.value, rollData), replacement: "" };
      }),
      // Nothing narrower than the item: dnd5e would name that as the source, or the Paladin.
      origin: { ...system.origin, actor: actor.uuid, item, activity: null, effect: null }
    },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS
  };
  const sig = stableId(JSON.stringify(data));
  return { ...data, _id: stableId(key), sig, flags: { [MODULE_ID]: { copy: { from: effect.uuid, key, sig } } } };
}

/** The bearer's own copy. Its token needs no icon to say it stands in its own aura. */
function withoutIcon(data) {
  return { ...data, showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.NEVER };
}

/** Actors beyond the active scene that still hold a copy. */
function* strays(scene) {
  const holds = effects => effects?.some(e => copyData(e));
  for ( const actor of game.actors ) if ( holds(actor.effects) ) yield actor;
  for ( const other of game.scenes ) {
    if ( other === scene ) continue;
    for ( const token of other.tokens ) {
      // Read the stored data first: `token.actor` builds a whole actor, on every map in the world.
      if ( !token.actorLink && holds(token._source.delta?.effects) && token.actor ) yield token.actor;
    }
  }
}

/* -------------------------------------------- */
/*  Writing the difference                      */
/* -------------------------------------------- */

const effectOperations = (actor, wanted = new Map()) =>
  operations("ActiveEffect", actor, actor.effects.filter(copyData), e => copyData(e).sig, wanted);

/** Regions exist only to draw the auras set to show on the map; they decide nothing. */
function regionOperations(scene, auras) {
  const wanted = new Map(auras.map(({ token, effect, aura, radius, isSpell, isReminder }) => {
    const player = game.users.find(u => u.character && (u.character === token.actor));
    // Everyone sees a spell's area, as with dnd5e's own. A creature's trait would give it away.
    const isPublic = !isReminder && (isSpell || (token.disposition === DISPOSITION.FRIENDLY));
    const look = {
      name: effect.name,
      color: (aura.color ?? player?.color ?? game.user.color).css,
      visibility: isPublic ? CONST.REGION_VISIBILITY.ALWAYS : CONST.REGION_VISIBILITY.GAMEMASTER
    };
    const sig = stableId(JSON.stringify([look, radius, aura.walls]));
    const id = stableId(`${token.id}|${effect.uuid}`);
    return [id, {
      ...areaData(token, aura, radius), ...look, _id: id, sig,
      attachment: { token: token.id }, // Foundry moves it with the token from here on
      locked: true,
      flags: { [MODULE_ID]: { region: sig } }
    }];
  }));
  // Foundry deletes a deleted token's regions by itself; deleting them here too would fail.
  const existing = scene.regions.filter(r => regionSig(r) && !isOrphan(r));
  return operations("Region", scene, existing, regionSig, wanted);
}

const regionSig = region => region.flags?.[MODULE_ID]?.region;

const isOrphan = region => !region.parent.tokens.has(region._source.attachment.token);

/**
 * Take regions we are about to delete off their tokens, on this client only. Foundry deletes whatever
 * is still attached to a deleted token, which fails if ours is already on its way.
 */
function detach({ parent, ids }) {
  for ( const id of ids ) {
    const region = parent.regions.get(id);
    region.attachment.token?.attachments.regions.delete(region);
  }
}

/**
 * Delete drawn auras whose token is gone. Foundry leaves one behind when nobody was there to delete
 * it, or when it was still being created as its token went.
 */
async function clearOrphans() {
  try {
    if ( !game.user.isActiveGM || !(await lead.isMine()) ) return;
    const operations = game.scenes.map(scene => ({
      action: "delete", documentName: "Region", parent: scene, ...OWN,
      ids: scene.regions.filter(r => regionSig(r) && isOrphan(r)).map(r => r.id)
    })).filter(o => o.ids.length);
    if ( operations.length ) await foundry.documents.modifyBatch(operations);
  } catch ( err ) {
    console.error(`${MODULE_ID} | could not clear old aura areas`, err);
  }
}

/** The batch operations that turn `existing` documents into `wanted` ones. */
function operations(documentName, parent, existing, sigOf, wanted) {
  const { create, update, remove } = diff(existing.map(d => ({ id: d.id, sig: sigOf(d) })), wanted);
  const data = id => {
    const source = { ...wanted.get(id) };
    delete source.sig; // ours, not a field of the document
    return source;
  };
  const base = { documentName, parent, ...OWN };
  return [
    remove.length && { ...base, action: "delete", ids: remove },
    update.length && { ...base, action: "update", updates: update.map(data) },
    create.length && { ...base, action: "create", data: create.map(data), keepId: true }
  ].filter(Boolean);
}

/* -------------------------------------------- */
/*  What asks for a pass                        */
/* -------------------------------------------- */

/** Whether a token's update can't matter: it's on another scene, or it only turned on the spot. */
const isIdle = (token, changes) => (token.parent !== game.scenes.active)
  || Object.keys(changes).every(key => ["_id", "_stats", "rotation"].includes(key));

export function registerSyncHooks() {
  const channel = `module.${MODULE_ID}`;
  lead = new Lead(foundry.utils.randomID(), (message, receipt) => game.socket.emit(channel, message, {}, receipt));
  game.socket.on(channel, (message, userId) => (userId === game.user.id) && lead.receive(message));

  const sync = () => requestSync();
  const sweep = () => requestSync({ sweep: true });
  const ours = args => args.some(a => a?.[MODULE_ID] === true);

  for ( const name of ["Token", "ActiveEffect", "Item", "Wall"] ) {
    for ( const action of ["create", "update", "delete"] ) {
      Hooks.on(`${action}${name}`, (document, ...args) => {
        if ( ours(args) || ((name === "Item") && !document.actor) ) return;
        if ( (name === "Token") && (action === "update") && isIdle(document, args[0]) ) return;
        // A deleted token may leave a linked actor behind, still holding its copies.
        if ( (name === "Token") && (action === "delete") ) sweep();
        else sync();
      });
    }
  }
  Hooks.on("dnd5e.preCreateMeasuredTemplate", activity => replacesArea(activity) ? false : undefined);
  Hooks.on("updateActor", sync);
  Hooks.on("canvasReady", sync); // walls can only be read on the scene in view
  Hooks.on("updateScene", (_scene, changes) => ("active" in changes) ? sweep() : sync());
  Hooks.on("deleteScene", sweep);
  Hooks.on("userConnected", sweep); // the active Gamemaster may have changed
  sweep();
}
