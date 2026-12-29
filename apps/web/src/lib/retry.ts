export const BUSY = Symbol("busy");

/** What Stellar's RPC server answers when too many simulations are waiting. Nothing has run, so asking again is safe. */
const RPC_QUEUE_FULL = -32004;

/** For `.catch()` on a simulation. The Stellar SDK throws the server's answer as it is, not as an Error. */
export function busyIfQueueFull(err: unknown): typeof BUSY {
  if ((err as { code?: number } | null)?.code === RPC_QUEUE_FULL) return BUSY;
  throw err;
}

export type Clock = { now: () => number; sleep: (ms: number) => Promise<void>; random: () => number };

const realClock: Clock = {
  now: Date.now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
};

/**
 * Repeats `attempt` while it answers BUSY, and answers BUSY itself once `deadline` passes.
 * The pause is random so that callers sharing a relayer or an RPC server don't keep colliding.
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
