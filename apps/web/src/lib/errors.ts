import { Address, xdr } from "@stellar/stellar-sdk";
import { POLICY } from "./config";

/** A refusal by the contracts. `code` is the policy's own error number, if it gave one. */
export class ChainError extends Error {
  constructor(message: string, readonly code: number | null = null) {
    super(message);
  }
}

const MESSAGES: Record<number, string> = {
  1: "This plan no longer exists. The owner may have removed it.",
  6: "The beneficiary can't also be the lawyer. Choose someone else.",
  10: "Only the beneficiary's passkey can do this.",
  20: "No claim is open on this plan. The owner may have checked in.",
  21: "The waiting period isn't over yet, so the money can't move.",
  22: "The date the owner set hasn't arrived yet, so the money can't move.",
  23: "A claim is already open.",
  24: "The owner checked in too recently for a claim to start.",
  25: "The lawyer hasn't confirmed yet, so a claim can't start.",
  30: "This plan has no lawyer.",
  31: "You've already confirmed.",
  32: "The owner was active a moment ago. Wait a few seconds and try again.",
};

export const messageFor = (code: number | null): string =>
  (code !== null && MESSAGES[code]) ||
  "The network refused this, so nothing was changed. Reload the page and try again.";

/**
 * A refused signature surfaces only as a generic auth error, so take the code
 * from the diagnostic event the policy contract itself raised.
 */
export function policyErrorCode(events: xdr.DiagnosticEvent[]): number | null {
  for (const { event } of events) {
    if (!event.contractId) continue;
    if (Address.contract(event.contractId.toXdr()).toString() !== POLICY) continue;
    for (const topic of event.body.v0.topics) {
      if (topic.type === "scvError" && topic.error.type === "sceContract") {
        return topic.error.contractCode;
      }
    }
  }
  return null;
}

export const describe = (err: unknown): string =>
  err instanceof Error && err.message ? err.message : "Something went wrong. Try again.";
