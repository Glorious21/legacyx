import { describe, expect, it } from "vitest";
import { backupKey } from "@/lib/chain";
import { POLICY, TOKEN, VERIFIER } from "@/lib/config";

const key = new Uint8Array([4, 1, 2]);
type Rule = Parameters<typeof backupKey>[0];
const rule = (change: Partial<Rule> = {}): Rule =>
  ({ context_type: ["Default"], policies: [], signers: [["External", VERIFIER, key]], ...change });

describe("a backup passkey", () => {
  it("is a rule where one passkey can do anything", () => expect(backupKey(rule())).toBe("040102"));
  it.each<[string, Partial<Rule>]>([
    ["an heir's rule", { context_type: ["CallContract", TOKEN], policies: [POLICY] }],
    ["a rule for one contract", { context_type: ["CallContract", TOKEN] }],
    ["a rule with a policy", { policies: [POLICY] }],
    ["a rule needing two passkeys", { signers: [["External", VERIFIER, key], ["External", VERIFIER, key]] }],
    ["a key checked by another contract", { signers: [["External", POLICY, key]] }],
    ["another account's rule", { signers: [["Delegated", POLICY]] }],
  ])("is not %s", (_name, change) => expect(backupKey(rule(change))).toBeNull());
});
