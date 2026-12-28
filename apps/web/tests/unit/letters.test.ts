import { Address, nativeToScVal, Operation, StrKey, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import type { Status } from "@/lib/chain";
import { POLICY, TOKEN } from "@/lib/config";
import type { PlanRef } from "@/lib/invite-types";
import { letterChallenge, type LetterAction } from "@/lib/letter-types";
import { followupFor } from "@/lib/server/after-call";
import type { LetterRow } from "@/lib/server/letter-store";
import {
  claimFrom, letterKey, openLetter, readOwnLetter, releaseAfterClaim, saveLetter, seal, unseal, type LetterServices,
} from "@/lib/server/letters";
import { fakePasskey, ORIGIN, type FakePasskey } from "./fake-passkey";

const ACCOUNT = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const plan = { account: ACCOUNT, ruleId: 1 };
const HASH = "ab".repeat(32);
const TEXT = "Dear Ada,\nI love you. — Dad ❤";
const owner = fakePasskey(), backup = fakePasskey(), heir = fakePasskey();

let rows: Map<string, LetterRow>;
let claims: Map<string, PlanRef>;
let on: LetterServices;
const id = (p: PlanRef) => `${p.account}|${p.ruleId}`;

beforeEach(() => {
  rows = new Map();
  claims = new Map();
  on = {
    store: {
      save: async (row) => void rows.set(id({ account: row.plan_account, ruleId: row.plan_rule }), row),
      find: async (p) => rows.get(id(p)) ?? null,
      release: async (p) => { const row = rows.get(id(p)); if (row) rows.set(id(p), { ...row, released: true }); },
      remove: async (p) => void rows.delete(id(p)),
    },
    status: async () => ({ heirKey: heir.keyData }) as Status,
    ownerKeys: async () => [owner.keyData, backup.keyData],
    claimIn: async (hash) => claims.get(hash) ?? null,
    key: letterKey("test"),
    origin: ORIGIN,
    now: () => 1_000_000,
  };
});

const sign = (who: FakePasskey, action: LetterAction, text?: string, about: PlanRef = plan) =>
  ({ at: on.now(), proof: who.prove(letterChallenge(action, about, on.now(), text)) });
const write = (text = TEXT) => saveLetter(on, plan, text, sign(owner, "save", text));
const open = (hash: unknown = null, who = heir) => openLetter(on, plan, sign(who, "open"), hash);

describe("a letter", () => {
  it("stays closed to the heir until the money has moved", async () => {
    await write();
    await expect(open()).rejects.toThrow(/after you receive/);
    await expect(open(HASH)).rejects.toThrow(/after you receive/);
    claims.set(HASH, plan);
    expect(await open(HASH)).toBe(TEXT);
    expect(await open()).toBe(TEXT);
  });

  it("opens without the heir's own record once the server has seen the claim", async () => {
    await write();
    claims.set(HASH, plan);
    await releaseAfterClaim(on, HASH);
    expect(await open()).toBe(TEXT);
  });

  it("isn't opened by a claim on another plan", async () => {
    await write();
    for (const other of [{ ...plan, ruleId: 2 }, { ...plan, account: POLICY }]) {
      claims.set(HASH, other);
      await releaseAfterClaim(on, HASH);
      await expect(open(HASH)).rejects.toThrow(/after you receive/);
    }
  });

  it("opens for nobody but the heir, even after a claim", async () => {
    await write();
    claims.set(HASH, plan);
    await expect(open(HASH, fakePasskey())).rejects.toThrow(/Only the beneficiary/);
    await expect(open(HASH, owner)).rejects.toThrow(/Only the beneficiary/);
    await expect(openLetter(on, plan, sign(heir, "read"), HASH)).rejects.toThrow(/Only the beneficiary/);
    await expect(openLetter(on, plan, sign(heir, "open", "", { ...plan, ruleId: 2 }), HASH)).rejects.toThrow(/Only the beneficiary/);
    await expect(openLetter(on, plan, { ...sign(heir, "open"), at: 1 }, HASH)).rejects.toThrow(/too long/);
    await expect(openLetter(on, plan, { at: on.now(), proof: null }, HASH)).rejects.toThrow(/Only the beneficiary/);
  });

  it("can be read, changed and deleted by the owner alone", async () => {
    await write();
    expect(await readOwnLetter(on, plan, sign(owner, "read"))).toBe(TEXT);
    await expect(readOwnLetter(on, plan, sign(heir, "read"))).rejects.toThrow(/Only the owner/);
    await expect(saveLetter(on, plan, "forged", sign(heir, "save", "forged"))).rejects.toThrow(/Only the owner/);
    await expect(saveLetter(on, plan, "swapped", sign(owner, "save", TEXT))).rejects.toThrow(/Only the owner/);
    await write("");
    expect(rows.size).toBe(0);
  });

  it("can be managed with the owner's backup passkey too", async () => {
    await write();
    expect(await readOwnLetter(on, plan, sign(backup, "read"))).toBe(TEXT);
    claims.set(HASH, plan);
    await expect(open(HASH, backup)).rejects.toThrow(/Only the beneficiary/);
  });

  it("closes again if the owner comes back and rewrites it", async () => {
    await write();
    claims.set(HASH, plan);
    await releaseAfterClaim(on, HASH);
    await write("New words");
    await expect(open()).rejects.toThrow(/after you receive/);
  });

  it("is limited in length", async () => {
    await expect(write("a".repeat(5_001))).rejects.toThrow(/under 5,000/);
  });
});

describe("the stored letter", () => {
  it("shows nothing of the text, and differs each time", async () => {
    await write();
    const { sealed } = rows.get(id(plan))!;
    expect(Buffer.from(sealed, "base64").toString("utf8")).not.toContain("love");
    expect(seal(TEXT, plan, on.key)).not.toBe(seal(TEXT, plan, on.key));
  });
  it("can't be read with another key, moved to another plan, or altered", () => {
    const sealed = seal(TEXT, plan, on.key);
    expect(unseal(sealed, plan, on.key)).toBe(TEXT);
    expect(() => unseal(sealed, plan, letterKey("other"))).toThrow();
    expect(() => unseal(sealed, { ...plan, ruleId: 2 }, on.key)).toThrow();
    const altered = Buffer.from(sealed, "base64");
    altered[altered.length - 1]! ^= 1;
    expect(() => unseal(altered.toString("base64"), plan, on.key)).toThrow();
  });
});

describe("proof of a claim", () => {
  const event = (contract: string, name: string, amount: bigint) => new xdr.ContractEvent({
    ext: xdr.ExtensionPoint.v0(),
    contractId: xdr.ContractId.fromXdr(StrKey.decodeContract(contract)),
    type: xdr.ContractEventType.contract,
    body: xdr.ContractEventBody.v0(new xdr.ContractEventV0({
      topics: [xdr.ScVal.scvSymbol(name), new Address(ACCOUNT).toScVal()],
      data: nativeToScVal({ amount, rule_id: 1 }, { type: { amount: ["symbol", "i128"], rule_id: ["symbol", "u32"] } }),
    })),
  });
  it("comes only from our contract, for money that moved", () => {
    expect(claimFrom([event(POLICY, "heir_transfer", 5n)])).toEqual(plan);
    expect(claimFrom([event(TOKEN, "heir_transfer", 5n)])).toBeNull();
    expect(claimFrom([event(POLICY, "claim_started", 5n)])).toBeNull();
    expect(claimFrom([event(POLICY, "heir_transfer", 0n)])).toBeNull();
    expect(claimFrom([])).toBeNull();
  });
});

describe("what follows a call", () => {
  const call = (contract: string, method: string, args: xdr.ScVal[]) => {
    const op = Operation.invokeContractFunction({ contract, function: method, args });
    if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
    return (op.body.invokeHostFunctionOp.hostFunction as xdr.HostFunction).toXdr("base64");
  };
  const account = new Address(ACCOUNT).toScVal(), rule = nativeToScVal(1, { type: "u32" });
  it("depends on the contract and the method", () => {
    expect(followupFor(call(POLICY, "start_claim", [account, rule]))).toEqual({ kind: "claim-started", plan });
    expect(followupFor(call(TOKEN, "transfer", [account, account]))).toEqual({ kind: "money-moved" });
    expect(followupFor(call(ACCOUNT, "remove_context_rule", [rule]))).toEqual({ kind: "plan-removed", plan });
    expect(followupFor(call(POLICY, "check_in", [account, rule]))).toBeNull();
    expect(followupFor(call(ACCOUNT, "start_claim", [account, rule]))).toBeNull();
  });
});
