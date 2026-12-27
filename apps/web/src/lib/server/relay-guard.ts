import { Address, xdr } from "@stellar/stellar-sdk";
import { POLICY, TOKEN } from "../config";

export class RelayRefused extends Error {}

const POLICY_CALLS = ["check_in", "set_attester", "attest", "start_claim"];
const ACCOUNT_CALLS = ["add_context_rule", "remove_context_rule"];

/** The relayer pays only for calls the app itself makes. */
export function checkCall(fn: xdr.HostFunction): { contract: string; method: string } {
  if (fn.type !== "hostFunctionTypeInvokeContract") {
    throw new RelayRefused("Only contract calls can be sponsored.");
  }
  const contract = Address.fromScAddress(fn.invokeContract.contractAddress).toString();
  const method = String(fn.invokeContract.functionName);
  const allowed =
    contract === POLICY ? POLICY_CALLS : contract === TOKEN ? ["transfer"] : ACCOUNT_CALLS;
  if (!allowed.includes(method)) throw new RelayRefused("This call can't be sponsored.");
  return { contract, method };
}

/**
 * The relayer is the source of every operation, so a "source account" credential would
 * borrow the relayer's own authority, for example to send its funds away.
 * Every authorisation must therefore be a signature from somebody else.
 */
export function checkAuth(entries: xdr.SorobanAuthorizationEntry[]): void {
  for (const { credentials } of entries) {
    if (credentials.type !== "sorobanCredentialsAddress" &&
        credentials.type !== "sorobanCredentialsAddressV2") {
      throw new RelayRefused("This call is missing a signature.");
    }
  }
}
