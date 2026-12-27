import { rpc } from "@stellar/stellar-sdk";
import { expect, test } from "vitest";
import { confirm, type Lookups } from "@/lib/server/confirm";

const { NOT_FOUND, SUCCESS } = rpc.Api.GetTransactionStatus;
const answer = (status: string, latestLedger: number) =>
  ({ status, latestLedger }) as rpc.Api.GetTransactionResponse;

/** Plays back one transaction answer per check, repeating the last. */
function lookups(answers: rpc.Api.GetTransactionResponse[], used: bigint, ledger: number): Lookups {
  let next = 0;
  return {
    transaction: async () => answers[Math.min(next++, answers.length - 1)]!,
    sequence: async () => ({ used, ledger }),
    sleep: async () => {},
  };
}

test("reports a transaction that lands", async () => {
  const found = await confirm("a", 5n, lookups([answer(NOT_FOUND, 10), answer(SUCCESS, 11)], 4n, 10));
  expect(found).toMatchObject({ status: SUCCESS });
});

test("spots a transaction whose sequence number went to another", async () => {
  expect(await confirm("a", 5n, lookups([answer(NOT_FOUND, 11)], 5n, 11))).toBe("replaced");
});

test("doesn't call it replaced while the history is behind the account", async () => {
  const behind = [answer(NOT_FOUND, 10), answer(NOT_FOUND, 10), answer(NOT_FOUND, 10), answer(SUCCESS, 11)];
  expect(await confirm("a", 5n, lookups(behind, 5n, 11))).toMatchObject({ status: SUCCESS });
});

test("says so when it can't tell", async () => {
  expect(await confirm("a", 5n, lookups([answer(NOT_FOUND, 11)], 4n, 11))).toBe("unknown");
});
