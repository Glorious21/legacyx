"use client";
import { invites } from "@/lib/api";
import { createPlan } from "@/lib/chain";
import type { PlanRef } from "@/lib/invite-types";
import { personProblem, unlockProblem, unlockTime } from "@/lib/plan-checks";
import type { Session } from "@/lib/passkey";
import type { Draft } from "@/lib/saved";
import { useAction } from "./hooks";
import { InvitePerson } from "./InvitePerson";
import { Button, ErrorNote } from "./ui";

const DAY = 86_400;
/** Demo timing, in seconds. Shown to the user in words below. */
const DEMO = { silence: 60, challenge: 60, fallback: 300 };

const choices = {
  silenceDays: [[30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "1 year"]],
  challengeDays: [[7, "7 days"], [14, "14 days"], [30, "30 days"], [60, "60 days"]],
  fallbackDays: [[90, "90 days"], [180, "6 months"], [365, "1 year"]],
} as const;

type Props = {
  session: Session;
  draft: Draft;
  onDraft: (change: Partial<Draft>) => void;
  onCreated: (plan: PlanRef, hash: string) => void;
};

export function PlanSetup({ session, draft, onDraft, onCreated }: Props) {
  const { busy, error, run } = useAction();
  const lawyerReady = !draft.wantsLawyer || Boolean(draft.lawyer?.confirmed);
  const dateProblem = unlockProblem(draft.unlockDate);
  const ready = Boolean(draft.heir?.confirmed) && lawyerReady && !dateProblem;

  const create = () => run("create", async () => {
    const heir = draft.heir;
    if (!heir?.confirmed) return;
    const lawyer = draft.wantsLawyer ? draft.lawyer : undefined;
    const { plan, hash } = await createPlan(session, heir.confirmed.keyData, {
      attester: lawyer?.confirmed?.account ?? null,
      silence: draft.demo ? DEMO.silence : draft.silenceDays * DAY,
      challenge: draft.demo ? DEMO.challenge : draft.challengeDays * DAY,
      fallback: draft.demo ? DEMO.fallback : draft.fallbackDays * DAY,
      unlockAt: unlockTime(draft.unlockDate),
    });
    // The plan is already on-chain. If this fails, the owner can still send the links by hand.
    await Promise.allSettled([heir, lawyer].map((person) =>
      person && invites.complete(person.token, person.ownerKey, plan.account, plan.ruleId)));
    onCreated(plan, hash);
  });

  const select = (field: keyof typeof choices, label: string, hint: string) => (
    <label className="field">
      {label}
      <select value={draft[field]}
        onChange={(event) => onDraft({ [field]: Number(event.target.value) })}>
        {choices[field].map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
      <span className="hint">{hint}</span>
    </label>
  );

  return (
    <>
      <h1>Make your plan</h1>
      <ol className="setup">
        <li>
          <h2>Choose who benefits</h2>
          <InvitePerson role="heir" invited={draft.heir} onChange={(heir) => onDraft({ heir })}
            check={(person) => personProblem("heir", person, {
              ownerKey: session.keyData, lawyerAccount: draft.wantsLawyer ? draft.lawyer?.confirmed?.account : null,
            })} />
        </li>
        <li>
          <h2>Decide about a lawyer</h2>
          <label className="check">
            <input type="checkbox" checked={draft.wantsLawyer}
              onChange={(event) => onDraft({ wantsLawyer: event.target.checked })} />
            A lawyer must confirm before a claim can start
          </label>
          {draft.wantsLawyer && (
            <InvitePerson role="lawyer" invited={draft.lawyer} onChange={(lawyer) => onDraft({ lawyer })}
              check={(person) => personProblem("lawyer", person, {
                ownerKey: session.keyData, heirAccount: draft.heir?.confirmed?.account,
              })} />
          )}
        </li>
        <li>
          <h2>Set the timing</h2>
          <label className="check">
            <input type="checkbox" checked={draft.demo}
              onChange={(event) => onDraft({ demo: event.target.checked })} />
            Demo timing: a claim can start after 1 minute, with 1 minute to cancel it. The lawyer has 5 minutes to answer.
          </label>
          {draft.demo ? <p>To choose your own times, untick demo timing.</p> : (
            <>
              {select("silenceDays", "How often will you check in?", "Check in at least this often. After that, a claim can start.")}
              {select("challengeDays", "How long should you have to stop a claim?", "Your beneficiary waits this long after a claim starts.")}
              {draft.wantsLawyer &&
                select("fallbackDays", "What if the lawyer never answers?", "After this much longer, a claim can start without them.")}
            </>
          )}
          <label className="field">
            Lock until a date (optional)
            <input type="date" value={draft.unlockDate}
              onChange={(event) => onDraft({ unlockDate: event.target.value })} />
            <span className="hint">For example, the day your beneficiary turns 18. Anyone can see this date on Stellar.</span>
          </label>
          <ErrorNote>{dateProblem}</ErrorNote>
        </li>
        <li>
          <h2>Start the plan</h2>
          {!ready && (
            <p>{!draft.heir?.confirmed ? "Confirm your beneficiary first."
              : !lawyerReady ? "Confirm your lawyer first, or untick that step." : "Fix the lock date first."}</p>
          )}
          <ErrorNote>{error}</ErrorNote>
          <Button onClick={create} disabled={!ready} working={busy && "Starting your plan…"}>
            Start the plan
          </Button>
        </li>
      </ol>
    </>
  );
}
