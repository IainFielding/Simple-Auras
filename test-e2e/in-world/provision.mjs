/**
 * World fixtures, built inside Foundry: the player, the actors, two scenes with tokens.
 *
 * Uses the dnd5e system's own SRD Paladin, so the harness needs no paid content.
 */

export const MODULE = "sogrom-simple-auras";
export const PREFIX = "[e2e]";
export const NAMES = {
  paladin: `${PREFIX} Paladin`, elder: `${PREFIX} Elder Paladin`, ally: `${PREFIX} Ally`, goblin: `${PREFIX} Goblin`
};
export const SCENE = `${PREFIX} Auras`;
export const ELSEWHERE = `${PREFIX} Elsewhere`;
export const GRID = 100;

const SRD = "Compendium.dnd5e.classes24.Item.";

/** Rebuild everything the harness made. Only documents named [e2e] are touched. */
export async function ensureWorld(players) {
  const mine = d => d.name.startsWith(PREFIX);
  // Scenes are emptied, not deleted: Foundry is still saving things to the one it just drew. A run
  // that was cut short leaves a region, which the module removes on login; Foundry then updates the
  // tokens that stood in it, so those must not be deleted in the same moment.
  await new Promise(r => setTimeout(r, 1000));
  for ( const scene of game.scenes.filter(mine) ) {
    for ( const [type, set] of [["Token", scene.tokens], ["Wall", scene.walls]] ) {
      if ( set.size ) await scene.deleteEmbeddedDocuments(type, [...set.keys()]);
    }
  }
  await Actor.implementation.deleteDocuments(game.actors.filter(mine).map(d => d.id));

  const paladin = await makePaladin(NAMES.paladin, 6, 18);
  const elder = await makePaladin(NAMES.elder, 18, 12);
  const ally = await makeActor(NAMES.ally, "character", { disposition: 1, actorLink: true });
  const goblin = await makeActor(NAMES.goblin, "npc", { disposition: -1, actorLink: false });

  for ( const spec of players ) {
    const user = game.users.find(u => u.name === spec.name)
      ?? await User.implementation.create({ name: spec.name, role: CONST.USER_ROLES.PLAYER });
    const owned = game.actors.getName(spec.owns);
    await owned.update({ [`ownership.${user.id}`]: 3 });
    await user.update({ character: owned.id });
  }

  const missing = [SCENE, ELSEWHERE].filter(name => !game.scenes.getName(name));
  await Scene.implementation.createDocuments(missing.map(name => ({
    name, width: 3000, height: 1500, padding: 0, tokenVision: false, grid: { type: 1, size: GRID, distance: 5, units: "ft" }
  })));
  const scene = game.scenes.getName(SCENE);
  await place(scene, paladin, 5, 5);
  await place(scene, elder, 28, 5);
  await place(scene, ally, 20, 5);
  await place(scene, goblin, 20, 10);
  if ( !scene.active ) await scene.activate();
  return [`actors: ${[paladin, elder, ally, goblin].map(a => a.name).join(", ")}`, `scene: ${scene.name}`];
}

async function makeActor(name, type, prototypeToken) {
  return Actor.implementation.create({
    name, type, img: "icons/svg/mystery-man.svg", prototypeToken,
    system: { attributes: { hp: { value: 30, max: 30 } } }
  });
}

async function makePaladin(name, levels, cha) {
  const actor = await makeActor(name, "character", { disposition: 1, actorLink: true });
  await actor.update({ "system.abilities.cha.value": cha });
  const uuids = ["phbpdnPaladin000", "phbpdnProtection", "phbpdnCourageAur"].map(id => SRD + id);
  const items = (await Promise.all(uuids.map(u => fromUuid(u)))).map(i => i.toObject());
  items[0].system.levels = levels;
  await actor.createEmbeddedDocuments("Item", items);
  return actor;
}

/** Put a creature's token on a grid square. */
export async function place(scene, actor, col, row, extra = {}) {
  const token = await actor.getTokenDocument({ x: col * GRID, y: row * GRID, ...extra }, { parent: scene });
  const [created] = await scene.createEmbeddedDocuments("Token", [token.toObject()]);
  return created;
}
