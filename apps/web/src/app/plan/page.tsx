"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { PotPlan } from "@/components/PotPlan";
import { BudgetPlanner } from "@/components/BudgetPlanner";
import { BackupPasskeys } from "@/components/BackupPasskeys";
import { NewPot, PotList, potName, type PotNames } from "@/components/Pots";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, Loading } from "@/components/ui";
import type { Session } from "@/lib/passkey";
import { loadPots, type Pot } from "@/lib/pots";
import { loadPotNames, loadSaved, savePotNames, saveSession } from "@/lib/saved";

export default function PlanPage() {
  /** undefined while loading */
  const [session, setSession] = useState<Session | null>();
  const [selected, setSelected] = useState("");
  const [pots, setPots] = useState<Pot[]>([]);
  const [names, setNames] = useState<PotNames>({});
  /** The pot an email linked to, until it is found. */
  const [wanted, setWanted] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadSaved("owner");
    setNames(loadPotNames());
    const linked = location.hash.slice(1);
    if (StrKey.isValidContract(linked)) setWanted(linked);
    setSelected(saved?.account ?? "");
    setSession(saved);
  }, []);

  const refresh = useCallback(async () => {
    if (!session) return;
    // The open pot loads and reports errors by itself, so a failure here keeps the last list.
    const found = await loadPots(session).catch(() => null);
    if (found) setPots(found);
  }, [session]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Until the linked pot is open, nothing else is shown: a check-in on another pot wouldn't cancel its claim.
  useEffect(() => {
    if (!wanted || !session) return;
    let stopped = false;
    const finish = (problem: string | null) => {
      if (stopped) return;
      if (!problem) setSelected(wanted);
      setLinkError(problem);
      setWanted("");
      history.replaceState(null, "", location.pathname);
    };
    loadPots(session).then(
      (found) => finish(found.some((pot) => pot.account === wanted) ? null
        : "The link you opened is for a different account. To open that one, sign out and use its passkey."),
      () => finish("We couldn’t open the fund in your link. Check each of your funds below."));
    return () => { stopped = true; };
  }, [wanted, session]);

  const open = useMemo<Session | null>(
    () => (session ? { ...session, account: selected } : null), [session, selected]);

  const signIn = (next: Session) => {
    saveSession("owner", next);
    setPots([]);
    setSelected(next.account);
    setSession(next);
  };
  const signOut = () => {
    saveSession("owner", null);
    setPots([]);
    setSession(null);
  };

  if (session === undefined) return <div className="page"><Loading /></div>;
  if (session === null || open === null) {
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
  if (wanted) return <div className="page"><Loading label="Opening the fund in your link…" /></div>;
  const others = pots.filter((pot) => pot.account !== selected);
  return (
    <div className="page">
      <ErrorNote>{linkError}</ErrorNote>
      {pots.length > 1 && <PotList pots={pots} names={names} selected={selected} onSelect={setSelected} />}
      <PotPlan key={selected} session={open} draftKey={selected === session.account ? "" : selected}
        shortcuts={others.map((pot) => ({ name: potName(names, pot), account: pot.account }))}
        onChanged={refresh} />
      {pots.length > 0 && <BudgetPlanner session={session} pots={pots} names={names} onChanged={refresh} />}
      <div className="columns">
        {pots.length > 0 && (
          <NewPot session={session} count={pots.length} onMade={(account, name) => {
            const next = { ...names, [account]: name };
            savePotNames(next);
            setNames(next);
            setSelected(account);
            void refresh();
            window.scrollTo(0, 0);
          }} />
        )}
        {pots.length > 0 && <BackupPasskeys session={session} pots={pots} onChanged={refresh} />}
      </div>
      <div className="page-end"><Button kind="plain" onClick={signOut}>Sign out on this device</Button></div>
    </div>
  );
}
