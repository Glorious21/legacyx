"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { PotPlan } from "@/components/PotPlan";
import { BackupPasskeys } from "@/components/BackupPasskeys";
import { CardFan } from "@/components/cards/FundCard";
import { NewPot, PotList, potName } from "@/components/Pots";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, Loading } from "@/components/ui";
import { useFunds } from "@/components/useFunds";
import type { Session } from "@/lib/passkey";
import { loadPots } from "@/lib/pots";
import { loadSaved, saveSession } from "@/lib/saved";

export default function PlanPage() {
  /** undefined while loading */
  const [session, setSession] = useState<Session | null>();
  const [selected, setSelected] = useState("");
  const { pots, names, refresh, changed, rename } = useFunds(session);
  /** The pot an email linked to, until it is found. */
  const [wanted, setWanted] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadSaved("owner");
    const linked = location.hash.slice(1);
    if (StrKey.isValidContract(linked)) setWanted(linked);
    setSelected(saved?.account ?? "");
    setSession(saved);
  }, []);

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
    setSelected(next.account);
    setSession(next);
  };
  const signOut = () => {
    saveSession("owner", null);
    setSession(null);
  };

  if (session === undefined) return <div className="page"><Loading /></div>;
  if (session === null || open === null) {
    return (
      <div className="page welcome">
        <div className="stack">
          <h1>Open your account</h1>
          <p>
            Your phone or computer will save a passkey, which you unlock with your fingerprint, face
            or screen lock. That passkey is the only key to your money, so use a device that backs it up.
          </p>
          <SignIn onSession={signIn} allowCreate />
        </div>
        <CardFan />
      </div>
    );
  }
  if (wanted) return <div className="page"><Loading label="Opening the fund in your link…" /></div>;
  const others = pots.filter((pot) => pot.account !== selected);
  return (
    <div className="page app">
      {pots.length > 0
        ? <PotList pots={pots} names={names} selected={selected} onSelect={setSelected} />
        : <div className="wallet"><Loading label="Loading your funds…" /></div>}
      <div className="open-fund">
        <ErrorNote>{linkError}</ErrorNote>
        <PotPlan key={selected} session={open} draftKey={selected === session.account ? "" : selected}
          shortcuts={others.map((pot) => ({ name: potName(names, pot), account: pot.account }))}
          onChanged={changed} />
        {pots.length > 0 && (
          <>
            <section className="block">
              <h2>Plan your income</h2>
              <p>Split your next payday between your funds, and make new ones for rent, food or savings.</p>
              <Link href="/money" className="button plain">Plan my money</Link>
            </section>
            <NewPot session={session} count={pots.length} onMade={(account, name) => {
              rename(account, name);
              setSelected(account);
              void refresh();
              window.scrollTo(0, 0);
            }} />
            <BackupPasskeys session={session} pots={pots} onChanged={changed} />
          </>
        )}
        <div className="page-end"><Button kind="plain" onClick={signOut}>Sign out on this device</Button></div>
      </div>
    </div>
  );
}
