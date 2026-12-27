import "server-only";
import type { PlanRef } from "../invite-types";
import { supabaseTable } from "./supabase";

/** Mirrors the table in services/supabase/reminders.sql. */
export type ReminderRow = {
  id: string;
  plan_account: string;
  plan_rule: number;
  email: string;
  confirmed: boolean;
  /** The check-in the last reminder was about, and how far the reminders had got. */
  last_alive: number;
  level: number;
};

export interface ReminderStore {
  /** Replaces any reminder the plan already has. */
  save(row: ReminderRow): Promise<void>;
  find(id: string): Promise<ReminderRow | null>;
  forPlan(plan: PlanRef): Promise<ReminderRow | null>;
  /** Confirmed rows in id order, starting after `id`. Empty when there are no more. */
  confirmedAfter(id: string): Promise<ReminderRow[]>;
  update(id: string, change: Partial<ReminderRow>): Promise<void>;
  remove(id: string): Promise<void>;
}

export const FIRST_ID = "00000000-0000-0000-0000-000000000000";

export function supabaseReminders(url: string, serviceKey: string): ReminderStore {
  const table = supabaseTable<ReminderRow>(url, serviceKey, "reminders");
  const byId = (id: string) => `?id=eq.${encodeURIComponent(id)}`;
  return {
    save: async (row) => void (await table("POST", "?on_conflict=plan_account,plan_rule", row)),
    find: async (id) => (await table("GET", byId(id)))[0] ?? null,
    forPlan: async ({ account, ruleId }) =>
      (await table("GET", `?plan_account=eq.${encodeURIComponent(account)}&plan_rule=eq.${ruleId}`))[0] ?? null,
    confirmedAfter: (id) =>
      table("GET", `?confirmed=is.true&id=gt.${encodeURIComponent(id)}&order=id&limit=100`),
    update: async (id, change) => void (await table("PATCH", byId(id), change)),
    remove: async (id) => void (await table("DELETE", byId(id))),
  };
}
