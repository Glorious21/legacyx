"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { post } from "@/lib/api";
import {
  addPlanned, dropPlanned, EMPTY_BUDGET, madePlanned, plannedKey, sameName, splitIncome, stepShare, type Budget,
} from "@/lib/budget";
import { sendFunds } from "@/lib/chain";
import { explorerTx, TOKEN_LABEL } from "@/lib/config";
import { MAX_POT } from "@/lib/encoding";
import { amount } from "@/lib/format";
import type { Session } from "@/lib/passkey";
import type { Pot } from "@/lib/pots";
import { loadBudget, saveBudget } from "@/lib/saved";
import type { Metal } from "../cards/funds";
import { useAction } from "../hooks";
import { metalOf, plainMetal, potName, type PotNames } from "../Pots";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "../ui";
import { KINDS } from "./kinds";
import styles from "./MoneyPlanner.module.css";

type Props = {
  session: Session;
  pots: Pot[];
  names: PotNames;
  /** The newest list from Stellar. Rejects if it can't be read. */
  load: () => Promise<Pot[]>;
  onNamed: (account: string, name: string) => void;
  onChanged: () => Promise<void>;
};

/** Below this share, a strip is too thin to hold its name on a phone. */
const NAMED_FROM = 8;

/** A line of the plan: a fund that exists, or one that's only been chosen so far. */
type Line = { key: string; name: string; metal: Metal; pot: Pot | null };

/**
 * Splits a salary or other income between funds. Choosing funds and shares changes only this browser.
 * Making a fund can't be undone, so that waits for a button, and each move is a transfer the owner signs.
 */
