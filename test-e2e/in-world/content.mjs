/**
 * Auras from published modules, taken from their own compendiums as a player would.
 *
 * Paladin features have to work untouched. Spells and the like only need "Share as an Aura".
 * Content from a module that isn't active is skipped, and the runner says so.
 */

import { copies, runSuites, sleep } from "./harness.mjs";
import { GRID, MODULE, PREFIX, SCENE, place } from "./provision.mjs";

const PHB = "Compendium.dnd-players-handbook.classes.Item.";
const SRD = "Compendium.dnd5e.classes24.Item.";
const TCOE = "Compendium.dnd-tashas-cauldron.tcoe-character-options.Item.";
const EQ = "Compendium.sogrom-everquest-5e.classes.Item.";

const PALADIN_24 = `${SRD}phbpdnPaladin000`;
const PALADIN_14 = "Compendium.dnd5e.classes.Item.gZiUvbXWLs0pOp0c";

const immune = condition => a => a.system.traits.ci.value.has(condition);
const resists = (...types) => a => types.every(type => a.system.traits.dr.value.has(type));
const saves = total => a => dnd5e.utils.simplifyBonus(a.system.rolls?.ability?.save?.bonus
  ?? a.system.bonuses?.abilities?.save ?? 0, a.getRollData()) === total;

/**
 * [name, feature, class, what an ally in range has, options]. A Paladin of level 18 reaches 30 feet.
 * `apply` is the effect the player applies from the chat card first.
 */
const PALADINS = [
  ["SRD Protection", `${SRD}phbpdnProtection`, PALADIN_24, saves(4)],
  ["SRD Courage", `${SRD}phbpdnCourageAur`, PALADIN_24, immune("frightened")],
  ["SRD Devotion", `${SRD}phbpdnDevotionAu`, PALADIN_24, immune("charmed")],
  ["PHB Protection", `${PHB}phbpdnProtection`, `${PHB}phbpdnPaladin000`, saves(4)],
  ["PHB Courage", `${PHB}phbpdnCourageAur`, `${PHB}phbpdnPaladin000`, immune("frightened")],
  ["PHB Devotion", `${PHB}phbpdnDevotionAu`, `${PHB}phbpdnPaladin000`, immune("charmed")],
  ["PHB Warding", `${PHB}phbpdnWardingAur`, `${PHB}phbpdnPaladin000`, resists("necrotic", "psychic", "radiant")],
  ["Faerun Elemental Shielding", "Compendium.dnd-heroes-faerun.options.Item.hofOngAuraofElem", PALADIN_24,
    a => resists("fire")(a) && !resists("cold")(a), { apply: "Fire Shielding" }],
  ["Tasha's Sentinel (2014)", `${TCOE}tcoewatAuraOfThe`, PALADIN_14, a => has(a, "Alertness") && (a.system.attributes.init.total === 6)],
  ["EverQuest Protection", `${EQ}eqdV6UWqH86EePlS`, `${EQ}eq4FB4jHt89jJpZV`, saves(1), { reach: 10 }],
  ["EverQuest Courage", `${EQ}eqIkyIDM7YMRv0EZ`, `${EQ}eq4FB4jHt89jJpZV`, immune("frightened"), { reach: 10 }]
];

/** Published without anything to share, or with a rule that isn't "while you stand in it". */
const NOT_AUTOMATIC = [
  ["PHB Alacrity", `${PHB}phbpdnAlacrityAu`],
  ["Tasha's Alacrity", `${TCOE}tcoegloAuraOfAla`]
];

/** [name, spell, effect to share, radius, what an ally in range has] */
const SPELLS = [
  ["SRD Pass without Trace", "Compendium.dnd5e.spells24.Item.phbsplPasswithou", "Concealed", "30",
    a => a.system.skills.ste.total >= 10],
  ["SRD Holy Aura", "Compendium.dnd5e.spells24.Item.phbsplHolyAura00", "Holy Protection", "30",
    a => has(a, "Holy Protection") && (copies(a)[0].changes.length === 6)],
  ["Arcana Unleashed Aura of Evasion", "Compendium.dnd-arcana-unleashed.spells.Item.aunAuraofEvasiIJ", "Aura", "30", a => has(a, "Aura")]
];

