import "server-only";
import { Address, scValToNative, StrKey, xdr } from "@stellar/stellar-sdk";
import { POLICY, TOKEN } from "../config";
import type { PlanRef } from "../invite-types";
import { letterServices, releaseAfterClaim } from "./letters";
import { alertClaim, services } from "./reminders";

export type Followup = { kind: "claim-started" | "plan-removed"; plan: PlanRef } | { kind: "money-moved" };

/** What a successful call means for reminders and letters, or null if nothing. */
export function followupFor(funcXdr: string): Followup | null {
  const func = xdr.HostFunction.fromXdr(funcXdr, "base64");
  if (func.type !== "hostFunctionTypeInvokeContract") return null;
  const { contractAddress, functionName, args } = func.invokeContract;
  const contract = Address.fromScAddress(contractAddress).toString();
  const method = String(functionName);
  if (contract === TOKEN && method === "transfer") return { kind: "money-moved" };
  const values = args.map((arg) => scValToNative(arg) as unknown);
  if (contract === POLICY && method === "start_claim") return { kind: "claim-started", plan: planOf(values[0], values[1]) };
  if (method === "remove_context_rule") return { kind: "plan-removed", plan: planOf(contract, values[0]) };
  return null;
}

function planOf(account: unknown, ruleId: unknown): PlanRef {
  if (typeof account !== "string" || !StrKey.isValidContract(account) || typeof ruleId !== "number") {
    throw new Error("Unexpected arguments in a call that succeeded");
  }
  return { account, ruleId };
}

/** Runs after the person has their answer, so nothing here can hold up or fail a claim. */
export async function afterCall(funcXdr: string, hash: string, request: Request): Promise<void> {
  try {
    const next = followupFor(funcXdr);
    const reminders = services(request);
    const letters = letterServices(request);
    if (next?.kind === "claim-started" && reminders) await alertClaim(reminders, next.plan);
    if (next?.kind === "money-moved" && letters) await releaseAfterClaim(letters, hash);
    if (next?.kind === "plan-removed") {
      await letters?.store.remove(next.plan);
      const row = await reminders?.store.forPlan(next.plan);
      if (row) await reminders?.store.remove(row.id);
    }
  } catch (err) {
    console.error("follow-up failed", err);
  }
}
