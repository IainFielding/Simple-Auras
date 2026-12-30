/**
 * Shared constants and small runtime helpers for Simple Auras.
 *
 * Kept free of Application and DOM concerns so the pure `data/` logic can be unit tested under
 * plain Node.
 */

/** The module's id. Must match `id` in module.json; `tools/validate-package.mjs` checks it. */
export const MODULE_ID = "sogrom-simple-auras";

/** Keys of every setting this module registers. */
export const SETTINGS = Object.freeze({ presets: "presets", reminders: "reminders" });

/** Path of one of this module's templates. */
export const tpl = path => `modules/${MODULE_ID}/templates/${path}`;

/** Localise one of this module's keys: `t("aura.tab")`. */
export const t = key => game.i18n.localize(`${MODULE_ID}.${key}`);