const slowed = a => a.system.attributes.movement.speeds.walk === 15;
const stealthy = a => a.system.skills.ste.total === 10;
const advantage = a => a.system.abilities.dex.save.roll.mode === 1;
const S24 = "Compendium.dnd5e.spells24";
const S14 = "Compendium.dnd5e.spells";
const PHB_SPELLS = "Compendium.dnd-players-handbook.spells";
const AKRA = "Compendium.dnd5e.actors24.Actor.AkraLv1100000000";

/** [name, pack or actor to find the spell in, spell, what a creature in range has, options]: cast it and nothing else. */
const READY_SPELLS = [
  ["SRD Spirit Guardians", S24, "Spirit Guardians", slowed, { enemy: true, reach: 15 }],
  ["2014 Spirit Guardians", S14, "Spirit Guardians", slowed, { enemy: true, reach: 15 }],
  ["PHB Spirit Guardians", PHB_SPELLS, "Spirit Guardians", slowed, { enemy: true, reach: 15 }],
  ["Akra's Spirit Guardians", AKRA, "Spirit Guardians", slowed, { enemy: true, reach: 15 }],
  ["SRD Aura of Life", S24, "Aura of Life", resists("necrotic")],
  ["PHB Aura of Life", PHB_SPELLS, "Aura of Life", resists("necrotic")],
  ["Akra's Aura of Life", AKRA, "Aura of Life", resists("necrotic")],
  ["PHB Aura of Purity", PHB_SPELLS, "Aura of Purity", resists("poison")],
  ["PHB Aura of Vitality", PHB_SPELLS, "Aura of Vitality", a => has(a, "Aura of Vitality")],
  ["PHB Circle of Power", PHB_SPELLS, "Circle of Power", a => has(a, "Circle's Power") || has(a, "Circle\u2019s Power")],
  ["PHB Crusader's Mantle", PHB_SPELLS, "Crusader's Mantle", a => /1d4\[radiant\]/i.test(JSON.stringify(a.system.bonuses?.mwak ?? "")
    + JSON.stringify(copies(a).flatMap(e => e.system.changes)))],
  ["Faerun Mooncloak", "Compendium.dnd-heroes-faerun.options", "Alustriel's Mooncloak",
    a => resists("cold", "lightning", "radiant")(a) && a.statuses.has("coverHalf"), { reach: 20 }],
  ["SRD Pass without Trace", S24, "Pass without Trace", stealthy],
  ["2014 Pass without Trace", S14, "Pass without Trace", stealthy],
  ["SRD Holy Aura", S24, "Holy Aura", advantage],
  ["2014 Holy Aura", S14, "Holy Aura", advantage],
  ["Arcana Unleashed Aura of Evasion", "Compendium.dnd-arcana-unleashed.spells", "Aura of Evasion", advantage],
  ["Warcraft Tranquility", "Compendium.dnd-world-warcraft.spells", "Tranquility", resists("bludgeoning", "piercing", "slashing"), { reach: 60 }]
];

/** [name, pack or actor, feature, what an ally in range has, options]: always on. */
const FEATURES = [
  ["Warcraft Deathly Endurance", "Compendium.dnd-world-warcraft.classes", "Aura of Deathly Endurance",
    resists("cold", "necrotic", "psychic"), { paladin: true }],
  ["Hobgoblin Captain's Aura of Authority", "Compendium.dnd5e.actors24.Actor.mmHobgoblinCapta", "Aura of Authority",
    a => has(a, "Aura of Authority"), { reach: 10 }],
  ["Hobgoblin Warlord's Aura of Authority", "Compendium.dnd-monster-manual.actors.Actor.mmHobgoblinWarlo", "Aura of Authority",
    a => has(a, "Aura of Authority")],
  ["Questing Knight's Aura of Bravery", "Compendium.dnd-monster-manual.actors.Actor.mmQuestingKnight", "Aura of Bravery",
    a => immune("charmed")(a) && immune("frightened")(a) && !a.statuses.has("charmed") && !a.statuses.has("frightened")]
];

