import { defineConfig } from "@playwright/test";

const PORT = 3100;
/** Set BASE_URL to test a deployed site instead of a local build. */
const deployed = process.env.BASE_URL;

/** Runs against real testnet contracts, so it needs .env.local and a build. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 45_000 },
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: deployed ?? `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: deployed ? undefined : {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { INVITES_FILE: "test-results/invites.json" },
  },
});
