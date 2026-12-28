"use client";
import { useEffect, useState } from "react";
import { EMPTY_BUDGET, splitIncome, type Budget } from "@/lib/budget";
import { sendFunds } from "@/lib/chain";
import { explorerTx } from "@/lib/config";
import { amount } from "@/lib/format";
import type { Session } from "@/lib/passkey";
import type { Pot } from "@/lib/pots";
import { loadBudget, saveBudget } from "@/lib/saved";
import { useAction } from "./hooks";
import { potName, type PotNames } from "./Pots";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "./ui";

type Props = { session: Session; pots: Pot[]; names: PotNames; onChanged: () => Promise<void> };

/** Splits a salary or other income between funds. Each move is a transfer the owner signs. */
export function BudgetPlanner({ session, pots, names, onChanged }: Props) {
  const [budget, setBudget] = useState<Budget>(EMPTY_BUDGET);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const { busy, error, run } = useAction();
  const main = pots[0]!;
  const funds = pots.slice(1);

  useEffect(() => setBudget(loadBudget(main.account)), [main.account]);
  const change = (next: Budget) => {
    setBudget(next);
    saveBudget(main.account, next);
  };

  if (funds.length === 0) {
    return (
      <section className="block">
        <h2>Plan your income</h2>
        <p>Make a fund for each part of your budget, such as rent, food or savings. Then you can split your salary between them here.</p>
      </section>
    );
  }

  const { income, parts, left, leftShare, problem } = splitIncome(budget, funds.map((fund) => fund.account));
  const started = Object.keys(budget.moved).length > 0;
  const mainName = potName(names, main);
  const waiting = parts.filter((part) => part.amount > 0n && !budget.moved[part.account]);
  const needed = waiting.reduce((sum, part) => sum + part.amount, 0n);

  const move = (account: string, value: bigint, name: string) => run(account, async () => {
    const { hash } = await sendFunds({ ...session, account: main.account }, account, value);
    change({ ...budget, moved: { ...budget.moved, [account]: { hash, amount: value.toString() } } });
    setOutcome({ text: `Moved ${amount(value)} into ${name}.`, hash });
    await onChanged();
  });

  return (
    <section className="block" data-testid="budget">
      <h2>Plan your income</h2>
      <p>Enter your salary or other income, then choose a share for each fund. Nothing moves until you press Move.</p>
      <label className="field">
        Your salary or income
        <input value={budget.income} inputMode="decimal" autoComplete="off" disabled={started || busy !== null}
          onChange={(event) => change({ ...budget, income: event.target.value })} />
        <span className="hint">It should already be in {mainName}, which has {amount(main.balance)}.</span>
      </label>
      <ul className="budget">
        {funds.map((fund, i) => {
          const name = potName(names, fund);
          const part = parts[i]!;
          const moved = budget.moved[fund.account];
          return (
            <li key={fund.account}>
              <label>
                <span>{name}</span>
                <span className="share-input">
                  <input value={budget.shares[fund.account] ?? ""} inputMode="numeric" autoComplete="off" placeholder="0"
                    aria-label={`${name}: percent of your income`} disabled={moved !== undefined || busy !== null}
                    onChange={(event) => change({ ...budget, shares: { ...budget.shares, [fund.account]: event.target.value } })} />
                  %
                </span>
              </label>
              {moved ? (
                <p className="budget-done">Moved {amount(BigInt(moved.amount))}. <a href={explorerTx(moved.hash)} target="_blank" rel="noreferrer">See it on Stellar</a></p>
              ) : part.amount > 0n && !problem && (
                <Button kind="plain" onClick={() => move(fund.account, part.amount, name)}
                  disabled={busy !== null || part.amount > main.balance} working={busy === fund.account && "Moving…"}>
                  Move {amount(part.amount)}
                </Button>
              )}
            </li>
          );
        })}
        {income !== null && !problem && (
          <li className="budget-left"><span>Stays in {mainName}</span><strong>{leftShare}% · {amount(left)}</strong></li>
        )}
      </ul>
      <ErrorNote>{problem ?? error}</ErrorNote>
      {!problem && needed > main.balance && (
        <p className="hint">{mainName} has {amount(main.balance)}, and the parts still to move need {amount(needed)}. Add money to it first.</p>
      )}
      <OutcomeNote outcome={outcome} />
      {started && (
        <Button kind="plain" disabled={busy !== null} onClick={() => { change({ ...budget, income: "", moved: {} }); setOutcome(null); }}>
          Plan your next income
        </Button>
      )}
      <p className="hint">Your plan is saved only in this browser. You’ll use your passkey once for each move, and moving money doesn’t count as a check-in.</p>
    </section>
  );
}
