/**
 * The Aura tab on the effect sheet.
 *
 * Extends whichever sheet is the default for ordinary effects, so dnd5e's own sheet, or another
 * module's version of it, keeps everything it has and gains a tab.
 */

import { MODULE_ID, t, tpl } from "./config.mjs";
import { AuraConfig, auraConfig, copyData, isNative, presetFor } from "./auras.mjs";
import { hasBuiltIn } from "./builtin.mjs";

const PART = "aura";
const FLAG = `flags.${MODULE_ID}.aura`;

export function registerSheet() {
  const sheets = Object.values(CONFIG.ActiveEffect.sheetClasses.base);
  const Base = sheets.find(s => s.default)?.cls;
  if ( !Base ) return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(ActiveEffect, MODULE_ID, withAuraTab(Base), {
    types: ["base"],
    makeDefault: true,
    label: `${MODULE_ID}.aura.tab`
  });
}

/** @param {typeof foundry.applications.sheets.ActiveEffectConfig} Base */
function withAuraTab(Base) {
  // The submit button, where a sheet has one, stays last.
  const { footer, ...parts } = Base.PARTS;

  return class AuraEffectSheet extends Base {
    static PARTS = {
      ...parts,
      [PART]: { template: tpl("aura-tab.hbs"), scrollable: [""] },
      ...(footer ? { footer } : {})
    };

    static TABS = {
      ...Base.TABS,
      sheet: {
        ...Base.TABS.sheet,
        tabs: [...Base.TABS.sheet.tabs, { id: PART, icon: "fa-solid fa-circle-dot", label: `${MODULE_ID}.aura.tab` }]
      }
    };

    /** @inheritDoc */
    async _preparePartContext(partId, context, options) {
      context = await super._preparePartContext(partId, context, options);
      if ( partId === PART ) Object.assign(context, prepareAuraTab(this.document, context));
      return context;
    }

    /** @inheritDoc */
    _processFormData(event, form, formData) {
      const data = super._processFormData(event, form, formData);
      // The whole form is saved on any edit. Don't leave aura settings on effects that never had any.
      const wasOff = !this.document.flags[MODULE_ID]?.aura && !auraConfig(this.document).enabled;
      if ( wasOff && (data.flags?.[MODULE_ID]?.aura?.enabled === false) ) delete data.flags[MODULE_ID];
      return data;
    }
  };
}

/** The tab's notes and form rows. Rows that would do nothing are left out. */
function prepareAuraTab(effect, context) {
  if ( copyData(effect) ) return { note: t("aura.copyNote"), rows: [] };
  const aura = auraConfig(effect);
  const names = !aura.enabled ? ["enabled"] : [
    "enabled", "radius", "targets", "self", "walls", "conscious",
    ...(isNative(effect) ? [] : ["always"]),
    "show",
    ...(aura.show ? ["color"] : [])
  ];
  const isPreset = presetFor(effect) && !effect.flags[MODULE_ID]?.aura;
  return {
    note: isPreset ? t("aura.presetNote") : hasBuiltIn(effect) ? t("aura.builtInNote") : null,
    rows: names.map(name => {
      const field = AuraConfig.schema.fields[name];
      const isCheckbox = field instanceof foundry.data.fields.BooleanField;
      return {
        field,
        name: `${FLAG}.${name}`,
        value: aura._source[name],
        // dnd5e's own checkbox, as on the sheet's other tabs.
        input: isCheckbox ? context.inputs?.createCheckboxInput : undefined
      };
    })
  };
}
