import { isKeyData, MAX_POT } from "@/lib/encoding";
import { route } from "@/lib/server/http";
import { deployAccount } from "@/lib/server/relay";
import { RelayRefused } from "@/lib/server/relay-guard";

export const maxDuration = 120;

export const POST = route("accounts", 10, async ({ keyData, pot = 0 }) => {
  if (typeof keyData !== "string" || !isKeyData(keyData)) {
    throw new RelayRefused("This passkey couldn't be read. Try again.");
  }
  if (typeof pot !== "number" || !Number.isInteger(pot) || pot < 0 || pot > MAX_POT) {
    throw new RelayRefused(`You can have up to ${MAX_POT + 1} funds.`);
  }
  return deployAccount(keyData, pot);
});
