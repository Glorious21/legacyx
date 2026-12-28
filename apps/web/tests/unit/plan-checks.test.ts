import { describe, expect, it } from "vitest";
import { personProblem, unlockProblem, unlockTime } from "@/lib/plan-checks";

const ada = { account: "C-ada", keyData: "ada" };

describe("one person can't hold two roles", () => {
  it.each([
    ["heir", { ownerKey: "ada" }, /your own account/],
    ["lawyer", { ownerKey: "ada" }, /your own account/],
    ["lawyer", { ownerKey: "me", heirAccount: "C-ada" }, /as your beneficiary/],
    ["lawyer", { ownerKey: "me", heirKey: "ada" }, /as your beneficiary/],
    ["heir", { ownerKey: "me", lawyerAccount: "C-ada" }, /as your lawyer/],
  ] as const)("%s %#", (role, people, reason) => expect(personProblem(role, ada, people)).toMatch(reason));

  it("allows different people, or no one yet", () => {
    expect(personProblem("heir", ada, { ownerKey: "me", lawyerAccount: "C-bello" })).toBeNull();
    expect(personProblem("lawyer", ada, { ownerKey: "me", heirAccount: "C-tobi", heirKey: "tobi" })).toBeNull();
    expect(personProblem("lawyer", ada, { ownerKey: "me", heirKey: null })).toBeNull();
  });
});

describe("the lock date", () => {
  const now = new Date("2026-12-28T10:00:00");
  it.each(["", "2026-12-29", "2044-06-01", "2056-12-28"])("accepts %j", (date) => expect(unlockProblem(date, now)).toBeNull());
  it.each(["2026-12-28", "1950-01-01", "0026-12-29", "2056-12-29", "20260-01-01", "nonsense"])(
    "refuses %s", (date) => expect(unlockProblem(date, now)).not.toBeNull());
  it("is 0 when there is none", () => expect(unlockTime("")).toBe(0));
});
