"use client";
import type { Status } from "@/lib/chain";
import { dateTime, duration } from "@/lib/format";
import { stageOf, type Stage } from "@/lib/stage";
import { CountdownRing } from "./CountdownRing";
import { StageTrack } from "./StageTrack";

export type Countdown = {
  /** Seconds left in the wait that matters now, or 0 if nothing is being waited for. */
  left: number;
  /** Share of that wait still to go, from 0 to 1. */
  share: number;
  label: string;
};

const share = (left: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, left / total)) : 0);

/** The wait that matters at this stage, for the ring on every plan page. */
export function countdown(status: Status, now: number): Countdown {
  const stage = stageOf(status, now);
  const locked = status.unlockAt - now;
  switch (stage) {
    case "active": {
      const left = status.silenceEndsAt - now;
      return { left, share: share(left, status.silencePeriod), label: "until a claim can start" };
    }
    case "needs-lawyer": {
      const left = status.silenceEndsAt + status.lawyerFallback - now;
      return { left, share: share(left, status.lawyerFallback), label: "until a claim can start without the lawyer" };
    }
    case "waiting": {
      const end = status.transferFrom ?? now;
      const left = end - now;
      return { left, share: share(left, end - (status.claimStartedAt ?? now)), label: "left to cancel the claim" };
    }
    case "ready":
      return { left: 0, share: 0, label: "A claim can start" };
    case "open":
      return locked > 0
        ? { left: locked, share: 1, label: "until the lock date" }
        : { left: 0, share: 0, label: "The beneficiary can receive" };
  }
}

export function PlanProgress({ status, now }: { status: Status; now: number }) {
  const ring = countdown(status, now);
  return (
    <div className="progress">
      <StageTrack stage={stageOf(status, now)} lawyer={status.attester !== null} />
      <div className="progress-body">
        <CountdownRing share={ring.share} value={ring.left > 0 ? duration(ring.left).split(" ").slice(0, 2).join(" ") : "Now"} label={ring.label} />
        <dl>
          <div><dt>Last check-in</dt><dd>{dateTime(status.lastAlive)}</dd></div>
          <div>
            <dt>A claim can start</dt>
            <dd>
              after {duration(status.silencePeriod)} without a check-in
              {status.attester && `, once the lawyer confirms. If the lawyer never answers, ${duration(status.lawyerFallback)} later`}
            </dd>
          </div>
          <div><dt>Time to cancel a claim</dt><dd>{duration(status.challengeWindow)}</dd></div>
          {status.unlockAt > 0 && <div><dt>Locked until</dt><dd>{dateTime(status.unlockAt)}</dd></div>}
        </dl>
      </div>
    </div>
  );
}

/** What the current stage means to someone other than the owner. */
export function stageForOthers(stage: Stage, status: Status, now: number): string {
  switch (stage) {
    case "active":
      return `The owner checked in recently. If they don’t check in again, a claim can start in ${duration(status.silenceEndsAt - now)}.`;
    case "needs-lawyer":
      return "The owner has missed their check-in. The next step is for the lawyer to confirm what happened.";
    case "ready":
      return "The owner hasn’t checked in for long enough. A claim can start now.";
    case "waiting":
      return `A claim is open. The owner can still cancel it. If they don't, the money can move in ${duration((status.transferFrom ?? now) - now)}.`;
    case "open":
      return "The waiting period is over. The beneficiary can receive the money.";
  }
}
