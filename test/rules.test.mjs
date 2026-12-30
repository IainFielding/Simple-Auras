import { describe, expect, it } from "vitest";
import { DISPOSITION, affectsSide, beats, diff, stableId, stackKey, strength } from "../scripts/data/rules.mjs";

const { SECRET, HOSTILE, NEUTRAL, FRIENDLY } = DISPOSITION;

describe("affectsSide", () => {
  it.each([
    ["allies", FRIENDLY, FRIENDLY, true],
    ["allies", HOSTILE, HOSTILE, true],
    ["allies", NEUTRAL, NEUTRAL, true],
    ["allies", FRIENDLY, NEUTRAL, false],
    ["allies", FRIENDLY, HOSTILE, false],
    ["allies", SECRET, SECRET, false],
    ["enemies", FRIENDLY, HOSTILE, true],
    ["enemies", HOSTILE, FRIENDLY, true],
    ["enemies", FRIENDLY, FRIENDLY, false],
    ["enemies", HOSTILE, HOSTILE, false],
    ["enemies", FRIENDLY, NEUTRAL, false],
    ["enemies", FRIENDLY, SECRET, false],
    ["all", FRIENDLY, SECRET, true],
    ["all", HOSTILE, NEUTRAL, true]
  ])("%s: bearer %i, other %i → %s", (targets, bearer, other, expected) => {
    expect(affectsSide(targets, bearer, other)).toBe(expected);
  });
});

describe("stackKey", () => {
  it("ignores case and outer spaces", () => expect(stackKey(" Protected ")).toBe(stackKey("protected")));
});

describe("strength", () => {
  const evaluate = v => Number(v) || 0;
  it("adds up numeric changes and ignores the rest", () => {
    expect(strength([{ value: 2 }, { value: "3" }, { value: "frightened" }], evaluate)).toBe(5);
  });
  it("counts a penalty by its size", () => expect(strength([{ value: -3 }], evaluate)).toBe(3));
  it("is 0 with no changes", () => expect(strength([], evaluate)).toBe(0));
});

describe("beats", () => {
  const a = { uuid: "a", strength: 1 };
  const b = { uuid: "b", strength: 1 };
  it("prefers the stronger, whatever is applied now", () => {
    expect(beats({ ...b, strength: 2 }, { ...a, native: true }, "a")).toBe(true);
  });
  it("on a tie, prefers the bearer's own", () => {
    expect(beats({ ...b, native: true }, a, "a")).toBe(true);
    expect(beats(a, { ...b, native: true }, "a")).toBe(false);
  });
  it("on a tie, keeps the one applied now", () => {
    expect(beats(b, a, "b")).toBe(true);
    expect(beats(a, b, "b")).toBe(false);
  });
  it("otherwise always gives the same answer", () => {
    expect(beats(a, b)).toBe(true);
    expect(beats(b, a)).toBe(false);
  });
});

describe("diff", () => {
  it("creates, updates and removes only what differs", () => {
    const existing = [{ id: "same", sig: "1" }, { id: "changed", sig: "1" }, { id: "gone", sig: "1" }];
    const wanted = new Map([["same", { sig: "1" }], ["changed", { sig: "2" }], ["new", { sig: "1" }]]);
    expect(diff(existing, wanted)).toEqual({ create: ["new"], update: ["changed"], remove: ["gone"] });
  });
});

describe("stableId", () => {
  it("is a valid document id, the same every time", () => {
    expect(stableId("protected")).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(stableId("protected")).toBe(stableId("protected"));
    expect(stableId("")).toMatch(/^[A-Za-z0-9]{16}$/);
  });
  it("doesn't collide over many similar names", () => {
    const ids = new Set(Array.from({ length: 20000 }, (_, i) => stableId(`Aura ${i}`)));
    expect(ids.size).toBe(20000);
  });
});
