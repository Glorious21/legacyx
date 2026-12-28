"use client";
import { useState } from "react";
import { useAction, useNow, usePlan } from "@/components/hooks";
import { FundCard } from "@/components/cards/FundCard";
import { Confetti } from "@/components/Confetti";
import { HeirMoney } from "@/components/HeirMoney";
import { LetterReader } from "@/components/LetterReader";
import { PlanProgress, stageForOthers } from "@/components/PlanProgress";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, Loading, OutcomeNote, type Outcome } from "@/components/ui";
import { usePerson } from "@/components/usePerson";
import { claim, startClaim } from "@/lib/chain";
import { explorerContract } from "@/lib/config";
import { amount, dateTime } from "@/lib/format";
import { saveClaim } from "@/lib/saved";
import { stageOf } from "@/lib/stage";

const TITLES = {
  active: "Nothing to do right now",
  "needs-lawyer": "Waiting for the lawyer",
  ready: "You can start a claim",
  waiting: "The waiting period has started",
  open: "You can receive the money",
};

export default function HeirPage() {
  const { plan, session, signIn } = usePerson("heir");
  const { data, error: loadError, refresh } = usePlan(plan);
  const now = useNow();
  const { busy, error, run } = useAction();
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [received, setReceived] = useState<bigint | null>(null);

  if (!plan) return <div className="page narrow"><h1>This address is incomplete</h1><p>Open the full link you were sent.</p></div>;
  if (!data) return <div className="page narrow">{loadError ? <ErrorNote>{loadError}</ErrorNote> : <Loading />}</div>;

  const { status, balance } = data;
  const stage = stageOf(status, now);
  const isHeir = session !== null && session.keyData === status.heirKey;

  const start = () => run("start", async () => {
    const { hash } = await startClaim(plan);
    setOutcome({ text: "The claim has started.", hash });
    await refresh();
  });
  const receive = () => run("claim", async () => {
    if (!session) return;
    const { hash } = await claim(session, plan, balance);
    saveClaim(plan, hash);
    setReceived(balance);
    window.scrollTo(0, 0);
    setOutcome({ text: "The money is in your account.", hash });
    await refresh();
  });

  if (received !== null) {
    return (
      <div className="page narrow">
        <section className="state received">
          <Confetti />
          <div className="received-card" aria-hidden="true"><FundCard metal="gold" name="Yours" amount={amount(received)} /></div>
          <h1>You received {amount(received)}</h1>
          <p>It’s in your own account now. Only your passkey can move it.</p>
        </section>
        <OutcomeNote outcome={outcome} />
        {session && <LetterReader session={session} plan={plan} />}
        {session && <HeirMoney session={session} />}
        {session && <p><a href={explorerContract(session.account)} target="_blank" rel="noreferrer">See your account on Stellar</a></p>}
      </div>
    );
  }

  return (
    <div className="page narrow">
      <section className={`state ${stage}`} data-testid="stage" data-stage={stage}>
        <h1>{TITLES[stage]}</h1>
        <p>{stageForOthers(stage, status, now)}</p>
        {stage === "active" && now < status.unlockAt && <p>The owner also locked the money until {dateTime(status.unlockAt)}.</p>}
        <PlanProgress status={status} now={now} />
      </section>
      <ErrorNote>{error ?? loadError}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      <p>In the account: <strong>{amount(balance)}</strong></p>
      {stage === "ready" && (
        <>
          <p>If the owner turned on email reminders, we’ll tell them straight away. If they’re still here, they can cancel the claim.</p>
          <Button onClick={start} working={busy === "start" && "Starting…"}>Start the claim</Button>
        </>
      )}
      {stage === "open" && isHeir && (balance > 0n
        ? <Button onClick={receive} working={busy === "claim" && "Moving the money…"}>Receive {amount(balance)}</Button>
        : <>
            <p>There’s no money left in this account.</p>
            <LetterReader session={session} plan={plan} />
          </>)}
      {stage === "open" && isHeir && <HeirMoney session={session} />}
      {!isHeir && (
        <>
          <h2>Are you the beneficiary?</h2>
          <p>{session ? "The passkey saved here isn’t the one in this plan." : "Sign in with the passkey you made when you accepted the invite."}</p>
          <SignIn onSession={signIn} />
        </>
      )}
    </div>
  );
}
