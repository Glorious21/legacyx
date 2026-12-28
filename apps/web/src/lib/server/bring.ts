import "server-only";
import { BASE_DOMAIN, CIRCLE_API, readMessage } from "../cctp";
import { fromHex } from "../bytes";
import { isMinted, mintAndForward } from "./relay";
import { RelayRefused } from "./relay-guard";

type CircleMessage = { message: string; attestation: string; status: string };
export type BringState =
  | { state: "waiting" }
  | { state: "done"; account: string; amount: string; hash: string | null };

async function lookUp(burnHash: string): Promise<CircleMessage | null> {
  const response = await fetch(`${CIRCLE_API}/messages/${BASE_DOMAIN}?transactionHash=${burnHash}`, {
    cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Circle answered ${response.status}`);
  const { messages } = (await response.json()) as { messages?: CircleMessage[] };
  const found = messages?.[0];
  return found?.status === "complete" && /^0x[0-9a-f]+$/i.test(found.attestation) ? found : null;
}

/**
 * Delivers a finished burn to its account. Anyone may call this for any transfer: the recipient
 * is fixed inside the message Circle signed, and the network accepts each message only once.
 */
export async function finishTransfer(burnHash: unknown): Promise<BringState> {
  if (typeof burnHash !== "string" || !/^0x[0-9a-f]{64}$/i.test(burnHash)) {
    throw new RelayRefused("That isn't a transaction ID from Base. It starts with 0x.");
  }
  const found = await lookUp(burnHash);
  if (!found) return { state: "waiting" };
  let transfer;
  try {
    transfer = readMessage(found.message);
  } catch (err) {
    throw new RelayRefused(err instanceof Error ? err.message : "This transfer couldn't be read.");
  }
  // Circle counts in 6 decimals and Stellar in 7.
  const done = { state: "done" as const, account: transfer.recipient, amount: (transfer.amount * 10n).toString() };
  if (await isMinted(transfer.nonce)) return { ...done, hash: null };
  try {
    const { hash } = await mintAndForward(fromHex(found.message.slice(2)), fromHex(found.attestation.slice(2)));
    return { ...done, hash };
  } catch (err) {
    // Another tab may have delivered it a moment ago.
    if (await isMinted(transfer.nonce)) return { ...done, hash: null };
    throw err;
  }
}
