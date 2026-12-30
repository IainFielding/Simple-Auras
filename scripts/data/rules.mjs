/**
 * The rules of an aura, as pure functions: who counts as an ally, which of several auras wins, and
 * what has to change to get from what a creature has to what it should have.
 *
 * Nothing here touches a Foundry document, so all of it is unit tested under Node.
 */

/** Foundry's token dispositions, duplicated so this file does not need `CONST` under Node. */
export const DISPOSITION = Object.freeze({ SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 });

/**
 * Whether a creature is on a side the aura affects.
 *
 * Neutral creatures are allies of each other and enemies of nobody. A secret disposition matches
 * neither side: applying the aura would tell the table which side the creature is on.
 * @param {"allies"|"enemies"|"all"} targets
 * @param {number} bearer  The bearer's disposition.
 * @param {number} other   The other creature's disposition.
 * @returns {boolean}
 */
export function affectsSide(targets, bearer, other) {
  if ( targets === "all" ) return true;
  if ( (bearer === DISPOSITION.SECRET) || (other === DISPOSITION.SECRET) ) return false;
  if ( targets === "allies" ) return bearer === other;
  return (bearer * other) === -1;
}

/** Auras with the same key don't stack: the D&D rule for effects that share a name. */
export function stackKey(name) {
  return String(name ?? "").trim().toLowerCase();
}

/**
 * How strong an aura is, to choose between two that don't stack: the total size of its numeric
 * changes. A penalty counts by size, so -3 beats -1. Changes that aren't numbers count for nothing.
 * @param {{value: *}[]} changes
 * @param {(value: *) => number} evaluate  Turns a change's value into a number, or 0.
 * @returns {number}
 */
export function strength(changes, evaluate) {
  return changes.reduce((sum, change) => sum + Math.abs(evaluate(change.value) || 0), 0);
}

/**
 * Whether `a` should win over `b`. The stronger wins. On a tie, the bearer's own effect wins, then
 * the aura already applied, so nothing flips back and forth; the uuid settles the rest.
 * @param {{strength: number, native?: boolean, uuid: string}} a
 * @param {{strength: number, native?: boolean, uuid: string}} b
 * @param {string} [current]  The uuid of the aura applied now.
 * @returns {boolean}
 */
export function beats(a, b, current) {
  if ( a.strength !== b.strength ) return a.strength > b.strength;
  if ( !!a.native !== !!b.native ) return !!a.native;
  if ( (a.uuid === current) !== (b.uuid === current) ) return a.uuid === current;
  return a.uuid < b.uuid;
}

/**
 * Compare what is there with what should be there.
 * @template T
 * @param {{id: string, sig: string}[]} existing
 * @param {Map<string, T & {sig: string}>} wanted  By id.
 * @returns {{create: string[], update: string[], remove: string[]}}  Ids.
 */
export function diff(existing, wanted) {
  const found = new Map(existing.map(e => [e.id, e.sig]));
  const ids = [...wanted.keys()];
  return {
    create: ids.filter(id => !found.has(id)),
    update: ids.filter(id => found.has(id) && (found.get(id) !== wanted.get(id).sig)),
    remove: [...found.keys()].filter(id => !wanted.has(id))
  };
}

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * A 16-character document id that is always the same for the same text.
 *
 * Aura copies and map regions get their id from what they are, so one creature can never hold two
 * copies of one aura, even if the same Gamemaster is logged in twice.
 * @param {string} text
 * @returns {string}
 */
export function stableId(text) {
  let id = "";
  for ( let seed = 1; seed <= 4; seed++ ) {
    let hash = Math.imul(seed, 0x9E3779B1) >>> 0;
    for ( let i = 0; i < text.length; i++ ) {
      hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
      hash ^= hash >>> 15;
    }
    hash >>>= 0;
    for ( let i = 0; i < 4; i++ ) {
      id += ID_CHARS[hash % 62];
      hash = Math.floor(hash / 62);
    }
  }
  return id;
}
