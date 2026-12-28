import { parseAmount } from "./format";

/** How one salary or other income is split. Only the owner's browser keeps this. */
export type Budget = {
  income: string;
  /** Whole percentages as typed, by fund account. */
  shares: Record<string, string>;
  /** The transaction that moved each fund's part, so a reload can't lead to moving it twice. */
  moved: Record<string, { hash: string; amount: string }>;
  /** Names of funds chosen but not made yet. Their shares are kept under `plannedKey`. */
  planned: string[];
};

export const EMPTY_BUDGET: Budget = { income: "", shares: {}, moved: {}, planned: [] };

/** Can't clash with a fund's account, which is a Stellar address. */
export const plannedKey = (name: string): string => `new:${name}`;
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const addPlanned = (budget: Budget, name: string): Budget =>
  budget.planned.some((other) => sameName(other, name)) ? budget : { ...budget, planned: [...budget.planned, name] };

export function dropPlanned(budget: Budget, name: string): Budget {
  const { [plannedKey(name)]: _, ...shares } = budget.shares;
  return { ...budget, shares, planned: budget.planned.filter((other) => other !== name) };
}

/** The fund now exists, so its share moves over to the real account. */
export function madePlanned(budget: Budget, name: string, account: string): Budget {
  const share = budget.shares[plannedKey(name)] ?? "";
  const next = dropPlanned(budget, name);
  return { ...next, shares: { ...next.shares, [account]: share } };
}

/** Up or down to the next multiple of 5, within 0 to 100. */
export function stepShare(text: string, direction: 1 | -1): string {
  const share = parseShare(text) ?? 0;
  const next = direction > 0 ? Math.floor(share / 5) * 5 + 5 : Math.ceil(share / 5) * 5 - 5;
  return String(Math.min(100, Math.max(0, next)));
}

/** A whole percentage from 0 to 100. Empty counts as 0, and anything else is null. */
export function parseShare(text: string): number | null {
  const typed = text.trim().replace(/\s*%$/, "");
  if (typed === "") return 0;
  if (!/^\d{1,3}$/.test(typed)) return null;
  const share = Number(typed);
  return share <= 100 ? share : null;
}

export type Split = {
  /** Null until a usable income is typed. */
  income: bigint | null;
  parts: { account: string; share: number; amount: bigint }[];
  /** What stays in the main fund. */
  left: bigint;
  leftShare: number;
  problem: string | null;
};

/** Rounds each part down, so the parts never add up to more than the income. */
export function splitIncome({ income: typed, shares }: Budget, accounts: string[]): Split {
  const income = parseAmount(typed);
  const read = accounts.map((account) => ({ account, share: parseShare(shares[account] ?? "") }));
  const parts = read.map(({ account, share }) => ({
    account, share: share ?? 0, amount: ((income ?? 0n) * BigInt(share ?? 0)) / 100n,
  }));
  const total = parts.reduce((sum, part) => sum + part.share, 0);
  const problem = typed.trim() !== "" && income === null ? "Enter your income as an amount, like 500 or 500.50."
    : read.some(({ share }) => share === null) ? "Use whole percentages from 0 to 100."
      : total > 100 ? `Your shares add up to ${total}%. Bring them down to 100% or less.`
        : null;
  return {
    income, parts, problem, leftShare: Math.max(0, 100 - total),
    left: problem ? 0n : (income ?? 0n) - parts.reduce((sum, part) => sum + part.amount, 0n),
  };
}
