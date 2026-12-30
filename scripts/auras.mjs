/**
 * Reading auras off actors: which effects are auras, whether they are running, and how far they
 * reach. Nothing here writes to the world.
 *
 * An aura is an ordinary active effect with `flags["sogrom-simple-auras"].aura`. Creatures in range
 * get a **copy** of it, marked with `flags["sogrom-simple-auras"].copy`.
 */

import { builtInAuras, usePresets } from "./builtin.mjs";
import { MODULE_ID } from "./config.mjs";
import { PRESETS, PRESETS_ONCE_APPLIED } from "./data/presets.mjs";
import { stackKey } from "./data/rules.mjs";

const { BooleanField, ColorField, StringField } = foundry.data.fields;

/** The settings on an effect's Aura tab, as stored in its flags. */
export class AuraConfig extends foundry.abstract.DataModel {
  static LOCALIZATION_PREFIXES = [`${MODULE_ID}.aura`];

  static defineSchema() {
    const targets = key => `${MODULE_ID}.aura.FIELDS.targets.${key}`;
    return {
      enabled: new BooleanField(),
      radius: new StringField({ required: true, blank: false, initial: "10" }),
      targets: new StringField({
        required: true, blank: false, initial: "allies",
        choices: { allies: targets("allies"), enemies: targets("enemies"), all: targets("all") }
      }),
      self: new BooleanField({ initial: true }),
      walls: new BooleanField({ initial: true }),
      conscious: new BooleanField({ initial: true }),
      always: new BooleanField(),
      show: new BooleanField(),
      color: new ColorField()
    };
  }
}

/* -------------------------------------------- */
/*  Which effects are auras                     */
/* -------------------------------------------- */

/** The copy marker `{from, key, sig}` on an effect an aura applied, or null. */
export const copyData = effect => effect.flags?.[MODULE_ID]?.copy ?? null;

/** The actor's own feature that an effect on it was applied from, or null. */
function appliedFrom(effect) {
  const itemUuid = effect.system._source.origin?.activity?.split(".Activity.")[0];
  if ( !itemUuid?.startsWith(`${effect.parent.uuid}.Item.`) ) return null;
  return effect.parent.items.get(itemUuid.split(".").at(-1)) ?? null;
}

/** The aura settings built in for the feature this effect belongs to, if any. */
export function presetFor(effect) {
  const { parent } = effect;
  let preset = null;
  // `identifier` on the item, not its system data: older content leaves that blank there, and
  // dnd5e goes by the name.
  if ( parent?.documentName === "Actor" ) preset = PRESETS_ONCE_APPLIED[appliedFrom(effect)?.identifier];
  // A feature's first effect is the aura; anything a GM added after it is their own business.
  else if ( parent?.effects?.contents[0]?.id === effect.id ) preset = PRESETS[parent.identifier];
  return (preset && usePresets()) ? preset : null;
}

/**
 * The aura settings of an effect, whether or not it is switched on: its own, else built in, else
 * the defaults.
 * @param {ActiveEffect} effect
 * @returns {AuraConfig}
 */
export function auraConfig(effect) {
  return new AuraConfig({ ...presetFor(effect), ...effect.flags?.[MODULE_ID]?.aura });
}

/**
 * The aura an effect carries, or null when it isn't one.
 *
 * Runs for every effect on every actor's data preparation, so the common "no" comes first.
 * @param {ActiveEffect} effect
 * @returns {AuraConfig|null}
 */
export function auraFor(effect) {
  if ( effect.type !== "base" ) return null;
  if ( !effect.flags?.[MODULE_ID]?.aura && !presetFor(effect) ) return null;
  if ( copyData(effect) || appliedByOther(effect) ) return null;
  const aura = auraConfig(effect);
  return aura.enabled ? aura : null;
}

/**
 * Whether somebody else's feature or spell put this effect on its actor. If an aura spell is
 * applied to three allies by hand, only the caster's copy radiates.
 */
function appliedByOther(effect) {
  const actor = effect.parent;
  if ( actor?.documentName !== "Actor" ) return false;
  const origin = effect.system._source.origin ?? {};
  const source = origin.actor ?? origin.item ?? origin.activity ?? origin.effect;
  if ( !source || source.startsWith(".") || source.startsWith("Compendium.") ) return false;
  return (source !== actor.uuid) && !source.startsWith(`${actor.uuid}.`);
}

