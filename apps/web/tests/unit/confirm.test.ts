import { rpc } from "@stellar/stellar-sdk";
import { expect, test } from "vitest";
import { confirm, type Lookups } from "@/lib/server/confirm";

const { NOT_FOUND, SUCCESS } = rpc.Api.GetTransactionStatus;
const EXPIRES = 1_000;
const answer = (status: string, latestLedger: number, latestLedgerCloseTime = EXPIRES) =>
  ({ status, latestLedger, latestLedgerCloseTime }) as rpc.Api.GetTransactionResponse;

/** Plays back one transaction answer per check, repeating the last. */
function lookups(answers: rpc.Api.GetTransactionResponse[], used: bigint, ledger: number): Lookups {
  let next = 0;
  return {
    transaction: async () => answers[Math.min(next++, answers.length - 1)]!,
    sequence: async () => ({ used, ledger }),
    resend: async () => {},
    sleep: async () => {},
  };
}

test("reports a transaction that lands", async () => {
  const found = await confirm("a", 5n, EXPIRES, lookups([answer(NOT_FOUND, 10), answer(SUCCESS, 11)], 4n, 10));
  expect(found).toMatchObject({ status: SUCCESS });
});

test("spots a transaction whose sequence number went to another", async () => {
  expect(await confirm("a", 5n, EXPIRES, lookups([answer(NOT_FOUND, 11)], 5n, 11))).toBe("lost");
});

test("doesn't call it lost while the history is behind the account", async () => {
  const behind = [answer(NOT_FOUND, 10), answer(NOT_FOUND, 10), answer(NOT_FOUND, 10), answer(SUCCESS, 11)];
  expect(await confirm("a", 5n, EXPIRES, lookups(behind, 5n, 11))).toMatchObject({ status: SUCCESS });
});

test("says so when it can't tell", async () => {
  expect(await confirm("a", 5n, EXPIRES, lookups([answer(NOT_FOUND, 11)], 4n, 11))).toBe("unknown");
});

test("calls it lost once its time has passed, and not a second sooner", async () => {
  const late = [answer(NOT_FOUND, 11), answer(NOT_FOUND, 12, EXPIRES + 1)];
  expect(await confirm("a", 5n, EXPIRES, lookups(late, 4n, 11))).toBe("lost");
});

test("believes a transaction that landed, even if its time has since passed", async () => {
  const found = await confirm("a", 5n, EXPIRES, lookups([answer(SUCCESS, 20, EXPIRES + 50)], 5n, 20));
  expect(found).toMatchObject({ status: SUCCESS });
});

test("sends a dropped transaction again until it lands", async () => {
  let checks = 0, sent = 0;
  const found = await confirm("a", 5n, EXPIRES, {
    ...lookups([], 4n, 10),
    transaction: async () => { checks += 1; return answer(sent === 2 ? SUCCESS : NOT_FOUND, 10); },
    resend: async () => { sent += 1; },
  });
  expect(found).toMatchObject({ status: SUCCESS });
  expect([checks, sent]).toEqual([11, 2]);
});
