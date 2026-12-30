/**
 * How an aura looks on the map: a light wash with a glowing edge, in place of the hatching Foundry
 * draws over every region. Only this module's own regions are touched, and only the drawing.
 */

import { MODULE_ID } from "./config.mjs";

/** The strokes that make the edge, widest and faintest first: [width, opacity]. */
const EDGE = [[18, 0.07], [12, 0.1], [7, 0.18], [2.5, 0.95]];

const FILL = "0.13";

/** Each drawn aura's edge, by the region it outlines. */
const edges = new WeakMap();

let WashShader = null;

export function registerLook() {
  Hooks.on("drawRegion", draw);
  Hooks.on("refreshRegion", refresh);
}

function draw(region) {
  if ( !region.document.flags?.[MODULE_ID]?.region ) return;
  const mesh = region.layer._highlights?.children.find(c => c.region === region);
  if ( !mesh ) return; // Foundry draws it its own way
  WashShader ??= class extends foundry.canvas.rendering.shaders.RegionShader {
    static _createFragmentShader() {
      return super._createFragmentShader().replace("= tintAlpha", `= tintAlpha * ${FILL}`);
    }
  };
  mesh.setShaderClass(WashShader);
  mesh.alpha = 1;
  edges.set(region, mesh.addChild(new PIXI.Graphics())); // destroyed with the mesh
  outline(region);
}

function refresh(region, flags) {
  if ( flags.refreshGeometry || flags.refreshState ) outline(region);
}

/** Trace the edge again. Runs for each frame while the bearer moves, so it stays with the token. */
function outline(region) {
  const edge = edges.get(region);
  if ( !edge || edge.destroyed ) return;
  edge.clear();
  edge.tint = region.document.color;
  const scale = canvas.dimensions.uiScale;
  for ( const [width, alpha] of EDGE ) {
    edge.lineStyle({ width: width * scale, color: 0xFFFFFF, alpha, join: PIXI.LINE_JOIN.ROUND });
    region.animationState.polygonTree.drawShape(edge);
  }
}
