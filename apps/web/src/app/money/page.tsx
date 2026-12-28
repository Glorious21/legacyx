"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CardFan } from "@/components/cards/FundCard";
import { MoneyPlanner } from "@/components/money/MoneyPlanner";
import { SignIn } from "@/components/SignIn";
import { Button, ErrorNote, Loading } from "@/components/ui";
import { useFunds } from "@/components/useFunds";
import type { Session } from "@/lib/passkey";
import { loadSaved, saveSession } from "@/lib/saved";

export default function MoneyPage() {
  /** undefined while loading */
  const [session, setSession] = useState<Session | null>();
  const { pots, names, error, load, refresh, changed, rename } = useFunds(session);
  useEffect(() => setSession(loadSaved("owner")), []);

  if (session === undefined) return <div className="page"><Loading /></div>;
  if (session === null) {
    return (
      <div className="page welcome">
        <div className="stack">
          <h1>Plan your money</h1>
          <p>
            Give every part of your next payday a job: rent, food, savings, someone you love. First open an
            account. It unlocks with your fingerprint, face or screen lock, and only you can move what’s in it.
          </p>
          <SignIn allowCreate onSession={(next) => { saveSession("owner", next); setSession(next); }} />
        </div>
        <CardFan />
      </div>
    );
  }
  return (
    <div className="page">
      <h1>Plan your money</h1>
      <p>Split your payday into funds. Nothing moves until you say so.</p>
      {pots.length > 0
        ? <MoneyPlanner session={session} pots={pots} names={names} load={load} onNamed={rename} onChanged={changed} />
        : error ? <><ErrorNote>{error}</ErrorNote><Button onClick={() => void refresh()}>Try again</Button></>
          : <Loading label="Loading your funds…" />}
      <Link href="/plan" className="button plain">Open my funds</Link>
    </div>
  );
}
