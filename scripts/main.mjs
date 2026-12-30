/**
 * Entry point — module.json points Foundry here.
 *
 *   init   the settings, how auras are drawn, and dnd5e's effect model learns when a bearer's own
 *          effect is muted
 *   ready  the Aura tab, and the hooks that keep auras up to date
 */

import { MODULE_ID, SETTINGS } from "./config.mjs";
import { AuraConfig, extendEffectDocument, extendEffectModel } from "./auras.mjs";
import { registerLook } from "./look.mjs";
import { registerSheet } from "./sheet.mjs";
import { registerSyncHooks, requestSync } from "./sync.mjs";

/** Whether this world runs the system the module is written for. */
const isDnd5e = () => game.system?.id === "dnd5e";

Hooks.once("init", () => {
  if ( !isDnd5e() ) {
    console.error(`${MODULE_ID} | requires the dnd5e game system; auras are disabled.`);
    return;
  }
  game.settings.register(MODULE_ID, SETTINGS.presets, {
    name: `${MODULE_ID}.settings.presets.name`,
    hint: `${MODULE_ID}.settings.presets.hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true
  });
  game.settings.register(MODULE_ID, SETTINGS.reminders, {
    name: `${MODULE_ID}.settings.reminders.name`,
    hint: `${MODULE_ID}.settings.reminders.hint`,
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => requestSync()
  });
  extendEffectModel();
  extendEffectDocument();
  registerLook();
});

Hooks.once("ready", () => {
  if ( !isDnd5e() ) return;
  foundry.helpers.Localization.localizeDataModel(AuraConfig);
  registerSheet();
  registerSyncHooks();
});
