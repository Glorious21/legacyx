import { describe, expect, it } from "vitest";
import { addPlanned, dropPlanned, EMPTY_BUDGET, madePlanned, parseShare, plannedKey, splitIncome, stepShare } from "@/lib/budget";
import { TOKEN_DECIMALS } from "@/lib/config";

const unit = 10n ** BigInt(TOKEN_DECIMALS);
const plan = (income: string, shares: Record<string, string>) => splitIncome({ ...EMPTY_BUDGET, income, shares }, Object.keys(shares));

describe("the budget planner", () => {
  it("splits an income and leaves the rest in the main fund", () => {
    const split = plan("500", { rent: "40", food: "25%" });
    expect(split.parts.map((part) => part.amount)).toEqual([200n * unit, 125n * unit]);
    expect(split).toMatchObject({ left: 175n * unit, leftShare: 35, problem: null });
  });

  it("never moves more than the income when parts don't divide evenly", () => {
    const smallest = `0.${"1".padStart(TOKEN_DECIMALS, "0")}`;
    const split = plan(smallest, { a: "33", b: "33", c: "34" });
    expect(split.parts.every((part) => part.amount === 0n)).toBe(true);
    expect(split.left).toBe(1n);
  });

  it("allows exactly 100%, and refuses more", () => {
    expect(plan("10", { a: "60", b: "40" })).toMatchObject({ left: 0n, problem: null });
    expect(plan("10", { a: "60", b: "41" }).problem).toMatch(/101%/);
  });

  it("refuses an income or a share it can't read", () => {
    expect(plan("lots", { a: "10" }).problem).toMatch(/Enter your income/);
    expect(plan("", { a: "10" })).toMatchObject({ income: null, problem: null });
    for (const share of ["-5", "1.5", "101", "ten"]) expect(plan("10", { a: share }).problem, share).toMatch(/whole percentages/);
    expect(parseShare("")).toBe(0);
  });

  it("ignores shares of funds that aren't listed", () => {
    expect(splitIncome({ ...EMPTY_BUDGET, income: "10", shares: { gone: "90", a: "50" } }, ["a"])).toMatchObject({ leftShare: 50, problem: null });
  });

  it("carries a chosen fund's share over to its account once it's made", () => {
    const chosen = addPlanned(addPlanned(EMPTY_BUDGET, "Rent"), "Food");
    const shared = { ...chosen, shares: { [plannedKey("Rent")]: "40", [plannedKey("Food")]: "10" } };
    const made = madePlanned(shared, "Rent", "CRENT");
    expect(made).toMatchObject({ planned: ["Food"], shares: { CRENT: "40", [plannedKey("Food")]: "10" } });
    expect(made.shares).not.toHaveProperty([plannedKey("Rent")]);
  });

  it("won't choose the same name twice, and forgets the share of a dropped fund", () => {
    const chosen = addPlanned(EMPTY_BUDGET, "Rent");
    expect(addPlanned(chosen, " rent ").planned).toEqual(["Rent"]);
    expect(dropPlanned({ ...chosen, shares: { [plannedKey("Rent")]: "40" } }, "Rent")).toEqual(EMPTY_BUDGET);
  });

  it("steps a share by fives and stays within 0 to 100", () => {
    expect([stepShare("", 1), stepShare("42", 1), stepShare("42", -1), stepShare("0", -1), stepShare("100", 1)])
      .toEqual(["5", "45", "40", "0", "100"]);
  });
});
