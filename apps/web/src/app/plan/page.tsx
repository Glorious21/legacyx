"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PotPlan } from "@/components/PotPlan";
import { BackupPasskeys } from "@/components/BackupPasskeys";
import { NewPot, PotList, potName, type PotNames } from "@/components/Pots";
import { SignIn } from "@/components/SignIn";
import { Button } from "@/components/ui";
import type { Session } from "@/lib/passkey";
import { loadPots, type Pot } from "@/lib/pots";
import { loadPotNames, loadSaved, savePotNames, saveSession } from "@/lib/saved";

export default function PlanPage() {
  /** undefined while loading */
  const [session, setSession] = useState<Session | null>();
  const [selected, setSelected] = useState("");
  const [pots, setPots] = useState<Pot[]>([]);
  const [names, setNames] = useState<PotNames>({});

  useEffect(() => {
    const saved = loadSaved("owner");
    setNames(loadPotNames());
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

  if (session === undefined) return <div className="page"><p role="status">Loading…</p></div>;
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
  const others = pots.filter((pot) => pot.account !== selected);
  return (
    <div className="page">
      {pots.length > 1 && <PotList pots={pots} names={names} selected={selected} onSelect={setSelected} />}
      <PotPlan key={selected} session={open} draftKey={selected === session.account ? "" : selected}
        shortcuts={others.map((pot) => ({ name: potName(names, pot), account: pot.account }))}
        onChanged={refresh} />
      {(pots.length > 1 || pots[0]?.plan) && (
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
      <Button kind="plain" onClick={signOut}>Sign out on this device</Button>
    </div>
  );
}
