import type { Status } from "./chain";

/**
 * Where a plan stands, worked out the same way as the contract:
 * - active: the owner checked in recently enough
 * - needs-lawyer: quiet long enough, but the lawyer hasn't confirmed
 * - ready: anyone can start the claim
 * - waiting: a claim is open and the owner can still cancel
 * - open: the heir can receive the money
 */
export type Stage = "active" | "needs-lawyer" | "ready" | "waiting" | "open";

export function stageOf(status: Status, now: number): Stage {
  if (status.transferFrom !== null) return now >= status.transferFrom ? "open" : "waiting";
  if (now < status.silenceEndsAt) return "active";
  const lawyerOk = status.attester === null || status.attested ||
    now >= status.silenceEndsAt + status.lawyerFallback;
  return lawyerOk ? "ready" : "needs-lawyer";
}
