import {
  Account, BASE_FEE, Operation, TransactionBuilder, authorizeEntry, rpc, scValToNative, xdr,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { post } from "./api";
import { fromHex, sha256, toHex, type Bytes } from "./bytes";
import { NETWORK, OWNER_RULE, POLICY, RELAYER, RPC_URL, TOKEN, VERIFIER } from "./config";
import {
  addr, bytes, credentialIdOf, i128, map, none, passkeySigner, struct, sym, u32, u64, vec,
} from "./encoding";
import { ChainError, messageFor, policyErrorCode } from "./errors";
import { signDigest, type Session } from "./passkey";
import type { PlanRef } from "./invite-types";
import { BUSY, busyIfQueueFull, retryWhileBusy } from "./retry";

const server = new rpc.Server(RPC_URL);
/** About five minutes. Long enough for a slow passkey prompt. */
const SIGNATURE_LEDGERS = 60;
/** How long to keep asking a busy RPC server before telling the person. */
const MAX_WAIT_MS = 20_000;

type Call = { contract: string; method: string; args: xdr.ScVal[] };

async function simulate({ contract, method, args }: Call) {
  const operation = Operation.invokeContractFunction({ contract, function: method, args });
  const tx = new TransactionBuilder(new Account(RELAYER, "0"), {
    fee: BASE_FEE, networkPassphrase: NETWORK,
  }).addOperation(operation).setTimeout(60).build();
  const sim = await retryWhileBusy(
    () => server.simulateTransaction(tx).catch(busyIfQueueFull), Date.now() + MAX_WAIT_MS);
  // Not a ChainError: that would mean the contracts refused, and callers read it as "no such account".
  if (sim === BUSY) throw new Error("The network is busy. Nothing was changed. Try again in a moment.");
  if (rpc.Api.isSimulationError(sim)) {
    const code = policyErrorCode(sim.events);
    throw new ChainError(messageFor(code), code);
  }
  return { sim, operation };
}

async function read<T>(call: Call): Promise<T> {
  const { sim } = await simulate(call);
  if (!sim.result) throw new ChainError(messageFor(null));
  return scValToNative(sim.result.retval) as T;
}

const countCalls = (call: xdr.SorobanAuthorizedInvocation): number =>
  1 + call.subInvocations.reduce((n, sub) => n + countCalls(sub), 0);

/** Signs for `account` with the session's passkey, under that account's rule `ruleId`. */
type As = { session: Session; account: string; ruleId: number };

async function write(call: Call, as?: As): Promise<{ hash: string; returnValue: string | null }> {
  const { sim, operation } = await simulate(call);
  const auth: string[] = [];
  for (const entry of sim.result?.auth ?? []) {
    if (!as) throw new ChainError(messageFor(null));
    const signed = await authorizeEntry(entry, async (_preimage, payload) => {
      const ruleIds = vec(Array.from({ length: countCalls(entry.rootInvocation) }, () => u32(as.ruleId)));
      const digest: Bytes = sha256(struct({
        account: addr(as.account),
        context_rule_ids: ruleIds,
        signature_payload: bytes(payload),
      }).toXdr());
      const proof = await signDigest(as.session, digest);
      const signers = map([[passkeySigner(fromHex(as.session.keyData)), bytes(proof)]]);
      return { signatureScVal: struct({ context_rule_ids: ruleIds, signers }) };
    }, sim.latestLedger + SIGNATURE_LEDGERS, NETWORK);
    auth.push(signed.toXdr("base64"));
  }
  const body = operation.body;
  if (body.type !== "invokeHostFunction") throw new Error("Unexpected operation");
  return post("/api/relay", { func: body.invokeHostFunctionOp.hostFunction.toXdr("base64"), auth });
}

export type PlanSettings = {
  attester: string | null;
  silence: number;
  challenge: number;
  fallback: number;
  unlockAt: number;
};

export type Status = {
  heirKey: string | null;
  attester: string | null;
  silencePeriod: number;
  challengeWindow: number;
  lawyerFallback: number;
  unlockAt: number;
  lastAlive: number;
  silenceEndsAt: number;
  attested: boolean;
  canStartClaim: boolean;
  claimStartedAt: number | null;
  transferFrom: number | null;
};

type RawStatus = {
  plan: {
    heir: [string, string, Uint8Array?];
    attester?: string | null;
    silence_period: bigint;
    challenge_window: bigint;
    lawyer_fallback: bigint;
    unlock_at: bigint;
    last_alive: bigint;
    claim_started?: bigint | null;
  };
  silence_ends_at: bigint;
  attested: boolean;
  can_start_claim: boolean;
  transfer_allowed_from?: bigint | null;
};

const seconds = (value: bigint | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);
const planArgs = ({ account, ruleId }: PlanRef) => [addr(account), u32(ruleId)];
const onPolicy = (method: string, plan: PlanRef, ...rest: xdr.ScVal[]): Call =>
  ({ contract: POLICY, method, args: [...planArgs(plan), ...rest] });
async function asOwner(session: Session): Promise<As> {
  if (!session.mainKey) return { session, account: session.account, ruleId: OWNER_RULE };
  const backup = (await loadRules(session.account)).backups.find(({ keyData }) => keyData === session.keyData);
  if (!backup) throw new Error("This backup passkey doesn't open this fund, or it was removed.");
  return { session, account: session.account, ruleId: backup.ruleId };
}

export async function getStatus(plan: PlanRef): Promise<Status> {
  const raw = await read<RawStatus>(onPolicy("get_status", plan));
  const heirKey = raw.plan.heir[2];
  return {
    heirKey: heirKey ? toHex(heirKey) : null,
    attester: raw.plan.attester ?? null,
    silencePeriod: Number(raw.plan.silence_period),
    challengeWindow: Number(raw.plan.challenge_window),
    lawyerFallback: Number(raw.plan.lawyer_fallback),
    unlockAt: Number(raw.plan.unlock_at),
    lastAlive: Number(raw.plan.last_alive),
    silenceEndsAt: Number(raw.silence_ends_at),
    attested: raw.attested,
    canStartClaim: raw.can_start_claim,
    claimStartedAt: seconds(raw.plan.claim_started),
    transferFrom: seconds(raw.transfer_allowed_from),
  };
}

export const getBalance = (account: string): Promise<bigint> =>
  read<bigint>({ contract: TOKEN, method: "balance", args: [addr(account)] });

type RawRule = { id: number; context_type: [string, ...unknown[]]; policies: string[]; signers: [string, string, Uint8Array?][] };
const getRule = (account: string, id: number): Promise<RawRule> =>
  read<RawRule>({ contract: account, method: "get_context_rule", args: [u32(id)] });

export const accountExists = (account: string): Promise<boolean> =>
  getRule(account, OWNER_RULE).then(() => true, (err: unknown) => {
    if (err instanceof ChainError) return false;
    throw err;
  });

/** Rebuilds a session from the chain, for someone signing in on a new device. */
export async function loadSession(account: string, credentialId?: Bytes): Promise<Session> {
  const missing = "No LegacyX account uses this passkey. Create one, or try another passkey.";
  const rule = await getRule(account, OWNER_RULE).catch((err: unknown) => {
    throw err instanceof ChainError ? new Error(missing) : err;
  });
  const keyData = rule.signers[0]?.[2];
  if (!keyData) throw new Error(missing);
  const mainKey = toHex(keyData);
  const idOf = (key: string) => toHex(credentialIdOf(fromHex(key)));
  if (!credentialId || idOf(mainKey) === toHex(credentialId)) return { account, keyData: mainKey };
  const backup = (await loadRules(account)).backups.find((entry) => idOf(entry.keyData) === toHex(credentialId));
  if (!backup) throw new Error("This backup passkey was removed, or was never confirmed. Try another passkey.");
  return { account, keyData: backup.keyData, mainKey };
}

/** Every rule after the owner's. Ids only ever go up, so removed rules leave gaps to step over. */
async function* laterRules(account: string): AsyncGenerator<RawRule> {
  const count = await read<number>({ contract: account, method: "get_context_rules_count", args: [] });
  let seen = 1;
  for (let id = OWNER_RULE + 1; seen < count && id < 200; id++) {
    let rule: RawRule;
    try {
      rule = await getRule(account, id);
    } catch (err) {
      if (err instanceof ChainError) continue;
      throw err;
    }
    seen += 1;
    yield rule;
  }
}

export async function findPlan(account: string): Promise<PlanRef | null> {
  for await (const { id, policies } of laterRules(account)) {
    if (policies.includes(POLICY)) return { account, ruleId: id };
  }
  return null;
}

export type Backup = { ruleId: number; keyData: string };

/** The key of a rule that lets one passkey do anything, which is what a backup is. */
export function backupKey({ context_type: [type], policies, signers }: Omit<RawRule, "id">): string | null {
  const [kind, verifier, key] = signers[0] ?? [];
  return type === "Default" && policies.length === 0 && signers.length === 1 &&
    kind === "External" && verifier === VERIFIER && key ? toHex(key) : null;
}

export async function loadRules(account: string): Promise<{ plan: PlanRef | null; backups: Backup[] }> {
  let plan: PlanRef | null = null;
  const backups: Backup[] = [];
  for await (const rule of laterRules(account)) {
    if (rule.policies.includes(POLICY)) plan ??= { account, ruleId: rule.id };
    const keyData = backupKey(rule);
    if (keyData) backups.push({ ruleId: rule.id, keyData });
  }
  return { plan, backups };
}

/** Every passkey that may act as the account's owner. */
export async function ownerKeys(account: string): Promise<string[]> {
  const [{ keyData }, { backups }] = await Promise.all([loadSession(account), loadRules(account)]);
  return [keyData, ...backups.map((backup) => backup.keyData)];
}

/**
 * A backup gets a rule of its own. A second signer on the owner's rule would mean both
 * passkeys had to sign everything, so losing either would lock the owner out.
 */
export async function addBackup(session: Session, keyData: string): Promise<{ ruleId: number; hash: string }> {
  const { hash, returnValue } = await write({
    contract: session.account,
    method: "add_context_rule",
    args: [vec([sym("Default")]), nativeToScVal("backup"), none(), vec([passkeySigner(fromHex(keyData))]), map([])],
  }, await asOwner(session));
  if (!returnValue) throw new ChainError(messageFor(null));
  return { ruleId: (scValToNative(xdr.ScVal.fromXdr(returnValue, "base64")) as { id: number }).id, hash };
}

export const removeBackup = async (session: Session, ruleId: number) =>
  write({ contract: session.account, method: "remove_context_rule", args: [u32(ruleId)] }, await asOwner(session));

export async function createPlan(
  session: Session, heirKeyData: string, settings: PlanSettings,
): Promise<{ plan: PlanRef; hash: string }> {
  const params = struct({
    attester: settings.attester ? addr(settings.attester) : none(),
    monitor: none(),
    silence_period: u64(settings.silence),
    challenge_window: u64(settings.challenge),
    lawyer_fallback: u64(settings.fallback),
    max_monitor_extension: u64(0),
    unlock_at: u64(settings.unlockAt),
  });
  const { hash, returnValue } = await write({
    contract: session.account,
    method: "add_context_rule",
    args: [
      vec([sym("CallContract"), addr(TOKEN)]), nativeToScVal("heir"), none(),
      vec([passkeySigner(fromHex(heirKeyData))]), map([[addr(POLICY), params]]),
    ],
  }, await asOwner(session));
  if (!returnValue) throw new ChainError(messageFor(null));
  const rule = scValToNative(xdr.ScVal.fromXdr(returnValue, "base64")) as { id: number };
  return { plan: { account: session.account, ruleId: rule.id }, hash };
}

export const checkIn = async (session: Session, plan: PlanRef) =>
  write(onPolicy("check_in", plan), await asOwner(session));

export const setLawyer = async (session: Session, plan: PlanRef, lawyer: string | null) =>
  write(onPolicy("set_attester", plan, lawyer ? addr(lawyer) : none()), await asOwner(session));

export const removePlan = async (session: Session, plan: PlanRef) =>
  write({ contract: plan.account, method: "remove_context_rule", args: [u32(plan.ruleId)] }, await asOwner(session));

/** The lawyer signs with their own account. */
export const attest = async (session: Session, plan: PlanRef) =>
  write(onPolicy("attest", plan), await asOwner(session));

export const startClaim = (plan: PlanRef) => write(onPolicy("start_claim", plan));

const transfer = (from: string, to: string, amount: bigint): Call =>
  ({ contract: TOKEN, method: "transfer", args: [addr(from), addr(to), i128(amount)] });

/** The heir's passkey signs for the owner's account, using the heir rule. */
export const claim = (session: Session, plan: PlanRef, amount: bigint) =>
  write(transfer(plan.account, session.account, amount), { session, account: plan.account, ruleId: plan.ruleId });

export const sendFunds = async (session: Session, to: string, amount: bigint) =>
  write(transfer(session.account, to, amount), await asOwner(session));
