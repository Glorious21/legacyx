import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // Any valid address will do: these tests never reach the network.
    env: { NEXT_PUBLIC_RELAYER: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" },
  },
  resolve: {
    alias: {
      "@": path.join(import.meta.dirname, "src"),
      // Next swaps this marker out at build time. Tests run on the server side.
      "server-only": path.join(import.meta.dirname, "tests/unit/server-only.ts"),
    },
  },
});
