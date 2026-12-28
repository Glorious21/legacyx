import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { Address, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it } from "vitest";
import type { Status } from "@/lib/chain";
import { POLICY } from "@/lib/config";
import { ChainError } from "@/lib/errors";
import { reminderChallenge } from "@/lib/reminder-types";
import type { Mail } from "@/lib/server/mail";
import type { ReminderRow } from "@/lib/server/reminder-store";
import {
  alertClaim, checkEveryPlan, claimStartedBy, confirmReminders, register, reminderState, stopReminders, urgency, type Services,
} from "@/lib/server/reminders";

const ORIGIN = "https://legacyx.lifestyle";
const DAY = 86_400;
const START = 1_800_000_000;
const plan = { account: POLICY, ruleId: 1 };
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const ownerKey = `${publicKey.export({ type: "spki", format: "der" }).subarray(-65).toString("hex")}${"aa".repeat(16)}`;

const planStatus = (change: Partial<Status> = {}): Status => ({
  heirKey: null, attester: null, silencePeriod: 100 * DAY, challengeWindow: 30 * DAY, lawyerFallback: 0,
  unlockAt: 0, lastAlive: START, silenceEndsAt: START + 100 * DAY, attested: false, canStartClaim: false,
  claimStartedAt: null, transferFrom: null, ...change,
});

let rows: Map<string, ReminderRow>;
let mails: Mail[];
let days: number;
let status: () => Status;
let failFor: string | null;
let on: Services;

