"use client";
import { useCallback, useEffect, useState } from "react";
import { Dashboard } from "@/components/Dashboard";
import { Money } from "@/components/Money";
import { PlanSetup } from "@/components/PlanSetup";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, type Outcome } from "@/components/ui";
import { findPlan, getBalance } from "@/lib/chain";
import { describe } from "@/lib/errors";
import type { PlanRef } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { EMPTY_DRAFT, loadDraft, loadSaved, saveDraft, saveSession, type Draft } from "@/lib/saved";

export default function PlanPage() {
  /** undefined while loading */
  const [session, setSession] = useState<Session | null>();
  const [plan, setPlan] = useState<PlanRef | null>();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<Outcome>(null);

  useEffect(() => {
    setDraft(loadDraft());
    setSession(loadSaved("owner"));
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    setError(null);
    try {
      const [found, held] = await Promise.all([findPlan(session.account), getBalance(session.account)]);
      setPlan(found);
      setBalance(held);
    } catch (err) {
      setError(describe(err));
    }
  }, [session]);
  useEffect(() => void load(), [load]);
  // Money can show up a moment after it was sent. Once a plan exists, the dashboard does this itself.
  useEffect(() => {
    if (!session || plan !== null) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      getBalance(session.account).then(setBalance, () => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [session, plan]);

  const changeDraft = useCallback((change: Partial<Draft>) => {
    setDraft((current) => {
      const next = { ...current, ...change };
      saveDraft(next);
      return next;
    });
  }, []);
  const signIn = (next: Session) => {
    saveSession("owner", next);
    setPlan(undefined);
    setSession(next);
  };
  const signOut = () => {
    saveSession("owner", null);
    setSession(null);
  };

  if (session === undefined) return <div className="page"><p role="status">Loading…</p></div>;
  if (session === null) {
    return (
      <div className="page narrow">
        <h1>Open your account</h1>
        <p>
          Your phone or computer will save a passkey, which you unlock with your fingerprint, face
          or screen lock. That passkey is the only key to your money, so use a device that backs it up.
        </p>
        <SignIn onSession={signIn} allowCreate />
      </div>
    );
  }
  return (
    <div className="page">
      {plan === undefined && (error
        ? <><ErrorNote>{error}</ErrorNote><Button onClick={load}>Try again</Button></>
        : <p role="status">Loading your plan…</p>)}
      {plan === null && (
        <>
          <PlanSetup session={session} draft={draft} onDraft={changeDraft}
            onCreated={(created, hash) => {
              setStarted({ text: "Your plan has started.", hash });
              setPlan(created);
            }} />
          <Money session={session} balance={balance} onChanged={load} />
        </>
      )}
      {plan && (
        <Dashboard session={session} plan={plan} draft={draft} started={started} onDraft={changeDraft}
          onRemoved={() => {
            changeDraft({ heir: undefined, lawyer: undefined });
            setStarted(null);
            setPlan(null);
          }} />
      )}
      <Button kind="plain" onClick={signOut}>Sign out on this device</Button>
    </div>
  );
}
