import { sha256, utf8, type Bytes } from "./bytes";
import type { PlanRef } from "./invite-types";

export type ReminderState = "unavailable" | "off" | "unconfirmed" | "on";

/** A passkey's answer to a challenge, as hex. */
export type PasskeyProof = { authenticatorData: string; clientDataJSON: string; signature: string };

/** What the owner's passkey signs to ask for reminders. `at` is in milliseconds. */
export const reminderChallenge = (plan: PlanRef, email: string, at: number): Bytes =>
  sha256(utf8(JSON.stringify(["legacyx-reminders", plan.account, plan.ruleId, email, at])));
