"use client";
import { useState } from "react";
import { useAction, useNow, usePlan } from "@/components/hooks";
import { PlanProgress, stageForOthers } from "@/components/PlanProgress";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "@/components/ui";
import { usePerson } from "@/components/usePerson";
import { attest } from "@/lib/chain";
import { stageOf } from "@/lib/stage";

export default function LawyerPage() {
  const { plan, session, signIn } = usePerson("lawyer");
  const { data, error: loadError, refresh } = usePlan(plan);
  const now = useNow();
  const { busy, error, run } = useAction();
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [sure, setSure] = useState(false);

  if (!plan) return <div className="page narrow"><h1>This address is incomplete</h1><p>Open the full link you were sent.</p></div>;
  if (!data) return <div className="page narrow">{loadError ? <ErrorNote>{loadError}</ErrorNote> : <p role="status">Loading…</p>}</div>;

  const { status } = data;
  const stage = stageOf(status, now);
  const isLawyer = session !== null && session.account === status.attester;

  const confirm = () => run("attest", async () => {
    if (!session) return;
    const { hash } = await attest(session, plan);
    setSure(false);
    setOutcome({ text: "You confirmed. The owner can still cancel by checking in.", hash });
    await refresh();
  });

  return (
    <div className="page narrow">
      <section className={`state ${stage}`} data-testid="stage" data-stage={stage}>
        <h1>{status.attested ? "You’ve confirmed" : "Confirm only if you’re sure"}</h1>
        <p>{stageForOthers(stage, status, now)}</p>
        <PlanProgress status={status} now={now} />
      </section>
      <ErrorNote>{error ?? loadError}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      {isLawyer && !status.attested && (
        <>
          <p>Confirming doesn’t move any money and doesn’t shorten any wait. If the owner checks in, your confirmation is cancelled.</p>
          <label className="check">
            <input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} />
            I have good reason to believe the owner has died or can no longer act
          </label>
          <Button onClick={confirm} disabled={!sure} working={busy && "Confirming…"}>Confirm</Button>
        </>
      )}
      {!isLawyer && (
        <>
          <h2>Are you the lawyer?</h2>
          <p>{status.attester === null ? "This plan has no lawyer at the moment."
            : session ? "The passkey saved here isn’t the one in this plan."
              : "Sign in with the passkey you made when you accepted the invite."}</p>
          {status.attester !== null && <SignIn onSession={signIn} />}
        </>
      )}
    </div>
  );
}
