import { expect, test } from "vitest";
import { passkeyDomain } from "@/lib/passkey";

const MAIN = "https://legacyx.lifestyle";

test.each([
  ["legacyx.lifestyle", MAIN, "legacyx.lifestyle"],
  ["www.legacyx.lifestyle", MAIN, "legacyx.lifestyle"],
  ["legacyx-app.vercel.app", MAIN, "legacyx-app.vercel.app"],
  ["fakelegacyx.lifestyle", MAIN, "fakelegacyx.lifestyle"],
  ["localhost", "", "localhost"],
])("a passkey made on %s with main site '%s' belongs to %s", (hostname, main, expected) => {
  expect(passkeyDomain(hostname, main)).toBe(expected);
});
