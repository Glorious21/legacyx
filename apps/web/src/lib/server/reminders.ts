import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Address, scValToNative, StrKey, xdr } from "@stellar/stellar-sdk";
import { getStatus, loadSession, type Status } from "../chain";
import { APP_URL, POLICY } from "../config";
import { ChainError } from "../errors";
import type { PlanRef } from "../invite-types";
import { reminderChallenge, type PasskeyProof, type ReminderState } from "../reminder-types";
import { resend, type SendMail } from "./mail";
import { isValidProof } from "./passkey-proof";
import { FIRST_ID, supabaseReminders, type ReminderRow, type ReminderStore } from "./reminder-store";

export class ReminderError extends Error {}

export type Services = {
  store: ReminderStore;
  send: SendMail;
  status: (plan: PlanRef) => Promise<Status>;
  ownerKey: (account: string) => Promise<string>;
  /** Signs the links in emails. */
  linkSecret: string;
  /** The only address whose passkeys and links count. */
  origin: string;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

/** Null until email is set up, so the app can hide reminders instead of failing. */
export function services(request: Request): Services | null {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, EMAIL_FROM, RELAYER_SECRET } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RESEND_API_KEY || !EMAIL_FROM || !RELAYER_SECRET) return null;
  return {
    store: supabaseReminders(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY),
    send: resend(RESEND_API_KEY, EMAIL_FROM),
    status: getStatus,
    ownerKey: async (account) => (await loadSession(account)).keyData,
    linkSecret: RELAYER_SECRET,
    origin: APP_URL ? new URL(APP_URL).origin : `http://${request.headers.get("host")}`,
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

export function required(request: Request): Services {
  const found = services(request);
  if (!found) throw new ReminderError("Email reminders aren't available on this site.");
  return found;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

export function planFrom(account: unknown, ruleId: unknown): PlanRef {
  if (!StrKey.isValidContract(text(account)) || !Number.isInteger(ruleId) || Number(ruleId) < 0) {
    throw new ReminderError("That plan couldn't be read.");
  }
  return { account: text(account), ruleId: Number(ruleId) };
}

const signId = (id: string, secret: string) =>
  createHmac("sha256", secret).update(`legacyx-reminders:${id}`).digest("base64url");
const manageLink = ({ origin, linkSecret }: Services, id: string) =>
  `${origin}/reminders#${id}.${signId(id, linkSecret)}`;

async function fromLink({ store, linkSecret }: Services, token: unknown): Promise<ReminderRow> {
  const [id = "", mac = ""] = text(token).split(".");
  const given = Buffer.from(mac);
  const expected = Buffer.from(signId(id, linkSecret));
  const valid = given.length === expected.length && timingSafeEqual(given, expected);
  const row = valid ? await store.find(id) : null;
  if (!row) throw new ReminderError("This link no longer works. Reminders for it are off.");
  return row;
}

export async function reminderState({ store }: Services, plan: PlanRef): Promise<ReminderState> {
  const row = await store.forPlan(plan);
  if (!row) return "off";
  return row.confirmed ? "on" : "unconfirmed";
}

const PROOF_LIFETIME_MS = 5 * 60_000;

type Registration = { plan: PlanRef; email: unknown; at: unknown; proof: unknown };

/** Only the plan's owner can choose where its reminders go, and that person must then agree. */
export async function register(on: Services, { plan, email, at, proof }: Registration): Promise<void> {
  const to = text(email);
  if (to.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(to)) {
    throw new ReminderError("Enter an email address, like ada@example.com.");
  }
  if (typeof at !== "number" || Math.abs(on.now() - at) > PROOF_LIFETIME_MS) {
    throw new ReminderError("That took too long. Try again.");
  }
  const key = await on.ownerKey(plan.account);
  const given = (typeof proof === "object" && proof !== null ? proof : {}) as PasskeyProof;
  if (!isValidProof(given, key, reminderChallenge(plan, to, at), on.origin)) {
    throw new ReminderError("Only the plan's owner can set up reminders.");
  }
  await on.status(plan);
  const id = randomUUID();
  await on.store.save({
    id, plan_account: plan.account, plan_rule: plan.ruleId, email: to, confirmed: false, last_alive: 0, level: 0,
  });
  await on.send({
    to,
    subject: "Confirm your LegacyX reminders",
    text: [
      "Someone asked LegacyX to send check-in reminders to this address.",
      `If that was you, turn them on here:\n${manageLink(on, id)}`,
      "If it wasn't, ignore this email. You won't get any more.",
    ].join("\n\n"),
    key: `${id}-confirm`,
  });
}

export async function confirmReminders(on: Services, token: unknown): Promise<void> {
  await on.store.update((await fromLink(on, token)).id, { confirmed: true });
}

export async function stopReminders(on: Services, token: unknown): Promise<void> {
  await on.store.remove((await fromLink(on, token)).id);
}

/** How urgent things are, from 0 (nothing to say) to 5 (a claim is open). */
export function urgency(status: Status, now: number): number {
  if (status.claimStartedAt !== null) return 5;
  const left = (status.silenceEndsAt - now) / status.silencePeriod;
  if (left <= 0) return 4;
  if (left <= 0.1) return 3;
  if (left <= 0.25) return 2;
  return left <= 0.5 ? 1 : 0;
}

const when = (unix: number): string =>
  `${new Date(unix * 1000).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })} UTC`;

export function reminderText(level: number, status: Status): { subject: string; text: string } {
  if (level === 5) {
    return {
      subject: "Someone started a claim on your LegacyX plan",
      text: `Your heir can take the money from ${when(status.transferFrom ?? 0)}. If you're still here, check in to cancel the claim.`,
    };
  }
  if (level === 4) {
    const next = status.attester
      ? "Your lawyer can now confirm, and then a claim can start."
      : "A claim can start at any moment.";
    return { subject: "You missed your LegacyX check-in", text: `${next} Check in to reset the clock.` };
  }
  return {
    subject: level === 3 ? "Last reminder: check in to LegacyX" : "Time to check in to LegacyX",
    text: `Check in before ${when(status.silenceEndsAt)}. After that, a claim on your money can begin.`,
  };
}

/** The policy's error number for a plan that isn't there. */
const PLAN_GONE = 1;

/** Sends at most one email. The row moves on only after the email is accepted. */
export async function checkPlan(on: Services, row: ReminderRow): Promise<"sent" | "quiet" | "removed"> {
  let status: Status;
  try {
    status = await on.status({ account: row.plan_account, ruleId: row.plan_rule });
  } catch (err) {
    if (!(err instanceof ChainError && err.code === PLAN_GONE)) throw err;
    await on.store.remove(row.id);
    return "removed";
  }
  const level = urgency(status, on.now() / 1000);
  const already = row.last_alive === status.lastAlive ? row.level : 0;
  if (level <= already) return "quiet";
  const { subject, text: body } = reminderText(level, status);
  await on.send({
    to: row.email,
    subject,
    text: [
      body,
      `Check in here:\n${on.origin}/plan`,
      "LegacyX runs on Stellar's test network with test money.",
      `Stop these emails:\n${manageLink(on, row.id)}`,
    ].join("\n\n"),
    key: `${row.id}-${status.lastAlive}-${level}`,
  });
  await on.store.update(row.id, { last_alive: status.lastAlive, level });
  return "sent";
}

/** The plan whose claim this call starts, or null for any other call. */
export function claimStartedBy(funcXdr: string): PlanRef | null {
  const func = xdr.HostFunction.fromXdr(funcXdr, "base64");
  if (func.type !== "hostFunctionTypeInvokeContract") return null;
  const { contractAddress, functionName, args } = func.invokeContract;
  if (Address.fromScAddress(contractAddress).toString() !== POLICY || String(functionName) !== "start_claim") return null;
  const [account, ruleId] = args.map((arg) => scValToNative(arg) as unknown);
  return planFrom(account, ruleId);
}

/** Tells the owner straight away, instead of at the next daily check. */
export async function alertClaim(on: Services, plan: PlanRef): Promise<void> {
  const row = await on.store.forPlan(plan);
  if (!row?.confirmed) return;
  // The server we read from can be a few seconds behind the one that took the claim.
  for (let tries = 0; tries < 5 && (await on.status(plan)).claimStartedAt === null; tries++) {
    await on.sleep(2_000);
  }
  await checkPlan(on, row);
}

/** One plan's failure must not stop the others from being reminded. */
export async function checkEveryPlan(on: Services): Promise<{ checked: number; sent: number; failed: number }> {
  const total = { checked: 0, sent: 0, failed: 0 };
  let rows = await on.store.confirmedAfter(FIRST_ID);
  while (rows.length > 0) {
    for (const row of rows) {
      total.checked += 1;
      try {
        if ((await checkPlan(on, row)) === "sent") total.sent += 1;
      } catch (err) {
        total.failed += 1;
        console.error(`reminder ${row.id} failed`, err);
      }
    }
    rows = await on.store.confirmedAfter(rows.at(-1)!.id);
  }
  return total;
}
