import type { Accepted, InviteRole } from "./invite-types";
import type { Session } from "./passkey";

/** Sessions hold no secrets: signing always needs the passkey itself. */
type Role = "owner" | InviteRole;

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
export const loadDraft = () => ({ ...EMPTY_DRAFT, ...readJson<Partial<Draft>>("legacyx.draft") });
export const saveDraft = (draft: Draft | null) => write("legacyx.draft", draft);