const MM = "Compendium.dnd-monster-manual.actors.Actor.";
const AIF = "Compendium.dnd-adventures-faerun.actors.Actor.";
const WOW = "Compendium.dnd-world-warcraft.actors.Actor.";
const SRD_NPC = "Compendium.dnd5e.actors24.Actor.";

const rolls = (...keys) => a => keys.every(key => copies(a).some(e => e.system.changes.some(c => (c.key === key) && (c.value === "1"))));

/** [name, monster, its aura, what a creature in range has, options]: drop the monster on the map and nothing else. */
const MONSTERS = [
  ["Death Knight's Marshal Undead", `${MM}mmDeathKnight000`, "Marshal Undead", rolls("attack", "save"), { reach: 60, type: "undead" }],
  ["Necromancer Archmage's Marshal Undead", "Compendium.dnd-arcana-unleashed.actors.Actor.aunNecromancerAr", "Marshal Undead",
    rolls("attack", "save"), { reach: 60, type: "undead" }],
  ["Queen Forfallen's Inspiring Presence", `${AIF}aifQueenForfalle`, "Inspiring Presence", rolls("attack")],
  ["Zhentilar Paladin's Aura of Dread", `${AIF}aifZhentilarPala`, "Aura of Dread", slowed, { reach: 10, enemy: true }],
  ["Houndmaster Loksey's Aura of Loyalty", `${WOW}wowHoundmasterAY`, "Aura of Loyalty", a => copies(a).length > 0,
    { type: "beast" }], // he isn't one
  ["Hobgoblin Captain's Aura of Authority", `${MM}mmHobgoblinCapta`, "Aura of Authority", rolls("attack", "save"),
    { reach: 10, self: true }]
];

/** [name, monster, the areas the Gamemaster is shown, in feet by trait] */
const REMINDED = [
  ["SRD Ghast", `${SRD_NPC}mmGhast000000000`, { Stench: 5 }],
  ["Monster Manual Pit Fiend", `${MM}mmPitFiend000000`, { "Fear Aura": 20 }],
  ["Tasha's Pit Fiend, which doesn't say how far", "Compendium.dnd-tashas-cauldron.tcoe-actors.Actor.RCv5y7iWlfNxkinx", { "Fear Aura": 20 }],
  ["Azer Sentinel", `${SRD_NPC}mmAzerSentinel00`, { "Fire Aura": 5 }],
  ["Sea Hag", `${SRD_NPC}mmSeaHag00000000`, { "Vile Appearance": 30 }],
  ["Basilisk, whose gaze is a cone", `${SRD_NPC}mmBasilisk000000`, {}],
  ["Goblin Warrior, which has none", `${SRD_NPC}mmGoblinWarrior0`, {}],
  ["Tasha's Death Knight, whose Marshal Undead has no area", "Compendium.dnd-tashas-cauldron.tcoe-actors.Actor.tcoeDeathKnight0", { "Marshal Undead": 60 }]
];

/** An item's data, from a pack or from an actor in one; null when its module isn't active. */
async function find(uuid, name) {
  const pack = game.packs.get(uuid.split(".").slice(1, 3).join("."));
  if ( !pack ) return null;
  const same = i => i.name.replaceAll("\u2019", "'") === name;
  const item = (pack.metadata.type === "Actor") ? (await fromUuid(uuid)).items.find(same)
    : await pack.getDocument(pack.index.find(same)?._id);
  if ( !item ) throw new Error(`${name} is not in ${uuid}`);
  return item.toObject();
}

const has = (actor, name) => copies(actor).some(e => e.name === name);
const available = uuid => !!game.packs.get(uuid.split(".").slice(1, 3).join("."));

