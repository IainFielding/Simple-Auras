/**
 * Auras that work without any setup and have no effect of their own on their bearer: spells, for as
 * long as their caster concentrates, and features whose effect isn't applied to anyone by itself.
 *
 * The effect to share is put together in memory from what the item ships with. It is never saved.
 */

import { MODULE_ID, SETTINGS } from "./config.mjs";
import { FEATURES, REMINDERS, SPELLS } from "./data/presets.mjs";

let presetsOn = null;

/** Whether built-in auras are on. Read once: it's asked for constantly, and changing it reloads. */
export const usePresets = () => presetsOn ??= game.settings.get(MODULE_ID, SETTINGS.presets);

/** Effects that areas refer to in compendiums, by uuid; null for one that can't be found. */
const loaded = new Map();

/* -------------------------------------------- */
/*  What an item ships with                     */
/* -------------------------------------------- */

/** Whether an activity's area surrounds its user and moves with them. */
function isEmanation(activity) {
  const template = activity.target?.template;
  return !template?.stationary && (CONFIG.DND5E.areaTargetTypes[template?.type]?.template === "emanation");
}

const activities = item => item.system.activities?.contents ?? [];

/** The uuids of the effects dnd5e would apply inside an activity's area. */
function areaEffects(activity) {
  if ( !isEmanation(activity) ) return [];
  return (activity.applicableBehaviors ?? [])
    // An area for some creature types or sizes only is left to dnd5e.
    .filter(b => (b.type === "applyActiveEffect") && !b.config.sizes.size && !b.config.types.size)
    .flatMap(b => [...b.config.effects]);
}

const sharedEffects = item => activities(item).flatMap(areaEffects);

const ownEffect = item => item.effects.find(e => !e.transfer && (e.type === "base") && e.system.changes.length);

/** The data of the effects to share. */
function sources(item, preset) {
  if ( preset.changes ) return [{ system: { changes: preset.changes } }];
  const own = ownEffect(item);
  const effects = own ? [own] : sharedEffects(item).map(uuid => loaded.get(uuid) ?? null).filter(Boolean);
  if ( effects.length ) return effects.map(e => e.toObject());
  return preset.fallback ? [{ system: { changes: preset.fallback } }] : [];
}

/* -------------------------------------------- */
/*  Which items are auras                       */
/* -------------------------------------------- */

/**
 * The built-in aura of an item, or null. Once someone has set up an aura on the item themselves,
 * theirs is the one that counts.
 * @param {Item} item
 * @param {boolean} isFocus  Whether the item is, or would be, concentrated on.
 */
function presetOf(item, isFocus) {
  const listed = isFocus ? SPELLS[item.identifier] : (item.type === "feat") && FEATURES[item.identifier];
  // Any other spell whose area carries an effect is an aura too.
  if ( !listed && !(isFocus && sharedEffects(item).length) ) return null;
  if ( item.effects.some(e => e.flags[MODULE_ID]?.aura) ) return null;
  const preset = listed || {};
  if ( preset.needsArea && !activities(item).some(a => (a.type === "utility") && isEmanation(a)) ) return null;
  const hasSource = preset.changes || preset.fallback || ownEffect(item) || sharedEffects(item).length;
  return hasSource ? preset : null;
}

/** The items that make an actor give off a built-in aura now. */
function* sourcesOf(actor) {
  if ( !usePresets() ) return;
  for ( const focus of actor.concentration.effects ) {
    const { id, data } = focus.getFlag("dnd5e", "item") ?? {};
    // A scroll is gone by the time its spell runs; dnd5e keeps a record of it.
    const item = actor.items.get(id) ?? (data ? new Item.implementation(data, { parent: actor }) : null);
    const preset = item && presetOf(item, true);
    if ( preset ) yield { item, preset, id: focus.id, isSpell: true };
  }
  for ( const item of actor.items ) {
    const preset = (item.type === "feat") && presetOf(item, false);
    if ( preset ) yield { item, preset, id: item.id, isSpell: false };
  }
}

