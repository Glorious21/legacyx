"use client";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import type { InviteRole, PlanRef } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { loadSaved, saveSession } from "@/lib/saved";

/** The plan named in the page address, and the passkey saved here for that role. */
export function usePerson(role: InviteRole) {
  const { account, rule } = useParams<{ account: string; rule: string }>();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => setSession(loadSaved(role)), [role]);
  const plan = useMemo<PlanRef | null>(
    () => StrKey.isValidContract(account) && /^\d{1,9}$/.test(rule) ? { account, ruleId: Number(rule) } : null,
    [account, rule]);
  const signIn = (next: Session) => {
    saveSession(role, next);
    setSession(next);
  };
  return { plan, session, signIn };
}
