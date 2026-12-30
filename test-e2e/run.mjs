/**
 * Run the end-to-end suites against a real Foundry world.
 *
 *   node run.mjs                          # every suite
 *   node run.mjs --only=paladinSuite,wallSuite
 *   node run.mjs --world=simple-auras-content   # auras from the D&D modules you own
 *   node run.mjs --hold                   # leave the browsers open at the end
 *   HEADED=1 node run.mjs                 # watch it
 *
 * Exits non-zero if any assertion fails or any client logged an error, so it can gate a release.
 * Foundry locks its data directory: close the Foundry desktop app first.
 */

import { fileURLToPath } from "node:url";
import { PLAYERS, WORLDS } from "./config.mjs";
import { startFoundry } from "./lib/server.mjs";
import { Session } from "./lib/session.mjs";
import { ensureWorld, worldInitialised } from "./lib/worlds.mjs";

const argv = process.argv.slice(2);
const flag = name => argv.find(a => a.startsWith(`--${name}=`))?.split("=")[1];
const has = name => argv.includes(`--${name}`);

const worldId = flag("world") ?? Object.keys(WORLDS)[0];
const only = flag("only")?.split(",").map(s => s.trim()).filter(Boolean) ?? null;
const spec = WORLDS[worldId];

if ( !spec ) {
  console.error(`Unknown world "${worldId}". Known: ${Object.keys(WORLDS).join(", ")}`);
  process.exit(1);
}
if ( !worldInitialised(worldId) ) {
  console.error(`World "${worldId}" has no database yet. Run: node provision.mjs ${worldId}`);
  process.exit(1);
}
ensureWorld(worldId);

console.log(`\n=== ${spec.title} (${worldId}) ===`);

const server = await startFoundry(worldId);
let gm = null;
const players = [];
let failed = 0;

try {
  // The Gamemaster needs the canvas: walls are only worked out for the scene in view. The two
  // clients load side by side; the player's canvas stays off to keep the load down.
  // Published modules are more than software rendering can take, so those use the graphics card.
  const joined = await Promise.all([Session.open({ canvas: true, gpu: !!spec.content }), ...PLAYERS.map(p => Session.open({ user: p.name }))]);
  gm = joined.shift();
  players.push(...joined);
  console.log(`joined as ${[gm, ...players].map(s => s.userName).join(", ")}`);
  for ( const line of await gm.inWorld("provision.mjs", "ensureWorld", PLAYERS) ) console.log(`  ${line}`);

  failed += report(await gm.inWorld(spec.content ? "content.mjs" : "harness.mjs", "all", only), only);
  if ( !spec.content && (!only || only.includes("playerSuite")) ) {
    await gm.inWorld("harness.mjs", "preparePlayer");
    for ( const session of players ) failed += report(await session.inWorld("player.mjs", "all"), only);
  }

  if ( !spec.content && (!only || only.includes("secondClientSuite")) ) {
    const second = await gm.secondTab();
    failed += report(await gm.inWorld("harness.mjs", "secondClient"), only);
    // Close the first tab and carry on in the second, which has to notice that it is alone.
    second.consoleLog.unshift(...gm.consoleLog); // the first tab's errors count too
    await gm.page.close();
    gm = second;
    failed += report(await gm.inWorld("harness.mjs", "takeover"), null);
  }

  // Pictures for eyes: the Aura tab, and an aura shown on the map. Nothing asserts on them.
  if ( !spec.content ) try {
    await gm.inWorld("harness.mjs", "showcase");
    await gm.page.screenshot({ path: fileURLToPath(new URL(`showcase-${worldId}.png`, import.meta.url)) });
    console.log(`\n  screenshot: test-e2e/showcase-${worldId}.png`);
  } catch ( err ) {
    console.log(`  ..  could not write the screenshot: ${err.message.split("\n")[0]}`);
  }
  if ( !has("hold") && !spec.content ) await gm.inWorld("harness.mjs", "teardown");

  // The world's own console is an assertion.
  for ( const session of [gm, ...players] ) {
    const errors = session.errors();
    if ( !errors.length ) continue;
    failed++;
    console.log(`\n  FAIL  ${session.userName}'s client logged ${errors.length} error(s):`);
    const first = session.consoleLog.indexOf(errors[0]);
    for ( const line of session.consoleLog.slice(Math.max(0, first - 4), first) ) console.log(`        before: ${line.split("\n")[0].slice(0, 160)}`);
    for ( const line of errors.slice(0, 10) ) console.log(`        ${line.split("\n").slice(0, 3).join("\n        ")}`);
  }

  // Warnings don't fail the run, but nothing here should be causing new ones.
  const warnings = new Set(gm.consoleLog.filter(l => l.startsWith("[warning]") && !/WebGL|GPU stall|GL Driver/i.test(l)));
  for ( const line of warnings ) console.log(`  warning  ${line.split("\n")[0].slice(0, 220)}`);

  if ( has("hold") ) {
    console.log("\n--hold: browsers left open. Ctrl+C to finish.");
    await new Promise(() => {});
  }
} catch ( err ) {
  failed++;
  console.error(`\nRUN FAILED: ${err.message}`);
  if ( err.stack ) console.error(err.stack.split("\n").slice(1, 4).join("\n"));
  if ( gm ) console.error(`\n--- GM console tail ---\n${gm.tail(30)}`);
} finally {
  for ( const session of players ) await session.close().catch(() => {});
  if ( gm ) await gm.close({ returnToSetup: true }).catch(() => {});
  await server.stop();
}

console.log(failed ? `\n${failed} failure(s).\n` : "\nAll green.\n");
process.exit(failed ? 1 : 0);

/**
 * Print suite reports and count failures.
 * @param {Record<string, {total: number, failed: number, cases: object[]}>} results
 * @param {string[]|null} filter
 * @returns {number}
 */
function report(results, filter) {
  let failures = 0;
  for ( const [suite, result] of Object.entries(results) ) {
    if ( filter && !filter.includes(suite) ) continue;
    console.log(`\n[${result.failed ? "FAIL" : " ok "}] ${suite} — ${result.total - result.failed}/${result.total}`);
    if ( result.skipped.length ) console.log(`       skipped, module not active: ${result.skipped.join(", ")}`);
    for ( const item of result.cases ) {
      if ( item.pass ) {
        console.log(`       ok  ${item.name}`);
        continue;
      }
      failures++;
      console.log(`       ->  ${item.name}`);
      for ( const line of String(item.detail).split("\n").slice(0, 5) ) if ( line.trim() ) console.log(`           ${line}`);
    }
  }
  return failures;
}
