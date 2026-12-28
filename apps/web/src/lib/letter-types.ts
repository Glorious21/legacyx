import { sha256, utf8, type Bytes } from "./bytes";
import type { PlanRef } from "./invite-types";

export const MAX_LETTER = 5_000;

export type LetterAction = "save" | "read" | "open";

/** What a passkey signs to use a letter. A signature for one action is no good for another. */
export const letterChallenge = (action: LetterAction, plan: PlanRef, at: number, text = ""): Bytes =>
  sha256(utf8(JSON.stringify(["legacyx-letter", action, plan.account, plan.ruleId, at, text])));
