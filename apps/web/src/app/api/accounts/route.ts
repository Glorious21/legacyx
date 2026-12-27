import { isKeyData } from "@/lib/encoding";
import { route } from "@/lib/server/http";
import { deployAccount } from "@/lib/server/relay";
import { RelayRefused } from "@/lib/server/relay-guard";

export const maxDuration = 120;

export const POST = route("accounts", 10, async ({ keyData }) => {
  if (typeof keyData !== "string" || !isKeyData(keyData)) {
    throw new RelayRefused("This passkey couldn't be read. Try again.");
  }
  return deployAccount(keyData);
});
