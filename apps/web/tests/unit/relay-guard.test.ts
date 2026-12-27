import { Address, Asset, Keypair, Networks, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { POLICY, TOKEN } from "@/lib/config";
import { checkAuth, checkCall, RelayRefused } from "@/lib/server/relay-guard";

const ACCOUNT = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

function functionOf(op: xdr.Operation): xdr.HostFunction {
  if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
  return op.body.invokeHostFunctionOp.hostFunction;
}
const call = (contract: string, method: string) =>
  functionOf(Operation.invokeContractFunction({ contract, function: method, args: [] }));

describe("checkCall", () => {
  it.each([[POLICY, "check_in"], [POLICY, "attest"], [POLICY, "start_claim"], [POLICY, "set_attester"],
    [TOKEN, "transfer"], [ACCOUNT, "add_context_rule"], [ACCOUNT, "remove_context_rule"]])(
    "pays for %s %s", (contract, method) => expect(checkCall(call(contract, method))).toEqual({ contract, method }));

  it.each([[TOKEN, "approve"], [TOKEN, "burn"], [TOKEN, "transfer_from"], [TOKEN, "add_context_rule"],
    [POLICY, "install"], [POLICY, "transfer"], [ACCOUNT, "transfer"], [ACCOUNT, "execute"]])(
    "won't pay for %s %s", (contract, method) =>
      expect(() => checkCall(call(contract, method))).toThrow(RelayRefused));

  it("won't deploy or upload contracts", () => {
    const deploy = Operation.createCustomContract({
      address: new Address(Keypair.random().publicKey()), wasmHash: new Uint8Array(32), salt: new Uint8Array(32),
    });
    expect(() => checkCall(functionOf(deploy))).toThrow(RelayRefused);
    expect(() => checkCall(functionOf(Operation.uploadContractWasm({ wasm: new Uint8Array(4) })))).toThrow(RelayRefused);
    expect(() => checkCall(functionOf(Operation.createStellarAssetContract({ asset: Asset.native() })))).toThrow(RelayRefused);
  });
});

describe("checkAuth", () => {
  const invocation = new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({
        contractAddress: Address.fromString(TOKEN).toScAddress(), functionName: "transfer", args: [],
      })),
    subInvocations: [],
  });
  const entry = (credentials: xdr.SorobanCredentials) =>
    new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation: invocation });
  const signed = entry(xdr.SorobanCredentials.sorobanCredentialsAddress(new xdr.SorobanAddressCredentials({
    address: Address.fromString(ACCOUNT).toScAddress(), nonce: 1n, signatureExpirationLedger: 1,
    signature: nativeToScVal(null),
  })));
  const borrowed = entry(xdr.SorobanCredentials.sorobanCredentialsSourceAccount());

  it("accepts signatures from other accounts, or none at all", () => {
    expect(() => checkAuth([signed])).not.toThrow();
    expect(() => checkAuth([])).not.toThrow();
  });
  it("refuses to lend the relayer's own authority", () => {
    expect(() => checkAuth([borrowed])).toThrow(RelayRefused);
    expect(() => checkAuth([signed, borrowed])).toThrow(RelayRefused);
  });
});

it("tests run against testnet", () => expect(TOKEN).toBe(Asset.native().contractId(Networks.TESTNET)));
