/**
 * What an effect does, read from its changes, for auras whose effect ships without a description.
 *
 * Pure, so it is unit tested. `auras.mjs` puts the result into words.
 */

const ABILITIES = 6;

/** The changes understood here: a pattern for the key, the change's type, and what it says. */
const RULES = [
  [/^system\.traits\.ci\.value$/, "add", ({ value }) => ["conditionImmunity", value]],
  [/^system\.traits\.di\.value$/, "add", ({ value }) => ["damageImmunity", value]],
  [/^system\.traits\.dr\.value$/, "add", ({ value }) => ["resistance", value]],
  [/^system\.(?:bonuses\.abilities\.save|rolls\.ability\.save\.bonus)$/, "add", (_, n) => (n > 0) && ["saveBonus", n]],
  [/^system\.skills\.(\w+)\.bonuses\.check$/, "add", (_, n, skill) => (n > 0) && [`skillBonus.${skill}`, n]],
  [/^system\.abilities\.(\w+)\.save\.roll\.mode$/, "add", (_, n, ability) => (n === 1) && ["saveAdvantage", ability]],
  [/^(save|attack)$/, "dnd5e.advantage", (_, n, roll) => (n === 1) && [`${roll}Advantage`, "all"]],
  [/^system\.attributes\.movement\.multiplier$/, "multiply", (_, n) => (n === 0.5) && ["halfSpeed", "all"]]
];

/**
 * What an effect does, one entry per sentence. Empty when any part of it isn't understood: half a
 * description would mislead more than none.
 * @param {{key: string, type: string, value: *}[]} changes  With the bearer's numbers filled in.
 * @param {Iterable<string>} statuses
 * @param {(value: *) => number} evaluate  Turns a change's value into a number, or 0.
 * @returns {Map<string, (string|number)[]>}  Kind of benefit to what it covers.
 */
export function benefits(changes, statuses, evaluate) {
  const found = new Map();
  const add = (kind, value) => found.set(kind, [...(found.get(kind) ?? []), value]);
  for ( const change of changes ) {
    let said = null;
    for ( const [pattern, type, read] of RULES ) {
      const match = (change.type === type) && pattern.exec(change.key);
      if ( match ) said = read(change, evaluate(change.value), match[1]);
    }
    if ( !said ) return new Map();
    add(...said);
  }
  for ( const status of statuses ) add(...((status === "coverHalf") ? ["halfCover", "all"] : ["condition", status]));
  const saves = found.get("saveAdvantage");
  if ( saves && (saves.includes("all") || (new Set(saves).size === ABILITIES)) ) found.set("saveAdvantage", ["all"]);
  return found;
}