/** Whether an effect belongs to an item that is an aura already, without that effect's say. */
export function hasBuiltIn(effect) {
  const item = effect.parent;
  return (item?.documentName === "Item") && usePresets()
    && !!(presetOf(item, false) || (item.system.properties?.has("concentration") && presetOf(item, true)));
}

/**
 * Whether using this activity starts a built-in aura, so dnd5e shouldn't place an area as well. Its
 * own would be applied on top, can reach the wrong side, and stays after the spell ends.
 */
export function replacesArea(activity) {
  const { item } = activity;
  if ( !item || !canvas.scene?.active || !usePresets() || !isEmanation(activity) ) return false;
  const isFocus = activity.duration.concentration && !dnd5e.settings.disableConcentration;
  return !!((isFocus && presetOf(item, true)) || presetOf(item, false));
}

/* -------------------------------------------- */
/*  The auras                                   */
/* -------------------------------------------- */

const feetOf = ({ size, units }) => dnd5e.utils.convertLength(Number(size) || 0, units || "ft",
  { to: "ft", strict: false, legacy: false }).value;

/** The settings an item implies, for whatever its preset leaves out. */
function impliedSettings(item, isSpell) {
  const all = activities(item).filter(isEmanation);
  const activity = all.find(a => areaEffects(a).length) ?? all[0];
  const { template, affects } = activity?.target ?? {};
  const feet = template && feetOf(template);
  const targets = { ally: "allies", enemy: "enemies" }[affects?.type] ?? "all";
  return { enabled: true, targets, self: targets !== "enemies", show: isSpell, ...(feet ? { radius: String(feet) } : {}) };
}

/**
 * The built-in auras an actor gives off.
 * @param {Actor} actor
 * @yields {{effect: ActiveEffect, settings: object, isSpell: boolean, types?: string[]}}
 */
export function* builtInAuras(actor) {
  for ( const { item, preset, id, isSpell } of sourcesOf(actor) ) {
    const settings = { ...impliedSettings(item, isSpell), ...preset.aura };
    for ( const [i, source] of sources(item, preset).entries() ) {
      const { name = item.name, img = item.img, tint, description, statuses, system } = foundry.utils.deepClone(source);
      const effect = new ActiveEffect.implementation({
        _id: id, type: "base", name, img, tint, description,
        transfer: false, // or it would count as something the bearer already has
        statuses: preset.dropStatuses ? [] : statuses,
        system: { ...system, origin: { actor: actor.uuid, item: actor.items.has(item.id) ? item.uuid : null } }
      }, { parent: actor });
      // One area is enough, however many effects it has.
      yield { effect, settings: { ...settings, show: settings.show && !i }, isSpell, types: preset.types };
    }
  }
}

const ROUND = new Set(["radius", "circle", "sphere"]);

/**
 * The areas around a monster that the Gamemaster may want to see.
 * @param {Actor} actor
 * @yields {{item: Item, feet: number}}
 */
export function* reminderAreas(actor) {
  if ( actor.type !== "npc" ) return;
  for ( const item of actor.items ) {
    const reach = (item.type === "feat") && REMINDERS[item.identifier];
    if ( !reach || (usePresets() && presetOf(item, false)) ) continue;
    const templates = activities(item).map(a => a.target?.template).filter(t => t?.type);
    // Another book's version may be a cone, which isn't around the monster at all.
    if ( templates.some(t => !ROUND.has(t.type)) ) continue;
    yield { item, feet: (templates[0] && feetOf(templates[0])) || reach };
  }
}

/** Fetch the effects a scene's built-in auras refer to. Nearly always there is nothing to fetch. */
export async function loadBuiltIns(scene) {
  const missing = new Set();
  for ( const { actor } of scene.tokens ) {
    if ( !actor ) continue;
    for ( const { item } of sourcesOf(actor) ) {
      for ( const uuid of sharedEffects(item) ) if ( !loaded.has(uuid) ) missing.add(uuid);
    }
  }
  if ( !missing.size ) return;
  await Promise.all([...missing].map(async uuid => loaded.set(uuid, await fromUuid(uuid).catch(() => null))));
}