async function get(uuid) {
  const item = await fromUuid(uuid);
  if ( !item ) throw new Error(`${uuid} is not in its compendium`);
  return item.toObject();
}

let scene;
let ally;

/** An actor who bears `items`, at the left of the scene, with the ally out of any aura's reach. */
async function bearer(items) {
  const actor = await Actor.implementation.create({
    name: `${PREFIX} Bearer`, type: "character", prototypeToken: { disposition: 1, actorLink: true },
    system: { abilities: { cha: { value: 18 }, wis: { value: 10 } }, attributes: { hp: { value: 50, max: 50 } } }
  });
  await actor.createEmbeddedDocuments("Item", items);
  await ally.update({ x: 25 * GRID });
  await place(scene, actor, 2, 5);
  return actor;
}

/** An official monster with its right-hand side where a bearer's would be. */
async function monster(uuid, disposition) {
  const data = (await fromUuid(uuid)).toObject();
  data.name = `${PREFIX} ${data.name}`;
  delete data.folder;
  Object.assign(data.prototypeToken, { disposition, actorLink: false, appendNumber: false, prependAdjective: false });
  const actor = await Actor.implementation.create(data);
  const token = await place(scene, actor, 3 - data.prototypeToken.width, 5);
  return { actor, token };
}

async function dismiss(actor) {
  await scene.deleteEmbeddedDocuments("Token", scene.tokens.filter(t => t.actorId === actor.id).map(t => t.id));
  await sleep(250); // the auras end before the actor goes too
  await actor.delete();
}

/** Use an item, then apply one of its effects from the chat card to the actor itself. */
async function useOn(actor, item, effect) {
  // Without `create`, a spell with an area waits for someone to place it on the map.
  const { message } = await item.system.activities.contents[0].use(
    { consume: false, create: { measuredTemplate: false } }, { configure: false });
  let card;
  for ( let i = 0; (i < 100) && !card; i++ ) {
    await sleep(40);
    card = document.querySelector(`[data-message-id="${message.id}"] effect-application`);
  }
  await card._applyEffectToActor(item.effects.getName(effect), actor);
}

/** In range at the aura's reach, and out of it 5 feet further. */
async function checkReach(r, name, expected, reach = 30, target = ally) {
  const column = 2 + (reach / 5);
  await target.update({ x: column * GRID }, { animate: false });
  await r.becomes(`${name}: an ally ${reach} feet away gets it`, () => copies(target.actor).length && expected(target.actor));
  await target.update({ x: (column + 1) * GRID }, { animate: false });
  await r.becomes(`${name}: and loses it at ${reach + 5}`, () => !copies(target.actor).length && !expected(target.actor));
}

