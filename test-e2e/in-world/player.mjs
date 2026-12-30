/** What a player's own client sees and can do, run in the player's page. */

import { MODULE, NAMES } from "./provision.mjs";
import { copy, runSuites } from "./harness.mjs";

export const all = () => runSuites({
  async playerSuite(r) {
    const ally = game.actors.getName(NAMES.ally);
    await r.becomes("the player's character has the aura", () => copy(ally, "Protected"));
    const token = game.scenes.active.tokens.getName(NAMES.ally);
    await token.update({ x: 1500 }, { animate: false });
    await r.becomes("the player walking out ends it", () => !copy(ally, "Protected"));
    await token.update({ x: 700 }, { animate: false });
    await r.becomes("the player walking in gets it", () => copy(ally, "Protected"));
    r.check("the player's sheet has the Aura tab too",
      Object.keys(CONFIG.ActiveEffect.sheetClasses.base).some(id => id.startsWith(`${MODULE}.`)));
  }
});
