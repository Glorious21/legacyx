import "server-only";
import { type Keypair, rpc, xdr } from "@stellar/stellar-sdk";

type Found = Exclude<rpc.Api.GetTransactionResponse, rpc.Api.GetMissingTransactionResponse>;
export type Outcome = Found | "replaced" | "unknown";

export type Lookups = {
  transaction: (hash: string) => Promise<rpc.Api.GetTransactionResponse>;
  /** The account's last used sequence number, and the ledger that was read from. */
  sequence: () => Promise<{ used: bigint; ledger: number }>;
  sleep: () => Promise<void>;
};

const CHECKS = 40;

/**
 * Waits for a transaction to land. "replaced" means another one used its sequence number, so it
 * never can and is safe to send again. That is only certain once the transaction history also
 * reaches the ledger where the number was used, as lookups may be answered by different nodes.
 */
export async function confirm(hash: string, sequence: bigint, lookups: Lookups): Promise<Outcome> {
  let usedBy: number | null = null;
  for (let check = 0; check < CHECKS; check++) {
    const found = await lookups.transaction(hash);
    if (found.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return found;
    if (usedBy === null) {
      const { used, ledger } = await lookups.sequence();
      if (used >= sequence) usedBy = ledger;
    } else if (found.latestLedger >= usedBy) {
      return "replaced";
    }
    await lookups.sleep();
  }
  return "unknown";
}

export function networkLookups(server: rpc.Server, account: Keypair): Lookups {
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: account.xdrAccountId() }));
  return {
    transaction: (hash) => server.getTransaction(hash),
    sequence: async () => {
      const { entries, latestLedger } = await server.getLedgerEntries(key);
      const data = entries[0]?.val;
      return { used: data?.type === "account" ? data.account.seqNum : 0n, ledger: latestLedger };
    },
    sleep: () => new Promise((resolve) => setTimeout(resolve, 1_000)),
  };
}
