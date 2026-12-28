"use client";
import type { Status } from "@/lib/chain";
import { dateTime, duration } from "@/lib/format";
import { stageOf, type Stage } from "@/lib/stage";
import { Days } from "./Days";
import { StageTrack } from "./StageTrack";

const QUIET = 40, WAITING = 20;

export function dotsPassed(status: Status, now: number): number {
  if (status.claimStartedAt !== null && status.transferFrom !== null) {
    const length = Math.max(1, status.transferFrom - status.claimStartedAt);
    return QUIET + WAITING * Math.min(1, Math.max(0, (now - status.claimStartedAt) / length));
  }
  return QUIET * Math.min(1, Math.max(0, (now - status.lastAlive) / status.silencePeriod));
}

export function PlanProgress({ status, now }: { status: Status; now: number }) {
  return (
    <div className="progress">
      <StageTrack stage={stageOf(status, now)} lawyer={status.attester !== null} />
      <Days quiet={QUIET} waiting={WAITING} passed={dotsPassed(status, now)} columns={20} />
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
  );
}

/** What the current stage means to someone other than the owner. */
export function stageForOthers(stage: Stage, status: Status, now: number): string {
  switch (stage) {
    case "active":
      return `The owner checked in recently. If they stay quiet, a claim can start in ${duration(status.silenceEndsAt - now)}.`;
    case "needs-lawyer":
      return "The owner has gone quiet. The next step is for the lawyer to confirm what happened.";
    case "ready":
      return "The owner has gone quiet for long enough. A claim can start now.";
    case "waiting":
      return `A claim is open. The owner can still cancel it. If they don't, the money can move in ${duration((status.transferFrom ?? now) - now)}.`;
    case "open":
      return "The waiting period is over. The heir can receive the money.";
  }
}
