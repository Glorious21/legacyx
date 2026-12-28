import "server-only";
import type { PlanRef } from "../invite-types";
import { supabaseTable } from "./supabase";

/** Mirrors the table in services/supabase/letters.sql. */
export type LetterRow = { plan_account: string; plan_rule: number; sealed: string; released: boolean };

export interface LetterStore {
  /** Replaces the letter the plan already has. */
  save(row: LetterRow): Promise<void>;
  find(plan: PlanRef): Promise<LetterRow | null>;
  release(plan: PlanRef): Promise<void>;
  remove(plan: PlanRef): Promise<void>;
}

export function supabaseLetters(url: string, serviceKey: string): LetterStore {
  const table = supabaseTable<LetterRow>(url, serviceKey, "letters");
  const match = ({ account, ruleId }: PlanRef) =>
    `?plan_account=eq.${encodeURIComponent(account)}&plan_rule=eq.${ruleId}`;
  return {
    save: async (row) => void (await table("POST", "?on_conflict=plan_account,plan_rule", row)),
    find: async (plan) => (await table("GET", match(plan)))[0] ?? null,
    release: async (plan) => void (await table("PATCH", match(plan), { released: true })),
    remove: async (plan) => void (await table("DELETE", match(plan))),
  };
}