const SUITES = {

  async paladinContent(r) {
    for ( const [name, feature, paladin, expected, { apply, reach } = {}] of PALADINS ) {
      if ( !available(feature) || !available(paladin) ) { r.skip(name); continue; }
      const items = [await get(paladin), await get(feature)];
      items[0].system.levels = 18;
      const actor = await bearer(items);
      if ( apply ) {
        await ally.update({ x: 3 * GRID }, { animate: false });
        await r.stays(`${name}: waits for a choice`, () => !copies(ally.actor).length);
        await useOn(actor, actor.items.getName(items[1].name), apply);
      }
      await checkReach(r, name, expected, reach);
      await dismiss(actor);
    }
  },

  async notAutomatic(r) {
    for ( const [name, feature] of NOT_AUTOMATIC ) {
      if ( !available(feature) ) { r.skip(name); continue; }
      const items = [await get(PALADIN_24), await get(feature)];
      items[0].system.levels = 18;
      const actor = await bearer(items);
      await ally.update({ x: 3 * GRID }, { animate: false });
      await r.stays(`${name} is left alone`, () => !copies(ally.actor).length);
      await dismiss(actor);
    }
  },

  async readySpells(r) {
    await ally.actor.update({ "system.attributes.movement.speeds.walk": "30" });
    for ( const [name, uuid, spell, expected, { enemy = false, reach = 30 } = {}] of READY_SPELLS ) {
      const data = await find(uuid, spell);
      if ( !data ) { r.skip(name); continue; }
      const { HOSTILE, FRIENDLY } = CONST.TOKEN_DISPOSITIONS;
      await ally.update({ disposition: enemy ? HOSTILE : FRIENDLY });
      const actor = await bearer([data]);
      const item = actor.items.contents[0];
      const activity = item.system.activities.find(a => a.type === "utility") ?? item.system.activities.contents[0];
      // Ask for the area, as pressing the card's button does. A built-in aura has none to place.
      await activity.use({ consume: false, create: { measuredTemplate: !!activity.target.template.type } }, { configure: false });
      await checkReach(r, name, expected, reach);
      r.equal(`${name}: one area on the map`, scene.regions.size, 1);
      r.equal(`${name}: ${enemy ? "spares" : "reaches"} the caster too`, copies(actor).length > 0, !enemy);
      await ally.update({ x: 4 * GRID }, { animate: false });
      await r.becomes(`${name}: back in range`, () => expected(ally.actor));
      await actor.endConcentration();
      await r.becomes(`${name}: ends with concentration`, () => !copies(ally.actor).length && !expected(ally.actor) && !scene.regions.size);
      await dismiss(actor);
    }
    await ally.update({ disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY });
  },

  async readyFeatures(r) {
    for ( const [name, uuid, feature, expected, { paladin, reach } = {}] of FEATURES ) {
      const data = await find(uuid, feature);
      if ( !data ) { r.skip(name); continue; }
      const items = [data];
      if ( paladin ) {
        items.push(await get(PALADIN_24));
        items[1].system.levels = 18;
      }
      const actor = await bearer(items);
      await checkReach(r, name, expected, reach);
      r.check(`${name}: reaches its bearer too`, expected(actor));
      await dismiss(actor);
    }

    // Advantage from Aura of Authority reaches real rolls.
    const [name, uuid, feature] = FEATURES[1];
    const data = await find(uuid, feature);
    if ( !data ) return r.skip(`${name}: rolls`);
    const [sword] = await ally.actor.createEmbeddedDocuments("Item", [{ name: "Sword", type: "weapon",
      system: { type: { value: "simpleM" }, activities: { dnd5eactivity000: { _id: "dnd5eactivity000", type: "attack" } } } }]);
    const rolls = async () => {
      const [save] = await ally.actor.rollSavingThrow({ ability: "wis" }, { configure: false }, { create: false });
      const [attack] = await sword.system.activities.contents[0].rollAttack({}, { configure: false }, { create: false });
      return [save.hasAdvantage, attack.hasAdvantage];
    };
    r.equal("without the aura, plain rolls", await rolls(), [false, false]);
    const actor = await bearer([data]);
    await ally.update({ x: 3 * GRID }, { animate: false });
    await r.becomes("beside the captain, the aura", () => has(ally.actor, feature));
    r.equal("Advantage on saves and attacks", await rolls(), [true, true]);
    await sword.delete();
    await dismiss(actor);
  },

  async monsters(r) {
    const { HOSTILE, FRIENDLY } = CONST.TOKEN_DISPOSITIONS;
    const minion = async type => {
      const actor = await Actor.implementation.create({
        name: `${PREFIX} ${type}`, type: "npc", prototypeToken: { disposition: HOSTILE },
        system: { details: { type: { value: type } }, attributes: { hp: { value: 10, max: 10 }, movement: { speeds: { walk: "30" } } } }
      });
      return place(scene, actor, 25, 5);
    };
    const minions = { undead: await minion("undead"), beast: await minion("beast"), humanoid: await minion("humanoid") };
    const away = () => scene.updateEmbeddedDocuments("Token", Object.values(minions).map(t => ({ _id: t.id, x: 25 * GRID })), { animate: false });

    for ( const [name, uuid, feature, expected, { reach, type, enemy = false, self = false } = {}] of MONSTERS ) {
      if ( !available(uuid) ) { r.skip(name); continue; }
      const { actor, token } = await monster(uuid, enemy ? FRIENDLY : HOSTILE);
      await checkReach(r, name, expected, reach, minions[type ?? "humanoid"]);
      r.equal(`${name}: ${self ? "reaches" : "leaves out"} the monster itself`, copies(token.actor).some(e => e.name === feature), self);
      await scene.updateEmbeddedDocuments("Token", Object.values(minions).map(t => ({ _id: t.id, x: 4 * GRID })), { animate: false });
      const reached = () => Object.keys(minions).filter(t => copies(minions[t].actor).length);
      const wanted = type ? [type] : Object.keys(minions);
      await r.becomes(`${name}: reaches ${wanted.join(", ")} and nothing else`, () => reached().join() === wanted.join());
      await token.actor.update({ "system.attributes.hp.value": 0 });
      await token.actor.toggleStatusEffect("dead", { active: true });
      await r.becomes(`${name}: ends when the monster dies`, () => !reached().length);
      await away();
      await dismiss(actor);
    }

    // The Lich King's reaches a mile. It has to be as quick as any other.
    const arthas = `${WOW}wowLichKingArtFi`;
    if ( available(arthas) ) {
      const { actor } = await monster(arthas, HOSTILE);
      await r.becomes("Lich King Arthas reaches the Undead at the far side", () => copies(minions.undead.actor).length);
      r.check("but not the living", !copies(minions.humanoid.actor).length);
      await dismiss(actor);
    } else r.skip("Lich King Arthas");

    // A monster's spells are often kept inside its Spellcasting feature.
    const unicorn = `${MM}mmUnicorn0000000`;
    if ( available(unicorn) ) {
      const { actor, token } = await monster(unicorn, HOSTILE);
      const cast = token.actor.items.getName("Spellcasting").system.activities
        .find(a => (a.type === "cast") && (a.cachedSpell?.name.startsWith("Pass without")));
      await cast.use({ consume: false, create: { measuredTemplate: true } }, { configure: false });
      await checkReach(r, "Unicorn's Pass without Trace", stealthy, 30, minions.beast);
      await token.actor.endConcentration();
      await dismiss(actor);
    } else r.skip("Unicorn's Pass without Trace");
    for ( const token of Object.values(minions) ) await dismiss(token.baseActor);
  },

  async reminders(r) {
    const { HOSTILE } = CONST.TOKEN_DISPOSITIONS;
    const set = value => game.settings.set(MODULE, "reminders", value);
    const drawn = () => Object.fromEntries(scene.regions.map(region =>
      [region.name, Math.round(region._source.shapes[0].radius / scene.dimensions.distancePixels)]));
    const same = (a, b) => foundry.utils.equals(a, b);
    r.equal("off unless asked for", game.settings.settings.get(`${MODULE}.reminders`).default, false);
    await ally.update({ x: 3 * GRID }, { animate: false });
    try {
      for ( const [name, uuid, expected] of REMINDED ) {
        if ( !available(uuid) ) { r.skip(name); continue; }
        await set(false);
        const { actor, token } = await monster(uuid, HOSTILE);
        await r.stays(`${name}: nothing with the setting off`, () => !scene.regions.size);
        await set(true);
        if ( !Object.keys(expected).length ) await r.stays(`${name}: nothing`, () => !scene.regions.size);
        else {
          await r.becomes(`${name}: ${JSON.stringify(expected)}`, () => same(drawn(), expected));
          r.equal(`${name}: for the Gamemaster only`, scene.regions.map(g => g.visibility),
            scene.regions.map(() => CONST.REGION_VISIBILITY.GAMEMASTER));
          r.equal(`${name}: does nothing to a creature in it`, ally.actor.effects.size, 0);
          await token.actor.toggleStatusEffect("dead", { active: true });
          await r.becomes(`${name}: goes when it dies`, () => !scene.regions.size);
          await token.actor.toggleStatusEffect("dead", { active: false });
          await r.becomes(`${name}: back when it is revived`, () => same(drawn(), expected));
          await set(false);
          await r.becomes(`${name}: goes when the setting is turned off`, () => !scene.regions.size);
        }
        await dismiss(actor);
      }

      // Illidan's has the same name as an aura that slows, but asks for a save.
      const illidan = `${WOW}wowIllidanStor7Y`;
      if ( available(illidan) ) {
        await set(true);
        const { actor } = await monster(illidan, HOSTILE);
        await r.becomes("Illidan's Aura of Dread is only shown", () => drawn()["Aura of Dread"] === 30);
        r.equal("and slows nobody", copies(ally.actor).length, 0);
        await dismiss(actor);
      } else r.skip("Illidan's Aura of Dread");
    } finally {
      await set(false);
    }
  },

  async smiteOfProtection(r) {
    const items = [await get(PALADIN_24), await find("Compendium.dnd5e.classes24", "Smite of Protection")];
    items[0].system.levels = 18;
    const actor = await bearer(items);
    const effect = actor.items.getName("Smite of Protection").effects.contents[0];
    await ally.update({ x: 5 * GRID }, { animate: false });
    await r.stays("Smite of Protection waits until it is switched on", () => !copies(ally.actor).length);
    await effect.update({ disabled: false });
    await r.becomes("then an ally has Half Cover", () => ally.actor.statuses.has("coverHalf"));
    await effect.update({ disabled: true });
    await r.becomes("and loses it when it is switched off", () => !ally.actor.statuses.has("coverHalf"));
    await dismiss(actor);
  },

  async byHand(r) {
    const actor = await bearer([await find(S24, "Pass without Trace")]);
    const effect = actor.items.contents[0].effects.contents[0].toObject();
    const [applied] = await ally.actor.createEmbeddedDocuments("ActiveEffect", [effect]);
    await ally.update({ x: 5 * GRID }, { animate: false });
    await actor.items.contents[0].system.activities.contents[0].use({ consume: false }, { configure: false });
    await r.becomes("the caster has the spell's effect", () => stealthy(actor));
    await r.stays("an ally who was given it by hand doesn't get it twice", () => stealthy(ally.actor));
    await applied.delete();
    await r.becomes("and gets the aura's once that is gone", () => has(ally.actor, "Concealed") && stealthy(ally.actor));
    await actor.endConcentration();
    await dismiss(actor);
  },

  async spells(r) {
    for ( const [name, spell, effect, radius, expected] of SPELLS ) {
      if ( !available(spell) ) { r.skip(name); continue; }
      const data = await get(spell);
      const actor = await bearer([data]);
      const item = actor.items.contents[0];
      await item.effects.getName(effect).update({ [`flags.${MODULE}.aura`]: { enabled: true, radius } });
      r.equal(`${name}: nothing happens until it is cast`, copies(ally.actor).length, 0);

      await useOn(actor, item, effect);
      await checkReach(r, name, expected);

      await ally.update({ x: 5 * GRID }, { animate: false });
      await r.becomes(`${name}: back in range`, () => copies(ally.actor).length);
      r.equal(`${name}: names the spell as its source`, (await copies(ally.actor)[0].getSource())?.name, item.name);
      const focus = actor.concentration.effects.first();
      if ( focus ) await focus.delete();
      else await actor.effects.getName(effect).delete();
      await r.becomes(`${name}: ends for the ally with the spell`, () => !copies(ally.actor).length);
      await dismiss(actor);
    }
  }
};

export async function all(only) {
  scene = game.scenes.getName(SCENE);
  ally = scene.tokens.getName(`${PREFIX} Ally`);
  await scene.deleteEmbeddedDocuments("Token", scene.tokens.filter(t => t !== ally).map(t => t.id));
  await ally.actor.update({ "system.abilities.cha.value": 10 });
  await ally.update({ x: 25 * GRID, y: 5 * GRID });
  await sleep(300);
  return runSuites(SUITES, only);
}