/* -------------------------------------------- */
/*  Which auras are running                     */
/* -------------------------------------------- */

/** Dead creatures aren't Incapacitated in dnd5e, but their auras stop all the same. */
export const isDown = actor => actor.statuses.has("incapacitated") || actor.statuses.has("dead");

/** Set while asking whether an aura runs, so that {@link isMuted} stays out of the answer. */
let ignoreMuting = false;

/**
 * Every aura an actor gives off right now.
 * @param {Actor} actor
 * @yields {{effect: ActiveEffect, aura: AuraConfig, isSpell?: boolean, types?: string[]}}
 */
export function* runningAuras(actor) {
  for ( const effect of actor.effects ) yield* running(actor, effect);
  for ( const item of actor.items ) for ( const effect of item.effects ) yield* running(actor, effect);
  for ( const { effect, settings, isSpell, types } of builtInAuras(actor) ) {
    const aura = new AuraConfig(settings);
    if ( !aura.conscious || !isDown(actor) ) yield { effect, aura, isSpell, types };
  }
}

function* running(actor, effect) {
  const aura = auraFor(effect);
  if ( !aura || (aura.conscious && isDown(actor)) ) return;
  if ( !isNative(effect) && !aura.always ) return;
  ignoreMuting = true;
  try {
    if ( !effect.active ) return;
  } finally {
    ignoreMuting = false;
  }
  yield { effect, aura };
}

/** Whether Foundry applies this effect to its bearer by itself, without a copy. */
export const isNative = effect => effect.transfer
  || ((effect.parent?.documentName === "Actor") && (effect.parent.effects.get(effect.id) === effect));

/**
 * Whether the bearer's own effect should do nothing for the bearer: the aura skips its bearer, has
 * switched off, or the bearer stands in a stronger one.
 *
 * The bearer otherwise keeps the plain effect, not a copy, so a Paladin's saves are right on the
 * sheet even with no token on the map and no Gamemaster online.
 */
function isMuted(effect) {
  const aura = auraFor(effect);
  const actor = aura && effect.system.actor;
  if ( !actor ) return false;
  if ( !aura.self || (aura.conscious && isDown(actor)) ) return true;
  const key = stackKey(effect.name);
  return actor.effects.some(e => !e.disabled && (copyData(e)?.key === key));
}

/**
 * Teach dnd5e's ordinary effects about muting, through the system's own suppression getter.
 * `undefined` leaves the decision to Foundry.
 */
export function extendEffectModel() {
  const models = CONFIG.ActiveEffect.dataModels;
  models.base = class AuraEffectData extends models.base {
    get isSuppressed() {
      // An effect's conditions are about whoever receives it, so they can't stop the aura itself.
      if ( ignoreMuting ) return undefined;
      return super.isSuppressed || isMuted(this.parent) || undefined;
    }
  };
}

/* -------------------------------------------- */
/*  Numbers                                     */
/* -------------------------------------------- */

/** A formula's value, or 0 when it isn't a plain number. */
export function evaluate(value) {
  try {
    return dnd5e.utils.simplifyBonus(value, {}, { strict: true }) || 0;
  } catch {
    return 0; // a word such as "frightened"
  }
}

/** An aura's radius in the scene's units. */
export function radiusOf(effect, aura, scene) {
  const formula = Roll.replaceFormulaData(aura.radius, effect.parent.getRollData(), { missing: "0" });
  return toSceneUnits(Math.max(0, evaluate(formula)), scene);
}

/** A distance in feet as the scene measures it, and no further than the scene is wide. */
export function toSceneUnits(feet, scene) {
  const { width, height, distancePixels } = scene.dimensions;
  return Math.min(convert(feet, scene.grid.units), Math.hypot(width, height) / distancePixels);
}

function convert(feet, units) {
  if ( !(units in CONFIG.DND5E.movementUnits) ) return feet;
  return dnd5e.utils.convertLength(feet, "ft", { to: units, strict: false, legacy: false }).value;
}
