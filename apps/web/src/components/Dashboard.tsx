"use client";
import { useState } from "react";
import { invites } from "@/lib/api";
import { checkIn, removePlan, setLawyer, type Status } from "@/lib/chain";
import { dateTime, duration, shortAddress } from "@/lib/format";
import type { PlanRef } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { personProblem } from "@/lib/plan-checks";
import type { Draft } from "@/lib/saved";
import { stageOf, type Stage } from "@/lib/stage";
import { useAction, useNow, usePlan } from "./hooks";
import { InvitePerson } from "./InvitePerson";
import { LetterEditor } from "./LetterEditor";
import { Money, type Shortcut } from "./Money";
import { PlanProgress } from "./PlanProgress";
import { Reminders } from "./Reminders";
import { Button, ErrorNote, Loading, OutcomeNote, ShareLink, type Outcome } from "./ui";

type Props = {
  session: Session;
  plan: PlanRef;
  draft: Draft;
  started: Outcome;
  onDraft: (change: Partial<Draft>) => void;
  onRemoved: () => void;
  shortcuts: Shortcut[];
  /** Something about this pot changed on Stellar. */
  onChanged: () => void;
};

const initial = (name?: string) => name?.trim().charAt(0).toUpperCase() || "?";

/** A short label for the chip above the headline. */
const CHIP: Record<Stage, string> = {
  active: "All good",
  "needs-lawyer": "Action needed",
  ready: "Action needed",
  waiting: "Claim open",
  open: "Claim open",
};

function headline(stage: Stage, status: Status, now: number): { title: string; text: string } {
  switch (stage) {
    case "active":
      return {
        title: "You’re checked in. Only you can move your money.",
        text: `Check in before ${dateTime(status.silenceEndsAt)}. That’s ${duration(status.silenceEndsAt - now)} from now.`,
      };
    case "needs-lawyer":
      return { title: "You missed your check-in", text: "Your lawyer can now confirm, and then a claim can start. Check in to reset the clock." };
    case "ready":
      return { title: "You missed your check-in", text: "A claim can start at any moment. Check in to reset the clock." };
    case "waiting":
      return {
        title: "Someone started a claim",
        text: `Your beneficiary can take the money in ${duration((status.transferFrom ?? now) - now)}. Check in to cancel the claim.`,
      };
    case "open":
      return { title: "Your beneficiary can take the money now", text: "Check in to cancel the claim, if the money is still here." };
  }
}

