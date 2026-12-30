/**
 * The assertions only a real world can answer, run inside Foundry's own page as the Gamemaster.
 *
 * The rules (sides, stacking, what to write) are unit-tested and not repeated here. What lives here
 * is what a unit test cannot see: the SRD Paladin working untouched, tokens, walls and doors moving
 * on a live canvas, the real effect sheet, and what is left behind when auras end.
 */

import { ELSEWHERE, GRID, MODULE, NAMES, PREFIX, SCENE } from "./provision.mjs";

/* -------------------------------------------- */
/*  A very small test framework                 */
/* -------------------------------------------- */

export class Report {
  cases = [];

  check(name, condition, detail = "") {
    this.cases.push({ name, pass: !!condition, detail: condition ? "" : String(detail) });
    console.log(`${condition ? "ok" : "FAIL"} ${name}`); // where a run that hangs had got to
  }

  equal(name, actual, expected) {
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    this.check(name, pass, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }

  skipped = [];

  /** Note something this install has no content for. */
  skip(name) {
    this.skipped.push(name);
  }

  /** Wait for something to become true; a timeout is a failed check, not a crash. */
  async becomes(name, fn, timeout = 4000) {
    const start = performance.now();
    let value;
    do {
      value = await fn();
      if ( value ) return this.check(name, true);
      await sleep(40);
    } while ( performance.now() - start < timeout );
    this.check(name, false, `still not true after ${timeout}ms`);
  }

  /** Check that something stays true for long enough that a pass would have changed it. */
  async stays(name, fn, time = 400) {
    await sleep(time);
    this.check(name, await fn(), "it changed");
  }

  get summary() {
    return { total: this.cases.length, failed: this.cases.filter(c => !c.pass).length, cases: this.cases, skipped: this.skipped };
  }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Run suites in order; one that throws is a failure, and the rest still run. */
export async function runSuites(suites, only) {
  const results = {};
  for ( const [name, fn] of Object.entries(suites) ) {
    if ( only && !only.includes(name) ) continue;
    const report = new Report();
    try {
      await fn(report);
    } catch ( err ) {
      report.check("the suite ran to the end", false, `${err.message}\n${err.stack}`);
    }
    results[name] = report.summary;
  }
  return results;
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

const scene = () => game.scenes.getName(SCENE);
const token = who => scene().tokens.getName(NAMES[who]);
const actor = who => token(who).actor;
export const copies = a => a.effects.filter(e => e.flags[MODULE]?.copy);
export const copy = (a, name) => copies(a).find(e => e.name === name);
const has = (who, name) => !!copy(actor(who), name);
const feature = (who, name) => actor(who).items.getName(name).effects.contents[0];
const saveBonus = a => String(a.system.rolls?.ability?.save?.bonus ?? a.system.bonuses?.abilities?.save ?? "");
const saveTotal = a => dnd5e.utils.simplifyBonus(saveBonus(a), a.getRollData());
const move = (who, col, row) => token(who).update({ x: col * GRID, y: row * GRID }, { animate: false });
const setFlag = (effect, aura) => effect.update({ [`flags.${MODULE}.aura`]: aura });
const regions = (s = scene()) => s.regions.filter(r => r.flags[MODULE]);

/* -------------------------------------------- */
/*  Suites                                      */
/* -------------------------------------------- */

const SUITES = {

  async paladinSuite(r) {
    r.check("nobody out of range has a copy", !copies(actor("ally")).length && !copies(actor("goblin")).length);
    r.equal("the Paladin's own bonus is untouched", saveTotal(actor("paladin")), 4);
    r.equal("the Paladin has no copy of their own Protection", has("paladin", "Protected"), false);
    await r.becomes("Courage, which ships as apply-on-use, reaches the Paladin", () => has("paladin", "Courageous"));
    const icons = () => token("paladin").object.effects.children.filter(c => c instanceof PIXI.Sprite).length;
    await r.becomes("the Paladin's token shows an icon for both auras", () => icons() === 2);
    r.equal("with nothing saved on the feature", feature("paladin", "Aura of Protection")._source.showIcon, 1);

    await move("ally", 7, 5); // 10 feet
    await r.becomes("an ally 10 feet away gets Protected", () => has("ally", "Protected"));
    r.equal("with the Paladin's Charisma, not their own", saveTotal(actor("ally")), 4);
    r.check("and is immune to Frightened", actor("ally").system.traits.ci.value.has("frightened"));
    r.equal("the copy names its source", copy(actor("ally"), "Protected")?.getSourceActor()?.name, NAMES.paladin);

    await move("goblin", 6, 6);
    await r.stays("an enemy beside the Paladin gets nothing", () => !copies(actor("goblin")).length);

    await actor("paladin").update({ "system.abilities.cha.value": 20 });
    await r.becomes("a Charisma change reaches the ally", () => saveTotal(actor("ally")) === 5);
    await actor("paladin").update({ "system.abilities.cha.value": 18 });

    await move("ally", 8, 5); // 15 feet
    await r.becomes("one square further, both copies go", () => !copies(actor("ally")).length);
    r.equal("and the bonus with them", saveTotal(actor("ally")), 0);

    await move("paladin", 6, 5);
    await r.becomes("the Paladin walking up gives it back", () => has("ally", "Protected"));
    await token("paladin").update({ elevation: 40 });
    await r.becomes("flying 40 feet up takes it away", () => !has("ally", "Protected"));
    await token("paladin").update({ elevation: 0 });
    await r.becomes("landing gives it back", () => has("ally", "Protected"));
    await move("paladin", 5, 5);
  },

  /** The SRD's Paladin auras ship without descriptions. */
  async describeSuite(r) {
    await move("ally", 7, 5);
    await r.becomes("the ally starts in the aura", () => has("ally", "Protected") && has("ally", "Courageous"));
    const shown = async effect => {
      const html = (await effect.getPreviewContext()).description;
      return new DOMParser().parseFromString(html, "text/html").body.textContent.trim();
    };
    r.equal("Protection says what it gives, with the Paladin's number", await shown(copy(actor("ally"), "Protected")),
      "You have a +4 bonus to saving throws.");
    r.equal("and so does Courage", await shown(copy(actor("ally"), "Courageous")),
      "You have Immunity to the Frightened condition.");
    const own = feature("paladin", "Aura of Protection");
    r.equal("the Paladin's own effect says it too", await shown(own), "You have a +4 bonus to saving throws.");
    r.equal("with nothing saved on the feature", own._source.description, "");
    await own.update({ showIcon: 0 });
    r.equal("an effect set never to show an icon doesn't", own.showIcon, 0);
    await own.update({ showIcon: 1 });
    await own.update({ "system.conditions": JSON.stringify([{ k: "attributes.hp.value", o: "gte", v: 1 }]) });
    r.equal("an effect with conditions isn't described as if it always applied", await shown(own), "");
    await own.update({ "system.conditions": "{}" });

    // As dnd5e's own premade Paladin has it.
    const courage = feature("paladin", "Aura of Courage");
    const { changes } = courage.toObject().system;
    await courage.update({ "system.changes": [] });
    await r.stays("an empty Aura of Courage still gives its immunity",
      () => actor("ally").system.traits.ci.value.has("frightened") && copy(actor("ally"), "Courageous").system.changes.length === 1);
    r.equal("and says so", await shown(copy(actor("ally"), "Courageous")), "You have Immunity to the Frightened condition.");
    await courage.update({ "system.changes": changes });
    await move("ally", 20, 5);
    await r.becomes("the ally leaves", () => !copies(actor("ally")).length);
  },

  async incapacitatedSuite(r) {
    await move("ally", 7, 5);
    await r.becomes("the ally starts in the aura", () => has("ally", "Protected"));
    await actor("paladin").toggleStatusEffect("stunned", { active: true });
    await r.becomes("a stunned Paladin's aura ends", () => !copies(actor("ally")).length);
    r.equal("for the Paladin too", saveTotal(actor("paladin")), 0);
    r.equal("and its icon goes", actor("paladin").appliedEffects.filter(e => ["Protected", "Courageous"].includes(e.name)).length, 0);
    await actor("paladin").toggleStatusEffect("stunned", { active: false });
    await r.becomes("and returns afterwards", () => has("ally", "Protected"));
    r.equal("for the Paladin too", saveTotal(actor("paladin")), 4);
  },

  async stackingSuite(r) {
    await move("ally", 7, 5);
    await r.becomes("the ally starts with +4", () => saveTotal(actor("ally")) === 4);
    await move("elder", 7, 6); // level 18: 30 feet, +1
    await r.becomes("the weaker Paladin takes the stronger bonus", () => has("elder", "Protected"));
    r.equal("instead of their own, not on top", saveTotal(actor("elder")), 4);
    r.equal("the stronger Paladin keeps their own", [has("paladin", "Protected"), saveTotal(actor("paladin"))], [false, 4]);
    r.equal("the ally has one Protected", copies(actor("ally")).filter(e => e.name === "Protected").length, 1);
    r.equal("the stronger one", saveTotal(actor("ally")), 4);
    await move("ally", 12, 5); // 35 feet from the Paladin, 25 from the elder
    await r.becomes("further out, only the elder's longer aura reaches", () => saveTotal(actor("ally")) === 1);
    await move("elder", 28, 5);
    await r.becomes("the elder walks off with it", () => !copies(actor("ally")).length);
    await r.becomes("and has their own bonus back", () => saveTotal(actor("elder")) === 1);
  },

  /** Paladin auras reach 10 feet, and 30 from level 18. */
  async levelSuite(r) {
    const level = levels => actor("paladin").items.find(i => i.type === "class").update({ "system.levels": levels });
    const effect = feature("paladin", "Aura of Protection");
    await setFlag(effect, { enabled: true, show: true });
    await move("ally", 11, 5); // 30 feet
    for ( const [levels, feet] of [[14, 10], [17, 10], [18, 30], [20, 30], [6, 10]] ) {
      await level(levels);
      await r.becomes(`level ${levels}: drawn at ${feet} feet`, () => regions()[0]?._source.shapes[0].radius === (feet / 5) * GRID);
      await r.becomes(`level ${levels}: an ally 30 feet away is ${feet === 30 ? "in" : "out"}`,
        () => ["Protected", "Courageous"].every(name => has("ally", name) === (feet === 30)));
    }
    await effect.update({ flags: { [MODULE]: globalThis._del } });
    await move("ally", 20, 5);
    await r.becomes("the drawing goes", () => !regions().length);
  },

  /** Auras are round at the corners, like dnd5e's own areas. The Paladin's reaches 10 feet. */
  async cornerSuite(r) {
    await move("ally", 7, 6);
    await r.becomes("two squares over and one down is in", () => has("ally", "Protected"));
    await move("ally", 7, 7);
    await r.becomes("two squares diagonally is out", () => !has("ally", "Protected"));
    await move("ally", 6, 4);
    await r.becomes("the next square diagonally is in", () => has("ally", "Protected"));
    const effect = feature("paladin", "Aura of Protection");
    await setFlag(effect, { enabled: true, radius: "5" });
    await r.stays("and stays in for a 5-foot aura", () => has("ally", "Protected"));
    await effect.update({ flags: { [MODULE]: globalThis._del } });
    await r.stays("the aura is as it was", () => has("ally", "Protected"));
  },

  /** A creature is in an aura when more than half of a square it stands on is. */
  async halfSquareSuite(r) {
    const Region = foundry.documents.RegionDocument.implementation;
    const effect = feature("paladin", "Aura of Protection");
    await move("paladin", 14, 7);
    for ( const feet of [5, 10, 15, 30, 60] ) {
      const reach = feet / 5;
      await setFlag(effect, { enabled: true, show: true, radius: String(feet) });
      await r.becomes(`${feet} feet is drawn`, () => regions()[0]?._source.shapes[0].radius === reach * GRID);
      const area = new Region(regions()[0].toObject(), { parent: scene() });

      const POINTS = 20;
      const covered = new Map();
      const share = (col, row) => {
        const key = `${col},${row}`;
        if ( !covered.has(key) ) {
          let hits = 0;
          for ( let i = 0; i < POINTS ** 2; i++ ) {
            const point = { x: (col + (((i % POINTS) + 0.5) / POINTS)) * GRID, y: (row + ((Math.floor(i / POINTS) + 0.5) / POINTS)) * GRID };
            if ( area.polygonTree.testPoint(point) ) hits++;
          }
          covered.set(key, hits / (POINTS ** 2));
        }
        return covered.get(key);
      };

      const wrong = [];
      let squares = 0;
      for ( let col = 14 - reach - 2; col <= 14 + reach + 1; col++ ) {
        for ( let row = 7 - reach - 2; row <= 7 + reach + 1; row++ ) {
          for ( const size of [1, 2] ) {
            const stands = (size === 1) ? [[col, row]] : [[col, row], [col + 1, row], [col, row + 1], [col + 1, row + 1]];
            const expected = stands.some(at => share(...at) > 0.5);
            const inside = token("ally").testInsideRegion(area, { x: col * GRID, y: row * GRID, width: size, height: size });
            squares++;
            if ( inside !== expected ) wrong.push([size, col, row, share(col, row)]);
          }
        }
      }
      r.equal(`${feet} feet: more than half a square, in all ${squares} places`, wrong, []);
    }
    await effect.update({ flags: { [MODULE]: globalThis._del } });
    await move("paladin", 5, 5);
    await r.becomes("the drawing goes", () => !regions().length);
  },

  async wallSuite(r) {
    r.check("the canvas is showing the scene", canvas.ready && scene().isView);
    await move("ally", 7, 5);
    await r.becomes("the ally starts in the aura", () => has("ally", "Protected"));
    const [wall] = await scene().createEmbeddedDocuments("Wall", [{ c: [650, 0, 650, 1500], door: 1 }]);
    await r.becomes("a closed door between them blocks it", () => !has("ally", "Protected"));
    await wall.update({ ds: CONST.WALL_DOOR_STATES.OPEN });
    await r.becomes("opening the door lets it through", () => has("ally", "Protected"));
    await wall.update({ ds: CONST.WALL_DOOR_STATES.CLOSED });
    await r.becomes("closing it blocks it again", () => !has("ally", "Protected"));
    await wall.delete();
    await r.becomes("no wall, no obstacle", () => has("ally", "Protected"));
  },

  async configSuite(r) {
    await move("ally", 7, 5);
    await move("goblin", 6, 6);
    const effect = feature("paladin", "Aura of Protection");
    await setFlag(effect, { enabled: false });
    await r.becomes("switching a built-in aura off ends it", () => !has("ally", "Protected"));
    r.equal("the Paladin keeps the plain effect", saveTotal(actor("paladin")), 4);

    await setFlag(effect, { enabled: true, radius: "10", targets: "enemies", self: false });
    await r.becomes("set to enemies, the goblin gets it", () => has("goblin", "Protected"));
    r.equal("the ally doesn't", has("ally", "Protected"), false);
    r.equal("and nor does the Paladin", saveTotal(actor("paladin")), 0);

    await token("paladin").update({ hidden: true });
    await r.becomes("a hidden bearer's aura stops", () => !has("goblin", "Protected"));
    await token("paladin").update({ hidden: false });

    await setFlag(effect, { enabled: true, targets: "allies", self: true, show: true });
    await r.becomes("Show on the Map draws one region", () => regions().length === 1);
    await move("paladin", 6, 5);
    await r.becomes("which follows the Paladin", () => regions()[0]?.shapes[0].base.x === 6 * GRID);
    await setFlag(effect, { show: false });
    await r.becomes("and goes when switched off", () => !regions().length);

    await effect.update({ flags: { [MODULE]: globalThis._del } });
    await move("paladin", 5, 5);
    await r.becomes("with no settings of its own, the built-in ones return", () => has("ally", "Protected"));
  },

  /** A homemade aura on an actor, with a status, the way a spell's effect sits on its caster. */
  async homemadeSuite(r) {
    await move("ally", 7, 5);
    await r.becomes("a copy names the feature it comes from",
      async () => (await copy(actor("ally"), "Protected")?.getSource())?.name === "Aura of Protection");
    const [effect] = await actor("paladin").createEmbeddedDocuments("ActiveEffect", [{
      name: "Dread", statuses: ["frightened"], system: { rider: { statuses: ["poisoned"] } },
      flags: { [MODULE]: { aura: { enabled: true, radius: "5", targets: "all", self: false } } }
    }]);
    await move("goblin", 6, 6);
    await r.becomes("any effect can be an aura", () => actor("goblin").statuses.has("frightened"));
    r.equal("statuses don't reach a bearer it skips", actor("paladin").statuses.has("frightened"), false);
    r.equal("10 feet is outside a 5-foot aura", has("ally", "Dread"), false);
    await effect.delete();
    await r.becomes("it ends with the effect", () => !has("goblin", "Dread"));
    r.equal("and leaves no condition behind", [...actor("goblin").statuses], []);

    // Someone else's aura spell applied to this actor by hand must not radiate from here.
    const [applied] = await actor("ally").createEmbeddedDocuments("ActiveEffect", [{
      name: "Borrowed", system: { origin: { actor: actor("elder").uuid } },
      flags: { [MODULE]: { aura: { enabled: true, targets: "all" } } }
    }]);
    await r.stays("an effect another creature applied doesn't spread", () => !has("paladin", "Borrowed"));
    await applied.delete();
  },

  async spellSuite(r) {
    const caster = actor("paladin");
    const speeds = who => ({ ...actor(who).system.attributes.movement.speeds });
    await actor("goblin").update({ "system.attributes.movement.speeds": { walk: "30", fly: "60" } });
    const before = speeds("goblin");
    r.equal("the goblin starts at full speed", [before.walk, before.fly], [30, 60]);
    const data = (await fromUuid("Compendium.dnd5e.spells24.Item.phbsplSpiritGuar")).toObject();
    const [spell] = await caster.createEmbeddedDocuments("Item", [data]);
    const cast = () => spell.system.activities.find(a => a.type === "utility").use({ consume: false }, { configure: false });
    await move("ally", 7, 5);
    await move("goblin", 8, 5); // 15 feet

    await r.stays("Spirit Guardians does nothing until it is cast", () => !copies(actor("goblin")).length);
    await cast();
    await r.becomes("casting it halves an enemy's speed, with no setup", () => speeds("goblin").walk === 15);
    r.equal("flying too", speeds("goblin").fly, 30);
    r.equal("the copy names the spell", (await copy(actor("goblin"), "Spirit Guardians")?.getSource())?.name, spell.name);
    r.check("allies and the caster are spared", !has("ally", spell.name) && !has("paladin", spell.name));
    r.equal("one area shows on the map, ours", scene().regions.map(x => [x.name, !!x.flags[MODULE]]), [[spell.name, true]]);
    await token("paladin").update({ disposition: -1 });
    await r.becomes("an enemy's spell area is visible to players too, as dnd5e's is", () => has("ally", spell.name)
      && (regions()[0]?.visibility === CONST.REGION_VISIBILITY.ALWAYS));
    await token("paladin").update({ disposition: 1 });
    await r.becomes("and it goes back to slowing the goblin", () => has("goblin", spell.name) && !has("ally", spell.name));
    await move("goblin", 9, 5);
    await r.becomes("20 feet away the enemy is at full speed", () => speeds("goblin").walk === before.walk);
    await move("paladin", 6, 5);
    await r.becomes("the caster walking up slows them again", () => speeds("goblin").walk === 15);
    await caster.endConcentration();
    await r.becomes("losing concentration ends it", () => !copies(actor("goblin")).length && !regions().length);
    r.equal("and leaves their speeds as they were", speeds("goblin"), before);

    // A spell someone has set up by hand is theirs, even switched off, and so is dnd5e's area.
    const [own] = await spell.createEmbeddedDocuments("ActiveEffect", [{ name: "Mine", transfer: false }]);
    await setFlag(own, { enabled: false });
    let placing = 0;
    const hook = Hooks.on("dnd5e.preCreateMeasuredTemplate", () => { placing++; return false; });
    await cast();
    Hooks.off("dnd5e.preCreateMeasuredTemplate", hook);
    r.equal("dnd5e places its own area once more", placing, 1);
    await r.stays("an aura set up on the spell itself replaces the built-in one", () => !copies(actor("goblin")).length);
    await caster.endConcentration();
    await spell.delete();
    await move("paladin", 5, 5);
    await move("goblin", 20, 10);
  },

  async sheetSuite(r) {
    const effect = feature("paladin", "Aura of Protection");
    const sheet = effect.sheet;
    await sheet.render({ force: true });
    const field = name => sheet.element.querySelector(`[name="flags.${MODULE}.aura.${name}"]`);
    r.check("the effect sheet has an Aura tab", sheet.element.querySelector('nav [data-tab="aura"]'));
    r.check("already ticked for Aura of Protection", field("enabled")?.checked);
    r.equal("with the built-in radius", field("radius")?.value, "max(10, @scale.paladin.aura, @scale.paladin.aura-radius)");
    const labels = [...sheet.element.querySelectorAll('section[data-tab="aura"] label')].map(l => l.textContent.trim());
    r.check("every label is translated", labels.length > 5 && !labels.some(l => l.includes(".") || !l), labels.join(" | "));

    sheet.changeTab("aura", "sheet");
    const radius = field("radius");
    radius.value = "15";
    radius.dispatchEvent(new Event("change", { bubbles: true }));
    await r.becomes("editing a field saves it", () => effect.flags[MODULE]?.aura?.radius === "15");
    r.equal("without losing the rest", effect.flags[MODULE]?.aura?.targets, "allies");
    await sheet.close();
    await effect.update({ flags: { [MODULE]: globalThis._del } });

    const [plain] = await actor("paladin").createEmbeddedDocuments("ActiveEffect", [{ name: "Plain" }]);
    await plain.sheet.render({ force: true });
    const name = plain.sheet.element.querySelector('[name="name"]');
    name.value = "Still Plain";
    name.dispatchEvent(new Event("change", { bubbles: true }));
    await r.becomes("editing an ordinary effect still saves", () => plain.name === "Still Plain");
    r.equal("and puts no aura settings on it", plain.flags[MODULE], undefined);
    await plain.sheet.close();
    await plain.delete();
  },

  async cleanupSuite(r) {
    await move("ally", 7, 5);
    await r.becomes("the ally starts in the aura", () => has("ally", "Protected"));
    const ally = actor("ally");
    const old = token("ally");
    const data = old.toObject();
    // What a client closing at the wrong moment leaves: a drawn aura whose token is gone.
    await scene().createEmbeddedDocuments("Region", [{
      name: "left behind", attachment: { token: foundry.utils.randomID() }, flags: { [MODULE]: { region: "old" } }
    }]);
    await old.delete();
    await r.becomes("taking the ally off the map ends the aura on their sheet", () => !copies(ally).length);
    await scene().createEmbeddedDocuments("Token", [data]);
    await r.becomes("putting them back restores it", () => copies(ally).length === 2);
    await r.becomes("a drawn aura whose token is gone is cleared away", () => !regions().length, 6000);

    const [ghost] = await scene().createEmbeddedDocuments("Token", [{ ...token("paladin").toObject(), _id: null, x: 1000 }]);
    await setFlag(feature("paladin", "Aura of Protection"), { enabled: true, show: true });
    await r.becomes("two tokens of one Paladin draw two regions", () => regions().length === 2);
    await ghost.delete();
    await r.becomes("deleting one takes its region along", () => regions().length === 1);
    await feature("paladin", "Aura of Protection").update({ flags: { [MODULE]: globalThis._del } });
    await r.becomes("and the other goes when switched off", () => !regions().length);

    const elsewhere = game.scenes.getName(ELSEWHERE);
    await elsewhere.activate();
    await r.becomes("moving to another scene ends it", () => !copies(ally).length);
    await scene().activate();
    await r.becomes("coming back restores it", () => copies(ally).length === 2, 8000);

    const before = JSON.stringify(ally.effects.contents.map(e => e._stats.modifiedTime));
    await move("goblin", 20, 10);
    await r.stays("a move that changes nothing writes nothing",
      () => JSON.stringify(ally.effects.contents.map(e => e._stats.modifiedTime)) === before);
  },

  /**
   * Foundry deletes whatever is attached to a deleted token, and fails if our own delete got there
   * first. Checked as ours goes out, because the clash itself is down to timing.
   */
  async detachSuite(r) {
    const effect = feature("paladin", "Aura of Protection");
    const attached = () => [...token("paladin").attachments.regions].map(x => x.id);
    await setFlag(effect, { enabled: true, show: true });
    await r.becomes("a drawn aura is attached to its token", () => attached().length === 1);
    const id = attached()[0];
    let seen = null;
    const hook = Hooks.on("preDeleteRegion", region => { if ( region.id === id ) seen = attached(); });
    await setFlag(effect, { show: false });
    await r.becomes("the aura goes when switched off", () => !regions().length);
    Hooks.off("preDeleteRegion", hook);
    r.equal("and its token had let go of it before it was deleted", seen, []);
    await effect.update({ flags: { [MODULE]: globalThis._del } });
  },

  /** 44 creatures and 4 auras: one pass has to stay well inside a frame or two. */
  async speedSuite(r) {
    const extra = [];
    for ( let i = 0; i < 40; i++ ) extra.push({ ...(await actor("goblin").getTokenDocument({
      x: (i % 20) * GRID, y: (11 + Math.floor(i / 20)) * GRID, name: `${PREFIX} extra`
    }, { parent: scene() })).toObject() });
    const made = await scene().createEmbeddedDocuments("Token", extra);
    await sleep(500);
    const times = [];
    const { plan } = await import(`/modules/${MODULE}/scripts/sync.mjs`);
    for ( let i = 0; i < 20; i++ ) {
      const start = performance.now();
      plan(scene());
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    r.check(`median pass ${times[10].toFixed(1)}ms, slowest ${times[19].toFixed(1)}ms`, times[10] < 30, "over 30ms");
    await scene().deleteEmbeddedDocuments("Token", made.map(t => t.id));
  }
};

/**
 * The same Gamemaster on a second client: both think they are in charge. A creature must still
 * never hold two copies, and neither client may log an error.
 */
export const secondClient = () => runSuites({
  async secondClientSuite(r) {
    for ( let i = 0; i < 4; i++ ) {
      await move("ally", 20, 5);
      await r.becomes(`out ${i + 1}: no copies`, () => !copies(actor("ally")).length);
      await move("ally", 7, 5);
      await r.becomes(`in ${i + 1}: both copies`, () => copies(actor("ally")).length === 2);
    }
    await r.stays("and only one of each", () => copies(actor("ally")).length === 2);
  }
});

/** Run in the second tab once the first has closed, whichever of them was leading. */
export const takeover = () => runSuites({
  async takeoverSuite(r) {
    await move("ally", 20, 5);
    await r.becomes("the remaining client takes over", () => !copies(actor("ally")).length, 6000);
    await move("ally", 7, 5);
    await r.becomes("and carries on at full speed", () => copies(actor("ally")).length === 2, 2000);
  }
});

export const all = only => runSuites(SUITES, only);

/** Leave the world as the player suite expects it: their character in the aura. */
export async function preparePlayer() {
  await move("paladin", 5, 5);
  await move("ally", 7, 5);
  await move("goblin", 20, 10);
  await sleep(500);
}

/** Something to look at: the aura on the map and its tab open. */
export async function showcase() {
  const effect = feature("paladin", "Aura of Protection");
  await setFlag(effect, { enabled: true, show: true });
  await effect.sheet.render({ force: true });
  effect.sheet.changeTab("aura", "sheet");
  effect.sheet.setPosition({ left: 1150, top: 60 });
  await canvas.animatePan({ x: 700, y: 600, scale: 1, duration: 0 });
  await sleep(1200);
}

export async function teardown() {
  for ( const app of foundry.applications.instances.values() ) if ( app.document ) await app.close();
  await feature("paladin", "Aura of Protection").update({ flags: { [MODULE]: globalThis._del } });
  for ( let i = 0; (i < 50) && regions().length; i++ ) await sleep(40); // the world closes next
  await sleep(200);
}
