"use client";
import Link from "next/link";
import { useState } from "react";
import { SignIn } from "@/components/SignIn";
import { ErrorNote } from "@/components/ui";
import { useAction } from "@/components/hooks";
import { invites } from "@/lib/api";
import { getStatus } from "@/lib/chain";
import { ChainError } from "@/lib/errors";
import type { InvitedPlan } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { saveSession } from "@/lib/saved";

/** Our records only suggest plans. Each one counts only if Stellar names this person in it. */
async function confirmed(session: Session, { role, plan }: InvitedPlan): Promise<boolean> {
  try {
    const status = await getStatus(plan);
    return role === "heir" ? status.heirKey === session.keyData : status.attester === session.account;
  } catch (err) {
    if (err instanceof ChainError && err.code !== null) return false;
    throw err;
  }
}

/** For an heir or lawyer who lost the link to their page. */
export default function FindPage() {
  const [found, setFound] = useState<InvitedPlan[] | null>(null);
  const { busy, error, run } = useAction();

  const look = (session: Session) => void run("look", async () => {
    setFound(null);
    const { plans } = await invites.mine(session.account);
    const real = await Promise.all(plans.map((entry) => confirmed(session, entry)));
    const mine = plans.filter((_, index) => real[index]);
    for (const { role } of mine) saveSession(role, session);
    setFound(mine);
  });

  return (
    <div className="page narrow">
      <h1>Find a plan you’re part of</h1>
      <p>Did someone choose you as their beneficiary or lawyer? Use the passkey you made when you accepted their invite.</p>
      <SignIn onSession={look} />
      <ErrorNote>{error}</ErrorNote>
      <div role="status">
        {busy && <p>Looking for your plans…</p>}
        {found?.length === 0 && (
          <p>No plan uses this passkey. Try another one, or ask the owner for your link. They may also have stopped the plan.</p>
        )}
        {found && found.length > 0 && (
          <ul className="stack">
            {found.map(({ role, plan }) => (
              <li key={`${role}${plan.account}${plan.ruleId}`}>
                <Link href={`/${role}/${plan.account}/${plan.ruleId}`}>
                  You’re the {role} for {plan.account.slice(0, 4)}…{plan.account.slice(-4)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