export function Dashboard({ session, plan, draft, started, onDraft, onRemoved, shortcuts, onChanged }: Props) {
  const { data, error: loadError, refresh } = usePlan(plan);
  const now = useNow();
  const { busy, error, run } = useAction();
  const [outcome, setOutcome] = useState<Outcome>(started);
  const [changingLawyer, setChangingLawyer] = useState(false);
  const [previousLawyer, setPreviousLawyer] = useState<Draft["lawyer"]>();
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (!data) return loadError ? <ErrorNote>{loadError}</ErrorNote> : <Loading label="Loading your plan…" />;

  const { status, balance } = data;
  const stage = stageOf(status, now);
  const { title, text } = headline(stage, status, now);
  const link = (role: string) => `${location.origin}/${role}/${plan.account}/${plan.ruleId}`;
  const lawyerName = draft.lawyer?.confirmed?.account === status.attester ? draft.lawyer?.name : undefined;
  const nextLawyer = draft.lawyer?.confirmed;

  const act = (name: string, done: string, job: () => Promise<{ hash: string }>) =>
    run(name, async () => {
      const { hash } = await job();
      setOutcome({ text: done, hash });
      onChanged();
      await refresh();
    });
  const saveLawyer = () => act("lawyer", "Your lawyer was added. This also counted as a check-in.", async () => {
    const lawyer = draft.lawyer;
    if (!lawyer?.confirmed) throw new Error("Confirm your lawyer first.");
    const result = await setLawyer(session, plan, lawyer.confirmed.account);
    // Already on-chain. If this fails, the owner can still send the link by hand.
    await invites.complete(lawyer.token, lawyer.ownerKey, plan.account, plan.ruleId).catch(() => undefined);
    setChangingLawyer(false);
    return result;
  });
  const dropLawyer = () => act("lawyer", "Your lawyer was removed. This also counted as a check-in.", () =>
    setLawyer(session, plan, null));
  const remove = () => run("remove", async () => {
    await removePlan(session, plan);
    onRemoved();
  });

  return (
    <>
      <section className={`state ${stage}`} data-testid="stage" data-stage={stage}>
        <p className="chip">{CHIP[stage]}</p>
        <h1>{title}</h1>
        <p>{text}</p>
        <button type="button" className={stage === "active" ? "button lamp big" : "button lamp big urgent"} disabled={busy !== null} aria-busy={busy === "check-in"}
          onClick={() => act("check-in", "Checked in. The clock starts again from now.", () => checkIn(session, plan))}>
          {busy === "check-in" ? "Checking in…" : "I’m still here"}
        </button>
        <PlanProgress status={status} now={now} />
      </section>
      <ErrorNote>{error ?? loadError}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      <div className="columns">
        <Money session={session} balance={balance} shortcuts={shortcuts}
          onChanged={() => { void refresh(); onChanged(); }} />
        <section className="block">
          <h2>Your people</h2>
          <div className="person">
            <span className="avatar" aria-hidden="true">{initial(draft.heir?.name)}</span>
            <div className="person-text">
              <h3>{draft.heir?.name ?? "Your beneficiary"}</h3>
              <p className="role">Beneficiary · receives this fund</p>
            </div>
          </div>
          <ShareLink label="Their page. Ask them to save it" url={link("heir")} />
          <div className={status.attester ? "person" : "person empty"}>
            <span className="avatar" aria-hidden="true">{status.attester ? initial(lawyerName) : "+"}</span>
            <div className="person-text">
              <h3>{status.attester ? lawyerName ?? "Your lawyer" : "No lawyer"}</h3>
              <p className="role">{status.attester ? `Lawyer · account ${shortAddress(status.attester)}` : "Optional. Confirms before a claim can start"}</p>
            </div>
          </div>
          {status.attester && <ShareLink label="Their page" url={link("lawyer")} />}
          {changingLawyer ? (
            <>
              <InvitePerson role="lawyer" invited={draft.lawyer} onChange={(lawyer) => onDraft({ lawyer })}
                check={(person) => personProblem("lawyer", person, {
                  ownerKey: session.keyData, heirAccount: draft.heir?.confirmed?.account, heirKey: status.heirKey,
                })} />
              <div className="row">
                {nextLawyer && (
                  <Button onClick={saveLawyer} disabled={busy !== null} working={busy === "lawyer" && "Adding…"}>Add this lawyer</Button>
                )}
                <Button kind="plain" disabled={busy !== null}
                  onClick={() => { onDraft({ lawyer: previousLawyer }); setChangingLawyer(false); }}>
                  Never mind
                </Button>
              </div>
            </>
          ) : (
            <div className="row">
              <Button kind="plain" onClick={() => {
                setPreviousLawyer(draft.lawyer);
                onDraft({ lawyer: undefined });
                setChangingLawyer(true);
              }}>
                {status.attester ? "Change lawyer" : "Add a lawyer"}
              </Button>
              {status.attester && (
                <Button kind="plain" onClick={dropLawyer} disabled={busy !== null} working={busy === "lawyer" && "Removing…"}>
                  Remove lawyer
                </Button>
              )}
            </div>
          )}
        </section>
      </div>
      <Reminders session={session} plan={plan} />
      <LetterEditor session={session} plan={plan} />
      <section className="block danger-zone">
        <h2>Change beneficiary or stop the plan</h2>
        <p>To choose a different beneficiary or new timing, stop this plan and make another. Your money stays in your account.</p>
        {confirmRemove ? (
          <div className="row">
            <Button kind="danger" onClick={remove} disabled={busy !== null} working={busy === "remove" && "Stopping…"}>
              Yes, stop the plan
            </Button>
            <Button kind="plain" onClick={() => setConfirmRemove(false)}>Keep it</Button>
          </div>
        ) : (
          <Button kind="plain" onClick={() => setConfirmRemove(true)}>Stop the plan</Button>
        )}
      </section>
    </>
  );
}
