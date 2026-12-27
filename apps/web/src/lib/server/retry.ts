import "server-only";

export const BUSY = Symbol("busy");

export type Clock = { now: () => number; sleep: (ms: number) => Promise<void>; random: () => number };

const realClock: Clock = {
  now: Date.now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
};

/**
 * Repeats `attempt` while it answers BUSY, and answers BUSY itself once `deadline` passes.
 * The pause is random so that servers sharing the relayer don't keep colliding.
 */
export async function retryWhileBusy<T>(
  attempt: () => Promise<T | typeof BUSY>, deadline: number, clock: Clock = realClock,
): Promise<T | typeof BUSY> {
  for (;;) {
    const result = await attempt();
    if (result !== BUSY) return result;
    const pause = 1_000 + clock.random() * 2_000;
    if (clock.now() + pause >= deadline) return BUSY;
    await clock.sleep(pause);
  }
}
