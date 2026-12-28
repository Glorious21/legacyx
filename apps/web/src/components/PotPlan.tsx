"use client";
import { useCallback, useEffect, useState } from "react";
import { findPlan, getBalance } from "@/lib/chain";
import { describe } from "@/lib/errors";
import type { PlanRef } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { EMPTY_DRAFT, loadDraft, saveDraft, type Draft } from "@/lib/saved";
import { Dashboard } from "./Dashboard";
import { Money, type Shortcut } from "./Money";
import { PlanSetup } from "./PlanSetup";
import { Button, ErrorNote, Loading, type Outcome } from "./ui";

type Props = {
  /** The owner's passkey, with this pot's account. */
  session: Session;
  /** Where this pot's unfinished plan is kept in the browser. Empty for the main pot. */
  draftKey: string;
  shortcuts: Shortcut[];
  onChanged: () => void;
};

/** One pot: its plan if it has one, or the steps to make it. */
export function PotPlan({ session, draftKey, shortcuts, onChanged }: Props) {
  /** undefined while loading */
  const [plan, setPlan] = useState<PlanRef | null>();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState<Outcome>(null);

  useEffect(() => setDraft(loadDraft(draftKey)), [draftKey]);

  const load = useCallback(async () => {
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
    if (plan !== null) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      getBalance(session.account).then(setBalance, () => undefined);
    }, 5000);
    return () => clearInterval(timer);
  }, [session, plan]);

  const changeDraft = useCallback((change: Partial<Draft>) => {
    setDraft((current) => {
      const next = { ...current, ...change };
      saveDraft(next, draftKey);
      return next;
    });
  }, [draftKey]);

  if (plan === undefined) {
    return error
      ? <><ErrorNote>{error}</ErrorNote><Button onClick={load}>Try again</Button></>
      : <Loading label="Loading your plan…" />;
  }
  if (plan === null) {
    return (
      <>
        <PlanSetup session={session} draft={draft} onDraft={changeDraft}
          onCreated={(created, hash) => {
            setStarted({ text: "Your plan has started.", hash });
            setPlan(created);
            onChanged();
          }} />
        <Money session={session} balance={balance} shortcuts={shortcuts}
          onChanged={() => { void load(); onChanged(); }} />
      </>
    );
  }
  return (
    <Dashboard session={session} plan={plan} draft={draft} started={started} shortcuts={shortcuts}
      onDraft={changeDraft} onChanged={onChanged}
      onRemoved={() => {
        changeDraft({ heir: undefined, lawyer: undefined });
        setStarted(null);
        setPlan(null);
        onChanged();
      }} />
  );
}
