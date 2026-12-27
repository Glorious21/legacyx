import { expect, test } from "vitest";
import { BUSY, retryWhileBusy, type Clock } from "@/lib/server/retry";

function fakeClock(): Clock & { pauses: number[] } {
  let time = 0;
  const pauses: number[] = [];
  return {
    pauses,
    now: () => time,
    sleep: async (ms) => { pauses.push(ms); time += ms; },
    random: () => 0.5,
  };
}

test("keeps trying, with a pause each time, until the relayer is free", async () => {
  const clock = fakeClock();
  let calls = 0;
  const result = await retryWhileBusy(async () => (++calls < 6 ? BUSY : "sent"), 60_000, clock);
  expect(result).toBe("sent");
  expect(clock.pauses).toEqual([2_000, 2_000, 2_000, 2_000, 2_000]);
});

test("gives up at the deadline", async () => {
  const clock = fakeClock();
  expect(await retryWhileBusy(async () => BUSY, 10_000, clock)).toBe(BUSY);
  expect(clock.now()).toBeLessThan(10_000);
});

test("never repeats a call that failed for another reason", async () => {
  let calls = 0;
  const refused = retryWhileBusy(async () => { calls++; throw new Error("refused"); }, 60_000, fakeClock());
  await expect(refused).rejects.toThrow("refused");
  expect(calls).toBe(1);
});
