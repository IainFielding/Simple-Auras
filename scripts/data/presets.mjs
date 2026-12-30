/**
 * Features recognised as auras without any setup, by their dnd5e item identifier.
 *
 * Only auras that are a plain "while in range, you have this" belong here. The Oath of Glory's Aura
 * of Alacrity is left out on purpose: its bonus lasts until the end of the ally's next turn, not
 * for as long as they stand in the aura.
 */

/**
 * Every Paladin aura shares the reach of Aura of Protection: 10 feet, or the class's scale value,
 * which the 2014 Paladin has under another name.
 * `max` also covers a creature that has the feature without having the class.
 */
const PALADIN = Object.freeze({
  enabled: true,
  radius: "max(10, @scale.paladin.aura, @scale.paladin.aura-radius)",
  targets: "allies",
  self: true,
  walls: true,
  conscious: true,
  // The Player's Handbook ships some of these effects as "apply when used"; the rules say always on.
  always: true
});

export const PRESETS = Object.freeze({
  "aura-of-protection": PALADIN,
  "aura-of-courage": PALADIN,
  "aura-of-devotion": PALADIN,
  "aura-of-warding": PALADIN,
  "aura-of-the-sentinel": PALADIN, // Oath of the Watchers
  "smite-of-protection": PALADIN // its effect starts disabled: an aura while someone has it switched on
});

const immuneTo = condition => [{ key: "system.traits.ci.value", type: "add", value: condition }];

/** What these auras give, for versions whose effect is empty, as on dnd5e's own premade Paladin. */
export const MISSING_CHANGES = Object.freeze({
  "aura-of-courage": immuneTo("frightened"),
  "aura-of-devotion": immuneTo("charmed")
});

/**
 * Features with several effects of which the player applies one to themselves. That one is the aura;
 * the feature's own effects are only the choices.
 */
export const PRESETS_ONCE_APPLIED = Object.freeze({
  "aura-of-elemental-shielding": Object.freeze({ ...PALADIN, always: false }) // Oath of the Noble Genies
});

/*
 * The two lists below are auras with no effect on their bearer to start from (see `builtin.mjs`). By
 * default they share the item's own effect, else the one its area applies, and take their radius and
 * targets from its area too.
 *
 *   aura          settings that differ from what the item says
 *   changes       share these changes instead of anything the item has
 *   fallback      share these changes when the item has nothing
 *   dropStatuses  leave out the effect's conditions
 *   needsArea     only the version of the item with a plain area; others share the name, not the rule
 *   types         only creatures of these types
 */

const ALLIES = Object.freeze({ targets: "allies" });

/**
 * Spells that are auras while their caster concentrates on them. A spell whose area applies an
 * effect needs no entry, unless that area gets something wrong.
 */
export const SPELLS = Object.freeze({
  "aura-of-evasion": { aura: ALLIES },
  "aura-of-life": { aura: ALLIES }, // the premade characters' own version has no area effect
  // Healing is one creature at a time, on the caster's turn. This only shows who is in reach.
  "aura-of-vitality": { aura: ALLIES, changes: [] },
  "holy-aura": { aura: ALLIES },
  "pass-without-trace": {
    aura: { ...ALLIES, radius: "30" },
    fallback: [{ key: "system.skills.ste.bonuses.check", type: "add", value: "10" }]
  },
  // Its area slows allies and the caster too. The damage is left to the spell's own save.
  "spirit-guardians": {
    aura: { radius: "15", targets: "enemies", self: false },
    changes: [{ key: "system.attributes.movement.multiplier", type: "multiply", value: "0.5" }]
  },
  "tranquility": { aura: { ...ALLIES, radius: "60" } } // World of Warcraft
});

const advantageOn = (...rolls) => rolls.map(key => ({ key, type: "dnd5e.advantage", value: "1" }));

/** Features that are always auras. */
export const FEATURES = Object.freeze({
  "aura-of-authority": { aura: ALLIES, changes: advantageOn("attack", "save") },
  // Its effect makes creatures immune to Charmed and Frightened, and also marks them as both.
  "aura-of-bravery": { aura: ALLIES, dropStatuses: true },
  "aura-of-deathly-endurance": { aura: { radius: PALADIN.radius, targets: "allies" } }, // World of Warcraft
  "aura-of-dread": { aura: { targets: "enemies", self: false }, needsArea: true },
  "aura-of-loyalty": { aura: ALLIES, types: ["beast"], needsArea: true },
  "inspiring-presence": { aura: { ...ALLIES, self: false }, changes: advantageOn("attack"), needsArea: true },
  "marshal-undead": {
    aura: { ...ALLIES, self: false }, changes: advantageOn("attack", "save"), types: ["undead"], needsArea: true
  }
});

/**
 * Monster traits that reach the creatures around them but have no effect to share: a save or damage
 * at the start or end of a turn, or a rule to remember. The Gamemaster can have their areas drawn.
 * The number is the reach in feet, for versions of the trait that don't say.
 */
export const REMINDERS = Object.freeze({
  "aberrant-form": 5,
  "aberrant-ground": 10,
  "anti-spell-field": 10,
  "aura-of-annihilation": 30,
  "aura-of-death": 5,
  "aura-of-desecration": 20,
  "aura-of-dread": 30,
  "aura-of-violence": 30,
  "bolster-inventions": 5,
  "cacophony-of-minds": 30,
  "consecrated-aura": 5,
  "culling-aura": 30,
  "death-gaze": 30,
  "deathly-stench": 10,
  "fear-aura": 20,
  "festering-aura": 5,
  "fetid-aura": 10,
  "fire-aura": 5,
  "flame-aura": 5,
  "flames": 5,
  "frightened-emanation": 30,
  "gibbering": 20,
  "guarded-area": 10,
  "heat-aura": 5,
  "horrific-appearance": 30,
  "impossible-geometry": 10,
  "irrepressible-dance": 10,
  "life-suppression": 60,
  "lordly-presence": 30,
  "magic-resistance-aura": 10,
  "marshal-undead": 60,
  "mucus-cloud": 5,
  "negative-energy-aura": 30,
  "pack-damage": 10,
  "petrifying-gaze": 30,
  "possessive-aura": 5,
  "reeking-corpse": 20,
  "sickening-vapors": 5,
  "spirit-guardians": 30,
  "stench": 5,
  "stony-lethargy": 10,
  "swarm-aura": 10,
  "terrifying-aura": 15,
  "threatening-presence": 5,
  "turn-defiance": 30,
  "turn-resistance-aura": 30,
  "unnerving-gaze": 30,
  "unnerving-mask": 30,
  "vile-appearance": 30,
  "viral-aura": 10,
  "virulent-breath": 5,
  "weight-of-sorrow": 5,
  "whispering-aura": 5,
  "whispers-of-the-void": 10,
  "words-of-reason": 10
});