export function MoneyPlanner({ session, pots, names, load, onNamed, onChanged }: Props) {
  const main = pots[0]!;
  const [budget, setBudget] = useState<Budget>(EMPTY_BUDGET);
  const [custom, setCustom] = useState("");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const { busy, error, run } = useAction();
  const adding = useAction();
  const [added, setAdded] = useState<Outcome>(null);
  useEffect(() => setBudget(loadBudget(main.account)), [main.account]);
  const change = (next: Budget) => {
    setBudget(next);
    saveBudget(main.account, next);
  };

  const funds = pots.slice(1);
  const lines: Line[] = [
    ...funds.map((pot) => ({ key: pot.account, name: potName(names, pot), metal: metalOf(pot), pot })),
    ...budget.planned.map((name, i) => ({ key: plannedKey(name), name, metal: plainMetal(pots.length + i), pot: null })),
  ];
  const { income, parts, left, leftShare, problem } = splitIncome(budget, lines.map((line) => line.key));
  const mainName = potName(names, main);
  const started = Object.keys(budget.moved).length > 0;
  const planned = budget.planned.length;
  const room = MAX_POT - lines.length;
  const needed = parts.reduce((sum, part) => sum + (budget.moved[part.account] ? 0n : part.amount), 0n);
  const short = !problem && needed > main.balance;
  const taken = (name: string) => sameName(name, mainName) || lines.some((line) => sameName(line.name, name));
  // A fund opens with the first passkey, so one made from a backup could never be opened if that's lost.
  const canMake = !session.mainKey;

  const add = (name: string) => {
    change(addPlanned(budget, name));
    setCustom("");
  };
  const setShare = (key: string, share: string) => change({ ...budget, shares: { ...budget.shares, [key]: share } });

  const addTestMoney = () => adding.run("funds", async () => {
    const { hash } = await post<{ hash: string }>("/api/test-funds", { account: main.account });
    setAdded({ text: "Test money added.", hash });
    await onChanged();
  });

  const makeAll = () => run("make", async () => {
    setOutcome(null);
    // Funds are numbered in order. Another device may have made one since this page last looked.
    let index = (await load()).length;
    let next = budget;
    const known = new Set([...Object.keys(names), ...pots.map((pot) => pot.account)]);
    const makeOne = async () => (await post<{ account: string }>("/api/accounts", { keyData: session.keyData, pot: index++ })).account;
    try {
      for (const name of budget.planned) {
        // Asking for a fund that exists returns it, so if Stellar's list was behind, go on to the next number.
        let account = await makeOne();
        while (known.has(account)) account = await makeOne();
        known.add(account);
        onNamed(account, name);
        next = madePlanned(next, name, account);
        change(next);
        void load().catch(() => undefined);
      }
      setOutcome({ text: income === null ? "Your funds are ready. Enter your income to split it." : "Your funds are ready. Now move each share." });
    } finally {
      await onChanged();
    }
  });

  const move = (account: string, value: bigint, name: string) => run(account, async () => {
    const { hash } = await sendFunds({ ...session, account: main.account }, account, value);
    change({ ...budget, moved: { ...budget.moved, [account]: { hash, amount: value.toString() } } });
    setOutcome({ text: `Moved ${amount(value)} into ${name}.`, hash });
    await onChanged();
  });

  return (
    <div className={styles.planner} data-testid="budget">
      <div className={styles.preview}>
        {/* The income as one card, cut into a strip for each fund. The list below says the same in words. */}
        <div className={styles.cut} aria-hidden="true">
          {lines.map((line, i) => (
            <span key={line.key} data-metal={line.metal} data-draft={line.pot === null || undefined}
              style={{ flexGrow: problem ? 0 : parts[i]!.share }}>{parts[i]!.share >= NAMED_FROM && <span>{line.name}</span>}</span>
          ))}
          <span data-metal={metalOf(main)} style={{ flexGrow: problem ? 100 : leftShare }}>{(problem || leftShare >= NAMED_FROM) && <span>{mainName}</span>}</span>
        </div>
        <p className={styles.left}>
          <span>Stays in {mainName}</span>
          <strong>{problem ? "–" : income === null ? `${leftShare}%` : `${leftShare}% · ${amount(left)}`}</strong>
        </p>
      </div>

      <ol className="setup">
        <li>
          <h2>What’s coming in?</h2>
          <label className="field">
            Your salary or income
            <input value={budget.income} inputMode="decimal" autoComplete="off" disabled={started || busy !== null}
              onChange={(event) => change({ ...budget, income: event.target.value })} />
            <span className="hint">In {TOKEN_LABEL}. It should already be in {mainName}, which has {amount(main.balance)}.</span>
          </label>
          {(main.balance === 0n || short) && (
            <Button kind="plain" onClick={addTestMoney} working={adding.busy && "Adding…"}>
              Add {TOKEN_LABEL} to try this out
            </Button>
          )}
          <ErrorNote>{adding.error}</ErrorNote>
          <OutcomeNote outcome={added} />
        </li>

        <li>
          <h2>What’s it for?</h2>
          {canMake ? (
            <>
              <p className="hint">
                {room > 0 ? `Tap to add a fund. You have room for ${room} more.` : `That’s all ${MAX_POT} funds you can have beside ${mainName}.`}
              </p>
              <div className={styles.kinds} role="group" aria-label="Quick funds">
                {KINDS.map(({ name, icon }) => {
                  const draft = budget.planned.find((other) => sameName(other, name));
                  const made = draft === undefined && taken(name);
                  return (
                    <button key={name} type="button" aria-pressed={draft !== undefined || made}
                      disabled={busy !== null || made || (draft === undefined && room <= 0)}
                      onClick={() => (draft === undefined ? add(name) : change(dropPlanned(budget, draft)))}>
                      <span className={styles.tile} aria-hidden="true"><svg viewBox="0 0 32 32">{icon}</svg></span>
                      {name}
                    </button>
                  );
                })}
              </div>
              {room > 0 && (
                <form className={styles.custom} onSubmit={(event) => {
                  event.preventDefault();
                  if (custom.trim() && !taken(custom) && busy === null) add(custom.trim());
                }}>
                  <label className="field">
                    Something else
                    <input value={custom} maxLength={40} autoComplete="off" onChange={(event) => setCustom(event.target.value)} />
                  </label>
                  <button type="submit" className="button plain" disabled={!custom.trim() || taken(custom) || busy !== null}>Add it</button>
                  {custom.trim() && taken(custom) && <p className="hint">You already have a fund with that name.</p>}
                </form>
              )}
            </>
          ) : <p className="hint">You’re using a backup passkey. To make another fund, sign in with your first one.</p>}
        </li>

        <li>
          <h2>How much for each?</h2>
          {lines.length === 0 && <p>Choose a fund above, then give it a share of your income.</p>}
          <ul className={styles.lines}>
            {lines.map(({ key, name, metal, pot }, i) => {
              const part = parts[i]!;
              const moved = budget.moved[key];
              const share = budget.shares[key] ?? "";
              const fixed = moved !== undefined || busy !== null;
              return (
                <li key={key}>
                  <span className={styles.swatch} data-metal={metal} aria-hidden="true" />
                  <div className={styles.name}>
                    <h3>{name}</h3>
                    <p className="hint">
                      {pot === null ? "Not made yet" : `Has ${amount(pot.balance)}`}
                      {pot && !pot.plan && <> · <Link href={`/plan#${pot.account}`} aria-label={`Choose who receives ${name}`}>Choose who receives it</Link></>}
                    </p>
                  </div>
                  <div className={styles.share}>
                    <button type="button" aria-label={`Less for ${name}`} disabled={fixed} onClick={() => setShare(key, stepShare(share, -1))}>−</button>
                    <label>
                      <input value={share} inputMode="numeric" autoComplete="off" placeholder="0" disabled={fixed}
                        aria-label={`${name}: percent of your income`} onChange={(event) => setShare(key, event.target.value)} />
                      %
                    </label>
                    <button type="button" aria-label={`More for ${name}`} disabled={fixed} onClick={() => setShare(key, stepShare(share, 1))}>+</button>
                  </div>
                  <div className={styles.act}>
                    {moved ? (
                      <p className={styles.done}>Moved {amount(BigInt(moved.amount))}. <a href={explorerTx(moved.hash)} target="_blank" rel="noreferrer">See it on Stellar</a></p>
                    ) : part.amount > 0n && !problem && (pot === null
                      ? <p className={styles.worth}>{amount(part.amount)}</p>
                      : (
                        <Button kind="plain" onClick={() => move(key, part.amount, name)}
                          disabled={busy !== null || part.amount > main.balance} working={busy === key && "Moving…"}>
                          Move {amount(part.amount)}
                        </Button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <ErrorNote>{problem ?? error}</ErrorNote>
          {short && (
            <p className="hint">{mainName} has {amount(main.balance)}, and the parts still to move need {amount(needed)}. Add money to it first.</p>
          )}
          <OutcomeNote outcome={outcome} />
          {canMake && planned > 0 && (
            <>
              <Button onClick={makeAll} disabled={busy !== null || problem !== null || room < 0}
                working={busy === "make" && "Making your funds… about 10 seconds each"}>
                {planned === 1 ? "Make this fund" : `Make these ${planned} funds`}
              </Button>
              <p className="hint">Each fund becomes its own account on Stellar, and can’t be deleted later. No money moves yet.</p>
            </>
          )}
          {started && (
            <Button kind="plain" disabled={busy !== null} onClick={() => { change({ ...budget, income: "", moved: {} }); setOutcome(null); }}>
              Plan your next income
            </Button>
          )}
          {lines.length > 0 && (
            <p className="hint">Your plan is saved only in this browser. You’ll use your passkey once for each move, and moving money doesn’t count as a check-in.</p>
          )}
        </li>
      </ol>
    </div>
  );
}
