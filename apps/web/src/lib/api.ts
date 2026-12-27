import { ChainError } from "./errors";
import type { InviteRole, InviteView, PlanRef } from "./invite-types";
import type { PasskeyProof, ReminderState } from "./reminder-types";

export async function post<T>(path: string, body: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string; code?: number | null };
  if (!response.ok) {
    throw new ChainError(data.error ?? "The LegacyX server had a problem. Try again.", data.code ?? null);
  }
  return data as T;
}

export const invites = {
  create: (role: InviteRole) => post<{ token: string; ownerKey: string }>("/api/invites", { role }),
  open: (token: string) => post<InviteView>("/api/invites/open", { token }),
  accept: (token: string, keyData: string) =>
    post<InviteView>("/api/invites/accept", { token, keyData }),
  complete: (token: string, ownerKey: string, account: string, ruleId: number) =>
    post<InviteView>("/api/invites/complete", { token, ownerKey, account, ruleId }),
};

export const reminders = {
  state: (plan: PlanRef) => post<{ state: ReminderState }>("/api/reminders/status", plan),
  register: (plan: PlanRef, email: string, at: number, proof: PasskeyProof) =>
    post<object>("/api/reminders/register", { ...plan, email, at, proof }),
  check: (plan: PlanRef) => post<{ sent: boolean }>("/api/reminders/check", plan),
  manage: (token: string, action: "confirm" | "stop") =>
    post<object>("/api/reminders/manage", { token, action }),
};
