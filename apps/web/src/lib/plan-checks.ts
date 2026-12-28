import type { Accepted, InviteRole } from "./invite-types";

type People = {
  ownerKey: string;
  heirKey?: string | null;
  heirAccount?: string;
  lawyerAccount?: string | null;
};

/**
 * Why this person can't take this role, or null. The contract can't tell that an heir's passkey
 * and a lawyer's account are the same person, so this has to hold whoever is confirmed first.
 */
export function personProblem(role: InviteRole, person: Accepted, people: People): string | null {
  if (person.keyData === people.ownerKey) {
    return role === "heir"
      ? "That’s your own account. Your beneficiary needs to open the link on their own phone."
      : "That’s your own account. Choose someone else.";
  }
  if (role === "lawyer" && (person.account === people.heirAccount || person.keyData === people.heirKey)) {
    return "This is the same account as your beneficiary. Choose someone else.";
  }
  if (role === "heir" && person.account === people.lawyerAccount) {
    return "This is the same account as your lawyer. Choose someone else.";
  }
  return null;
}

/** Midnight at the start of that day where the owner is, or 0 for no date. */
export const unlockTime = (date: string): number =>
  date ? Math.floor(new Date(`${date}T00:00:00`).getTime() / 1000) : 0;

const MAX_LOCK_YEARS = 30;

/** The contract accepts any date, so a mistyped year would keep the heir out for good. */
export function unlockProblem(date: string, now = new Date()): string | null {
  if (!date) return null;
  const time = unlockTime(date);
  const latest = new Date(now);
  latest.setFullYear(latest.getFullYear() + MAX_LOCK_YEARS);
  if (!Number.isFinite(time)) return "Enter a full date, or clear it.";
  if (time * 1000 <= now.getTime()) return "Choose a date after today, or clear it.";
  return time * 1000 > latest.getTime() ? `Choose a date within ${MAX_LOCK_YEARS} years. Check the year.` : null;
}
