import { defineConfig } from "vitest/config";

// The pure logic runs in plain Node: no DOM, no Foundry globals.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.mjs"]
  }
});
