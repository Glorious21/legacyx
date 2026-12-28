"use client";
import { useState } from "react";
import { post } from "@/lib/api";
import { MAX_POT } from "@/lib/encoding";
import { amount, dateTime } from "@/lib/format";
import type { Session } from "@/lib/passkey";
import type { Pot } from "@/lib/pots";
import { stageOf } from "@/lib/stage";
import { useAction, useNow } from "./hooks";
import { Button, ErrorNote } from "./ui";

export type PotNames = Record<string, string>;
export const potName = (names: PotNames, { account, index }: { account: string; index: number }): string =>
  names[account] ?? (index === 0 ? "Main pot" : `Pot ${index + 1}`);

function potState({ status }: Pot, now: number): { text: string; late: boolean } {
  if (!status) return { text: "No heir yet", late: false };
  const stage = stageOf(status, now);
  if (stage === "active") return { text: `Check in before ${dateTime(status.silenceEndsAt)}`, late: false };
  return { text: status.claimStartedAt === null ? "You missed a check-in" : "Someone started a claim", late: true };
}

type ListProps = { pots: Pot[]; names: PotNames; selected: string; onSelect: (account: string) => void };

/** Each pot has its own clock, so every one's state shows whichever pot is open. */
export function PotList({ pots, names, selected, onSelect }: ListProps) {
  const now = useNow();
  return (
    <nav className="pots" aria-label="Your pots">
      <ul>
        {pots.map((pot) => {
          const { text, late } = potState(pot, now);
          return (
            <li key={pot.account}>
              <button type="button" className={late ? "pot late" : "pot"} aria-current={pot.account === selected}
                onClick={() => onSelect(pot.account)}>
                <strong>{potName(names, pot)}</strong>
                <span>{amount(pot.balance)}</span>
                <span>{text}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint">Check in to each pot separately. One check-in doesn’t cover the others.</p>
    </nav>
  );
}

type NewProps = { session: Session; count: number; onMade: (account: string, name: string) => void };

export function NewPot({ session, count, onMade }: NewProps) {
  const [name, setName] = useState("");
  const { busy, error, run } = useAction();
  if (count > MAX_POT) return null;
  // A pot opens with the first passkey, so one made from a backup could never be opened if that's lost.
  if (session.mainKey) {
    return <p className="hint">You’re using a backup passkey. To make another pot, sign in with your first one.</p>;
  }
  const make = () => run("make", async () => {
    const { account } = await post<{ account: string }>("/api/accounts", { keyData: session.keyData, pot: count });
    onMade(account, name.trim());
    setName("");
  });
  return (
    <section className="block">
      <h2>Make another pot</h2>
      <p>Set money aside for someone else. Each pot has its own money, heir and check-in, and opens with the same passkey.</p>
      <label className="field">
        Name this pot
        <input value={name} maxLength={40} autoComplete="off" onChange={(event) => setName(event.target.value)} />
        <span className="hint">For example, School fees. Only saved in this browser.</span>
      </label>
      <ErrorNote>{error}</ErrorNote>
      <Button kind="plain" onClick={make} disabled={!name.trim()} working={busy && "Making the pot…"}>Make this pot</Button>
    </section>
  );
}
