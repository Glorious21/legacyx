import "server-only";
import { type Keypair, rpc, type Transaction, xdr } from "@stellar/stellar-sdk";

type Found = Exclude<rpc.Api.GetTransactionResponse, rpc.Api.GetMissingTransactionResponse>;
export type Outcome = Found | "lost" | "unknown";

export type Lookups = {
  transaction: (hash: string) => Promise<rpc.Api.GetTransactionResponse>;
  /** The account's last used sequence number, and the ledger that was read from. */
  sequence: () => Promise<{ used: bigint; ledger: number }>;
  /** Sends the same signed transaction again. It can still land only once. */
  resend: () => Promise<void>;
  sleep: () => Promise<void>;
};

const CHECKS = 50;
/** A full network drops a waiting transaction after about four ledgers, or 20 seconds. */
const RESEND_EVERY = 5;

/**
 * Waits for a transaction to land. "lost" means it never can, so the call is safe to make again:
 * either its time ran out, or another transaction used its sequence number. Each is only certain
 * once the history that was searched reaches that moment, as different nodes may answer.
 * `expires` is in Unix seconds.
 */
export async function confirm(hash: string, sequence: bigint, expires: number, lookups: Lookups): Promise<Outcome> {
  let usedBy: number | null = null;
  for (let check = 0; check < CHECKS; check++) {
    const found = await lookups.transaction(hash);
    if (found.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return found;
    if (Number(found.latestLedgerCloseTime) > expires) return "lost";
    if (usedBy === null) {
      const { used, ledger } = await lookups.sequence();
      if (used >= sequence) usedBy = ledger;
    } else if (found.latestLedger >= usedBy) {
      return "lost";
    }
    if (check % RESEND_EVERY === RESEND_EVERY - 1) await lookups.resend();
    await lookups.sleep();
  }
  return "unknown";
}

export function networkLookups(server: rpc.Server, account: Keypair, tx: Transaction): Lookups {
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: account.xdrAccountId() }));
  return {
    transaction: (hash) => server.getTransaction(hash),
    sequence: async () => {
      const { entries, latestLedger } = await server.getLedgerEntries(key);
      const data = entries[0]?.val;
      return { used: data?.type === "account" ? data.account.seqNum : 0n, ledger: latestLedger };
    },
    // Only a nudge: whatever the answer, the transaction lookups decide what happened.
    resend: () => server.sendTransaction(tx).then(() => undefined, () => undefined),
    sleep: () => new Promise((resolve) => setTimeout(resolve, 1_000)),
  };
}
