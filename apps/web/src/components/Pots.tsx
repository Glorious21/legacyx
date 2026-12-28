"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { post } from "@/lib/api";
import { MAX_POT } from "@/lib/encoding";
import { amount, dateTime } from "@/lib/format";
import type { Session } from "@/lib/passkey";
import type { Pot } from "@/lib/pots";
import { stageOf } from "@/lib/stage";
import { FundCard } from "./cards/FundCard";
import type { Metal } from "./cards/funds";
import { useAction, useNow } from "./hooks";
import { Button, ErrorNote } from "./ui";

export type PotNames = Record<string, string>;
export const potName = (names: PotNames, { account, index }: { account: string; index: number }): string =>
  names[account] ?? (index === 0 ? "Main fund" : `Fund ${index + 1}`);

function potState({ status }: Pot, now: number): { text: string; late: boolean } {
  if (!status) return { text: "No beneficiary yet", late: false };
  const stage = stageOf(status, now);
  if (stage === "active") return { text: `Check in before ${dateTime(status.silenceEndsAt)}`, late: false };
  return { text: status.claimStartedAt === null ? "You missed a check-in" : "Someone started a claim", late: true };
}

/** A fund turns gold once someone's name is on it. The rest take turns with the plain metals. */
const PLAIN: Metal[] = ["graphite", "steel", "silver"];
export const plainMetal = (index: number): Metal => PLAIN[index % PLAIN.length]!;
export const metalOf = ({ status, index }: Pot): Metal => (status ? "gold" : plainMetal(index));

type ListProps = { pots: Pot[]; names: PotNames; selected: string; onSelect: (account: string) => void };

/**
 * Every fund as a card in one deck. The open one is in front, and each card keeps its name, money
 * and clock in view, because a check-in on one fund doesn't cover the others.
 */
export function PotList({ pots, names, selected, onSelect }: ListProps) {
  const now = useNow();
  /** Only a card somebody just picked is drawn from the deck, not the one that's there on arrival. */
  const [picked, setPicked] = useState("");
  const previous = useRef(selected);
  useEffect(() => {
    if (previous.current !== selected) setPicked(selected);
    previous.current = selected;
  }, [selected]);

  const total = pots.reduce((sum, pot) => sum + pot.balance, 0n);
  const behind = pots.filter((pot) => pot.account !== selected);
  return (
    <nav className="wallet" aria-label="Your funds">
      <p className="total"><span>{pots.length > 1 ? `In all ${pots.length} funds` : "In your fund"}</span> <strong>{amount(total)}</strong></p>
      <ul style={{ "--behind": behind.length } as CSSProperties}>
        {pots.map((pot) => {
          const { text, late } = potState(pot, now);
          const open = pot.account === selected;
          const slot = open ? behind.length : behind.indexOf(pot);
          return (
            <li key={pot.account} data-picked={picked === pot.account || undefined} style={{ "--slot": slot } as CSSProperties}>
              <button type="button" aria-current={open} onClick={() => onSelect(pot.account)}>
                <FundCard metal={metalOf(pot)} name={potName(names, pot)} amount={amount(pot.balance)}>
                  <span className={late ? "clock late" : "clock"}>{text}</span>
                </FundCard>
              </button>
            </li>
          );
        })}
      </ul>
      {pots.length > 1 && <p className="hint">Check in to each fund separately. One check-in doesn’t cover the others.</p>}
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
    return <p className="hint">You’re using a backup passkey. To make another fund, sign in with your first one.</p>;
  }
  const make = () => run("make", async () => {
    const { account } = await post<{ account: string }>("/api/accounts", { keyData: session.keyData, pot: count });
    onMade(account, name.trim());
    setName("");
  });
  return (
    <section className="block">
      <h2>Make another fund</h2>
      <p>Give each part of your money its own fund. Every fund has its own balance, beneficiary and check-in, and opens with the same passkey.</p>
      <label className="field">
        Name this fund
        <input value={name} maxLength={40} autoComplete="off" onChange={(event) => setName(event.target.value)} />
        <span className="hint">For example, Rent, Savings or School fees. Only saved in this browser.</span>
      </label>
      <ErrorNote>{error}</ErrorNote>
      <Button kind="plain" onClick={make} disabled={!name.trim()} working={busy && "Making the fund…"}>Make this fund</Button>
    </section>
  );
}
