import { describe, expect, it } from "vitest";
import { benefits } from "../scripts/data/describe.mjs";

const read = (changes, statuses = []) => Object.fromEntries(benefits(changes, statuses, v => Number(v) || 0));
const trait = (kind, value) => ({ key: `system.traits.${kind}.value`, type: "add", value });
const save = (ability, value = "1") => ({ key: `system.abilities.${ability}.save.roll.mode`, type: "add", value });

describe("benefits", () => {
  it.each([
    ["Aura of Courage", [trait("ci", "frightened")], [], { conditionImmunity: ["frightened"] }],
    ["Aura of Warding", [trait("dr", "necrotic"), trait("dr", "psychic")], [], { resistance: ["necrotic", "psychic"] }],
    ["Aura of Protection", [{ key: "system.bonuses.abilities.save", type: "add", value: "4" }], [], { saveBonus: [4] }],
    ["Pass without Trace", [{ key: "system.skills.ste.bonuses.check", type: "add", value: "10" }], [], { "skillBonus.ste": [10] }],
    ["Aura of Evasion", [save("dex")], [], { saveAdvantage: ["dex"] }],
    ["Holy Aura", ["str", "dex", "con", "int", "wis", "cha"].map(a => save(a)), [], { saveAdvantage: ["all"] }],
    ["Spirit Guardians", [{ key: "system.attributes.movement.multiplier", type: "multiply", value: "0.5" }], [], { halfSpeed: ["all"] }],
    ["Smite of Protection", [], ["coverHalf"], { halfCover: ["all"] }]
  ])("reads %s", (_name, changes, statuses, expected) => expect(read(changes, statuses)).toEqual(expected));

  it("says nothing when any part isn't understood", () => {
    expect(read([trait("ci", "frightened"), { key: "system.attributes.ac.bonus", type: "add", value: "1" }])).toEqual({});
    expect(read([trait("ci", "frightened"), save("dex", "-1")])).toEqual({});
    expect(read([{ key: "system.traits.ci.value", type: "override", value: "frightened" }])).toEqual({});
  });
});
