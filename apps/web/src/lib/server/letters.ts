import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { Address, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { getStatus, loadSession, type Status } from "../chain";
import { APP_URL, POLICY, RPC_URL } from "../config";
import type { PlanRef } from "../invite-types";
import { letterChallenge, MAX_LETTER, type LetterAction } from "../letter-types";
import type { PasskeyProof } from "../reminder-types";
import { supabaseLetters, type LetterStore } from "./letter-store";
import { isValidProof } from "./passkey-proof";

export class LetterError extends Error {}

export type LetterServices = {
  store: LetterStore;
  status: (plan: PlanRef) => Promise<Status>;
  ownerKey: (account: string) => Promise<string>;
  /** The plan whose heir received money in this transaction, or null. */
  claimIn: (hash: string) => Promise<PlanRef | null>;
  key: Buffer;
  origin: string;
  now: () => number;
};

/** Null until storage is set up, so the app can hide letters instead of failing. */
export function letterServices(request: Request): LetterServices | null {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RELAYER_SECRET } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !RELAYER_SECRET) return null;
  return {
    store: supabaseLetters(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY),
    status: getStatus,
    ownerKey: async (account) => (await loadSession(account)).keyData,
    claimIn,
    key: letterKey(RELAYER_SECRET),
    origin: APP_URL ? new URL(APP_URL).origin : `http://${request.headers.get("host")}`,
    now: Date.now,
  };
}

export function requiredLetters(request: Request): LetterServices {
  const found = letterServices(request);
  if (!found) throw new LetterError("Letters aren't available on this site.");
  return found;
}

export const letterKey = (secret: string): Buffer =>
  Buffer.from(hkdfSync("sha256", secret, "", "legacyx-letters", 32));

const NONCE = 12, TAG = 16;
/** Ties a sealed letter to its plan, so it can't be moved to another heir's row. */
const planLabel = ({ account, ruleId }: PlanRef) => Buffer.from(`${account}|${ruleId}`);

export function seal(text: string, plan: PlanRef, key: Buffer): string {
  const nonce = randomBytes(NONCE);
  const cipher = createCipheriv("aes-256-gcm", key, nonce).setAAD(planLabel(plan));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString("base64");
}

export function unseal(sealed: string, plan: PlanRef, key: Buffer): string {
  const data = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, NONCE), { authTagLength: TAG })
    .setAAD(planLabel(plan)).setAuthTag(data.subarray(NONCE, NONCE + TAG));
  return Buffer.concat([decipher.update(data.subarray(NONCE + TAG)), decipher.final()]).toString("utf8");
}

/** Reads the event our policy contract publishes when it lets an heir take money. */
export function claimFrom(events: xdr.ContractEvent[]): PlanRef | null {
  for (const { contractId, body } of events) {
    if (!contractId || Address.contract(contractId.toXdr()).toString() !== POLICY) continue;
    const [name, account] = body.v0.topics.map((topic) => scValToNative(topic) as unknown);
    const data = scValToNative(body.v0.data) as { rule_id?: number; amount?: bigint };
    if (name === "heir_transfer" && typeof account === "string" &&
        typeof data.rule_id === "number" && (data.amount ?? 0n) > 0n) {
      return { account, ruleId: data.rule_id };
    }
  }
  return null;
}

async function claimIn(hash: string): Promise<PlanRef | null> {
  const found = await new rpc.Server(RPC_URL).getTransaction(hash);
  return found.status === rpc.Api.GetTransactionStatus.SUCCESS
    ? claimFrom(found.events.contractEventsXdr.flat()) : null;
}

export async function releaseAfterClaim(on: LetterServices, hash: string): Promise<void> {
  const plan = await on.claimIn(hash);
  if (plan) await on.store.release(plan);
}

const PROOF_LIFETIME_MS = 5 * 60_000;
type Proof = { at: unknown; proof: unknown };

function checkProof(
  on: LetterServices, action: LetterAction, plan: PlanRef, key: string, { at, proof }: Proof, text?: string,
): void {
  if (typeof at !== "number" || Math.abs(on.now() - at) > PROOF_LIFETIME_MS) {
    throw new LetterError("That took too long. Try again.");
  }
  const given = (typeof proof === "object" && proof !== null ? proof : {}) as PasskeyProof;
  if (!isValidProof(given, key, letterChallenge(action, plan, at, text), on.origin)) {
    throw new LetterError(action === "open" ? "Only the heir can open this letter." : "Only the owner can do this.");
  }
}

/** An empty letter deletes the one that was there. A changed letter waits for a claim again. */
export async function saveLetter(on: LetterServices, plan: PlanRef, text: unknown, proof: Proof): Promise<void> {
  if (typeof text !== "string" || text.length > MAX_LETTER) {
    throw new LetterError(`Keep your letter under ${MAX_LETTER.toLocaleString("en-GB")} characters.`);
  }
  checkProof(on, "save", plan, await on.ownerKey(plan.account), proof, text);
  await on.status(plan);
  if (!text.trim()) return on.store.remove(plan);
  await on.store.save({
    plan_account: plan.account, plan_rule: plan.ruleId, sealed: seal(text, plan, on.key), released: false,
  });
}

export async function readOwnLetter(on: LetterServices, plan: PlanRef, proof: Proof): Promise<string> {
  checkProof(on, "read", plan, await on.ownerKey(plan.account), proof);
  const row = await on.store.find(plan);
  return row ? unseal(row.sealed, plan, on.key) : "";
}

/** `hash` is the heir's own claim. It covers a release that is still on its way, or was missed. */
export async function openLetter(on: LetterServices, plan: PlanRef, proof: Proof, hash: unknown): Promise<string> {
  const { heirKey } = await on.status(plan);
  if (!heirKey) throw new LetterError("Only the heir can open this letter.");
  checkProof(on, "open", plan, heirKey, proof);
  const row = await on.store.find(plan);
  if (!row) throw new LetterError("There's no letter for this plan.");
  if (!row.released) {
    const claimed = typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash) ? await on.claimIn(hash) : null;
    if (claimed?.account !== plan.account || claimed.ruleId !== plan.ruleId) {
      throw new LetterError("This letter opens after you receive the money.");
    }
    await on.store.release(plan);
  }
  return unseal(row.sealed, plan, on.key);
}
