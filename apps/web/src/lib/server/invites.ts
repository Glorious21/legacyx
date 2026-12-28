import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";
import { fromHex } from "../bytes";
import { RELAYER } from "../config";
import { accountAddress, credentialIdOf, isKeyData } from "../encoding";
import type { InvitedPlan, InviteKind, InviteView } from "../invite-types";
import { store, type InviteRow } from "./invite-store";

export class InviteError extends Error {}

const LIFETIME_MS = 48 * 60 * 60 * 1000;
const secret = () => randomBytes(24).toString("base64url");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const text = (value: unknown): string => (typeof value === "string" ? value : "");

const view = (row: InviteRow): InviteView => ({
  role: row.role,
  expired: row.account === null && Date.parse(row.expires_at) <= Date.now(),
  accepted: row.account && row.key_data ? { account: row.account, keyData: row.key_data } : null,
  plan: row.plan_account && row.plan_rule !== null
    ? { account: row.plan_account, ruleId: row.plan_rule }
    : null,
});

export async function createInvite(role: unknown) {
  if (role !== "heir" && role !== "lawyer" && role !== "backup") throw new InviteError("Choose beneficiary or lawyer.");
  const token = secret();
  const ownerKey = secret();
  await store().create({
    token_hash: sha(token),
    owner_hash: sha(ownerKey),
    role: role satisfies InviteKind,
    expires_at: new Date(Date.now() + LIFETIME_MS).toISOString(),
    account: null,
    key_data: null,
    plan_account: null,
    plan_rule: null,
  });
  return { token, ownerKey };
}

async function find(token: unknown): Promise<InviteRow> {
  const row = await store().find(sha(text(token)));
  if (!row) throw new InviteError("This invite link isn't valid. Ask the owner for a new one.");
  return row;
}

export async function openInvite(token: unknown): Promise<InviteView> {
  return view(await find(token));
}

export async function acceptInvite(token: unknown, keyData: unknown): Promise<InviteView> {
  const key = text(keyData);
  if (!isKeyData(key)) throw new InviteError("This passkey couldn't be read. Try again.");
  const row = await find(token);
  const account = accountAddress(credentialIdOf(fromHex(key)), RELAYER);
  const accepted = await store().accept(row.token_hash, account, key);
  if (!accepted) {
    throw new InviteError("This invite has already been used or has expired. Ask the owner for a new one.");
  }
  return view(accepted);
}

/** Tells the invited person where the finished plan is. */
export async function completeInvite(
  token: unknown, ownerKey: unknown, account: unknown, ruleId: unknown,
): Promise<InviteView> {
  const row = await find(token);
  if (row.owner_hash !== sha(text(ownerKey))) throw new InviteError("Only the owner can do this.");
  if (!StrKey.isValidContract(text(account)) || !Number.isInteger(ruleId) || Number(ruleId) < 0) {
    throw new InviteError("That plan couldn't be read.");
  }
  await store().complete(row.token_hash, text(account), Number(ruleId));
  return view({ ...row, plan_account: text(account), plan_rule: Number(ruleId) });
}

/**
 * Plans an heir or lawyer was invited to, for someone who lost their link. It needs no proof, as
 * Stellar already shows everyone which passkeys and accounts a plan names.
 */
export async function plansFor(account: unknown): Promise<InvitedPlan[]> {
  if (!StrKey.isValidContract(text(account))) throw new InviteError("That isn't an account address.");
  const found = new Map<string, InvitedPlan>();
  for (const { role, plan_account, plan_rule } of await store().plansOf(text(account))) {
    if (role === "backup" || !plan_account || plan_rule === null) continue;
    found.set(`${role}|${plan_account}|${plan_rule}`, { role, plan: { account: plan_account, ruleId: plan_rule } });
  }
  return [...found.values()];
}