beforeEach(() => {
  rows = new Map();
  mails = [];
  days = 0;
  status = planStatus;
  failFor = null;
  const list = () => [...rows.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  on = {
    store: {
      save: async (row) => {
        for (const old of list()) {
          if (old.plan_account === row.plan_account && old.plan_rule === row.plan_rule) rows.delete(old.id);
        }
        rows.set(row.id, row);
      },
      find: async (id) => rows.get(id) ?? null,
      forPlan: async (p) => list().find((r) => r.plan_account === p.account && r.plan_rule === p.ruleId) ?? null,
      confirmedAfter: async (id) => list().filter((r) => r.confirmed && r.id > id).slice(0, 1),
      update: async (id, change) => void rows.set(id, { ...rows.get(id)!, ...change }),
      remove: async (id) => void rows.delete(id),
    },
    send: async (mail) => {
      if (mail.to === failFor) throw new Error("mail is down");
      mails.push(mail);
    },
    status: async () => status(),
    ownerKey: async () => ownerKey,
    linkSecret: "test",
    origin: ORIGIN,
    now: () => (START + days * DAY) * 1000,
    sleep: async () => {},
  };
});

type Tweaks = { origin?: string; domain?: string; flags?: number; signedEmail?: string; key?: typeof privateKey };
function registration(email: string, tweaks: Tweaks = {}, at = on.now()) {
  const { origin = ORIGIN, domain = "legacyx.lifestyle", flags = 5, signedEmail = email, key = privateKey } = tweaks;
  const sha = (data: string | Buffer) => createHash("sha256").update(data).digest();
  const authenticatorData = Buffer.concat([sha(domain), Buffer.from([flags, 0, 0, 0, 0])]);
  const clientDataJSON = Buffer.from(JSON.stringify({
    type: "webauthn.get", origin, challenge: Buffer.from(reminderChallenge(plan, signedEmail, at)).toString("base64url"),
  }));
  const signature = sign("sha256", Buffer.concat([authenticatorData, sha(clientDataJSON)]), key);
  return { plan, email, at, proof: {
    authenticatorData: authenticatorData.toString("hex"), clientDataJSON: clientDataJSON.toString("hex"),
    signature: signature.toString("hex"),
  } };
}
const linkIn = (mail: Mail | undefined) => /\/reminders#(\S+)/.exec(mail?.text ?? "")?.[1];
async function turnOn(email = "ada@example.com") {
  await register(on, registration(email));
  await confirmReminders(on, linkIn(mails.pop()));
}

describe("setting up reminders", () => {
  it("needs the owner's passkey and then a click in the email", async () => {
    await register(on, registration("ada@example.com"));
    expect(await reminderState(on, plan)).toBe("unconfirmed");
    days = 60;
    expect((await checkEveryPlan(on)).checked).toBe(0);
    await confirmReminders(on, linkIn(mails[0]));
    expect(await reminderState(on, plan)).toBe("on");
  });

  const stranger = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey;
  it.each<[string, Tweaks]>([
    ["another passkey", { key: stranger }],
    ["another site", { origin: "https://legacyx-app.vercel.app" }],
    ["a passkey of another domain", { domain: "legacyx-app.vercel.app" }],
    ["no fingerprint or screen lock", { flags: 1 }],
    ["a different email", { signedEmail: "someone@example.com" }],
  ])("refuses a signature with %s", async (_, tweaks) => {
    await expect(register(on, registration("ada@example.com", tweaks))).rejects.toThrow(/owner/);
    expect(mails).toHaveLength(0);
  });

  it("refuses an old signature, a missing one, and a bad address", async () => {
    await expect(register(on, registration("ada@example.com", {}, on.now() - 301_000))).rejects.toThrow(/too long/);
    await expect(register(on, { ...registration("ada@example.com"), proof: null })).rejects.toThrow(/owner/);
    await expect(register(on, registration("a@b.co, c@d.co"))).rejects.toThrow(/email/);
  });

  it("deletes the address when stopped, and refuses a forged link", async () => {
    await turnOn();
    const id = [...rows.keys()][0]!;
    await expect(stopReminders(on, `${id}.forged`)).rejects.toThrow(/no longer works/);
    days = 60;
    await checkEveryPlan(on);
    await stopReminders(on, linkIn(mails[0]));
    expect(rows.size).toBe(0);
  });
});

describe("a claim alert", () => {
  const claimed = () => planStatus({ claimStartedAt: START + 101 * DAY, transferFrom: START + 131 * DAY });

  it("goes out at once, waits for a slow read, and isn't repeated by the daily check", async () => {
    await turnOn();
    days = 101;
    let reads = 0;
    status = () => (++reads < 3 ? planStatus() : claimed());
    await alertClaim(on, plan);
    expect(mails.map((mail) => mail.subject)).toEqual(["Someone started a claim on your LegacyX plan"]);
    expect((await checkEveryPlan(on)).sent).toBe(0);
  });

  it("stays silent for an owner who never confirmed", async () => {
    await register(on, registration("ada@example.com"));
    mails.length = 0;
    status = claimed;
    await alertClaim(on, plan);
    expect(mails).toHaveLength(0);
  });

  it("is only for calls that start a claim", () => {
    const call = (method: string, contract = POLICY) => {
      const op = Operation.invokeContractFunction({
        contract, function: method, args: [new Address(POLICY).toScVal(), nativeToScVal(3, { type: "u32" })],
      });
      if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
      return (op.body.invokeHostFunctionOp.hostFunction as xdr.HostFunction).toXdr("base64");
    };
    expect(claimStartedBy(call("start_claim"))).toEqual({ account: POLICY, ruleId: 3 });
    expect(claimStartedBy(call("check_in"))).toBeNull();
    expect(claimStartedBy(call("start_claim", "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"))).toBeNull();
  });
});

describe("the daily check", () => {
  it("gets more urgent, and sends each reminder once", async () => {
    await turnOn();
    const sentOn: number[] = [];
    for (days = 0; days <= 105; days++) if ((await checkEveryPlan(on)).sent) sentOn.push(days);
    expect(sentOn).toEqual([50, 75, 90, 100]);
    expect(mails.at(-1)?.subject).toBe("You missed your LegacyX check-in");
    status = () => planStatus({ claimStartedAt: START + 105 * DAY, transferFrom: START + 135 * DAY });
    expect((await checkEveryPlan(on)).sent).toBe(1);
    expect((await checkEveryPlan(on)).sent).toBe(0);
    expect(new Set(mails.map((mail) => mail.key)).size).toBe(5);
  });

  it("starts again after a check-in", async () => {
    await turnOn();
    days = 60;
    await checkEveryPlan(on);
    status = () => planStatus({ lastAlive: START + 60 * DAY, silenceEndsAt: START + 160 * DAY });
    expect((await checkEveryPlan(on)).sent).toBe(0);
    days = 111;
    expect((await checkEveryPlan(on)).sent).toBe(1);
  });

  it("tries again after a failure, without holding up other people", async () => {
    await turnOn("ada@example.com");
    const other = { ...[...rows.values()][0]!, id: "ffffffff-0000-4000-8000-000000000000", plan_rule: 2, email: "bola@example.com" };
    rows.set(other.id, other);
    days = 60;
    failFor = "ada@example.com";
    expect(await checkEveryPlan(on)).toEqual({ checked: 2, sent: 1, failed: 1 });
    failFor = null;
    expect(await checkEveryPlan(on)).toEqual({ checked: 2, sent: 1, failed: 0 });
  });

  it("forgets a stopped plan, but not one it merely failed to read", async () => {
    await turnOn();
    status = () => { throw new Error("network down"); };
    expect((await checkEveryPlan(on)).failed).toBe(1);
    expect(rows.size).toBe(1);
    status = () => { throw new ChainError("gone", 1); };
    await checkEveryPlan(on);
    expect(rows.size).toBe(0);
  });

  it("treats an open claim as the most urgent", () => {
    expect(urgency(planStatus({ claimStartedAt: START }), START)).toBe(5);
  });
});
