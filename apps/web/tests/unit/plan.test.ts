import { describe, expect, it } from "vitest";
import type { Status } from "@/lib/chain";
import { amount, duration, parseAmount } from "@/lib/format";
import { stageOf } from "@/lib/stage";
import { countdown } from "@/components/PlanProgress";

const base: Status = {
  heirKey: null, attester: null, silencePeriod: 100, challengeWindow: 50, lawyerFallback: 200, unlockAt: 0,
  lastAlive: 1000, silenceEndsAt: 1100, attested: false, canStartClaim: false, claimStartedAt: null, transferFrom: null,
};
const withLawyer = { ...base, attester: "C" };
const claimed = { ...base, claimStartedAt: 1200, transferFrom: 1250 };

describe("stageOf follows the contract at each boundary", () => {
  it.each([
    [base, 1099, "active"], [base, 1100, "ready"],
    [withLawyer, 1100, "needs-lawyer"], [withLawyer, 1299, "needs-lawyer"], [withLawyer, 1300, "ready"],
    [{ ...withLawyer, attested: true }, 1099, "active"], [{ ...withLawyer, attested: true }, 1100, "ready"],
    [claimed, 1249, "waiting"], [claimed, 1250, "open"],
  ] as const)("%#", (status, now, stage) => expect(stageOf(status, now)).toBe(stage));
});

describe("the ring counts down the wait that matters now", () => {
  it("counts to the end of the quiet time", () => {
    expect(countdown(base, 1050)).toEqual({ left: 50, share: 0.5, label: "until a claim can start" });
  });
  it("counts the lawyer's fallback while waiting for them", () => {
    expect(countdown(withLawyer, 1150)).toMatchObject({ left: 150, share: 0.75 });
  });
  it("counts the time left to cancel a claim", () => {
    expect(countdown(claimed, 1225)).toMatchObject({ left: 25, share: 0.5, label: "left to cancel the claim" });
  });
  it("has nothing to count once a claim can start or the money can move", () => {
    expect(countdown(base, 1100)).toMatchObject({ left: 0, share: 0 });
    expect(countdown(claimed, 1300)).toMatchObject({ left: 0, label: "The beneficiary can receive" });
  });
  it("counts to the lock date if it outlasts every wait", () => {
    expect(countdown({ ...claimed, unlockAt: 1400 }, 1300)).toMatchObject({ left: 100, label: "until the lock date" });
  });
});

it.each([[0, "0 seconds"], [1, "1 second"], [60, "1 minute"], [3_661, "1 hour 1 minute"], [86_400, "1 day"],
  [86_460, "1 day"], [7_776_000, "90 days"], [-5, "0 seconds"]])(
  "duration(%i) is %s", (n, text) => expect(duration(n)).toBe(text));

it.each([["1", 10_000_000n], ["2.50", 25_000_000n], ["0.0000001", 1n], [" 3 ", 30_000_000n]])(
  "reads the amount %s", (text, raw) => expect(parseAmount(text)).toBe(raw));
it.each(["", "0", "0.00", "-1", "1e5", "1,000", "0.00000001", "abc", "1."])(
  "refuses the amount %j", (text) => expect(parseAmount(text)).toBeNull());

it("shows small and large amounts without rounding", () => {
  expect(amount(1n)).toMatch(/^0\.0000001 /);
  expect(amount(100_000_000n)).toMatch(/^10\.00 /);
  expect(amount(12_345_678_900_000n)).toMatch(/^1,234,567\.89 /);
});
