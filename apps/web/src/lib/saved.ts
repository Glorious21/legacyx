import { EMPTY_BUDGET, type Budget } from "./budget";
import type { Accepted, InviteKind, PlanRef } from "./invite-types";
import type { Session } from "./passkey";

/** Sessions hold no secrets: signing always needs the passkey itself. */
type Role = "owner" | InviteKind;

export type Invited = { name: string; token: string; ownerKey: string; confirmed?: Accepted };
export type Draft = {
  demo: boolean;
  silenceDays: number;
  challengeDays: number;
  fallbackDays: number;
  /** yyyy-mm-dd, or empty for none. */
  unlockDate: string;
  wantsLawyer: boolean;
  heir?: Invited;
  lawyer?: Invited;
};

export const EMPTY_DRAFT: Draft = {
  demo: false, silenceDays: 90, challengeDays: 30, fallbackDays: 180, unlockDate: "", wantsLawyer: false,
};

function readJson<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

const write = (key: string, value: unknown) =>
  value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value));

export const loadSaved = (role: Role) => readJson<Session>(`legacyx.${role}`);
export const saveSession = (role: Role, session: Session | null) => write(`legacyx.${role}`, session);
/** `pot` is the pot's account, or empty for the main one. */
const draftName = (pot: string) => (pot ? `legacyx.draft.${pot}` : "legacyx.draft");
export const loadDraft = (pot: string) => ({ ...EMPTY_DRAFT, ...readJson<Partial<Draft>>(draftName(pot)) });
export const saveDraft = (draft: Draft, pot: string) => write(draftName(pot), draft);
export const loadPotNames = () => readJson<Record<string, string>>("legacyx.pots") ?? {};
export const savePotNames = (names: Record<string, string>) => write("legacyx.pots", names);

/** `account` is the main fund's account. */
export const loadBudget = (account: string): Budget => ({ ...EMPTY_BUDGET, ...readJson<Partial<Budget>>(`legacyx.budget.${account}`) });
export const saveBudget = (account: string, budget: Budget) => write(`legacyx.budget.${account}`, budget);

/** A backup link that hasn't been confirmed yet. */
export type PendingBackup = { token: string; ownerKey: string };
export const loadPendingBackup = () => readJson<PendingBackup>("legacyx.pending-backup");
export const savePendingBackup = (pending: PendingBackup | null) => write("legacyx.pending-backup", pending);

/** The transaction in which this heir received a plan's money. */
const claimName = ({ account, ruleId }: PlanRef) => `legacyx.claim.${account}.${ruleId}`;
export const loadClaim = (plan: PlanRef) => readJson<string>(claimName(plan));
export const saveClaim = (plan: PlanRef, hash: string) => write(claimName(plan), hash);
