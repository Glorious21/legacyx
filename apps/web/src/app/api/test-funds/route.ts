import { StrKey } from "@stellar/stellar-sdk";
import { route } from "@/lib/server/http";
import { sendTestFunds } from "@/lib/server/relay";
import { RelayRefused } from "@/lib/server/relay-guard";

export const maxDuration = 120;

export const POST = route("test-funds", 3, async ({ account }) => {
  if (typeof account !== "string" || !StrKey.isValidContract(account)) {
    throw new RelayRefused("That isn't an account address.");
  }
  return sendTestFunds(account);
});
