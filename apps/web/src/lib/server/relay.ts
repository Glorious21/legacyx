import "server-only";
import {
  Address, BASE_FEE, Keypair, Operation, TransactionBuilder, rpc, xdr,
} from "@stellar/stellar-sdk";
import { fromHex } from "../bytes";
import { NETWORK, RELAYER, RPC_URL, TOKEN } from "../config";
import {
  accountAddress, accountSalt, accountWasmHash, addr, credentialIdOf, i128, map, passkeySigner, vec,
} from "../encoding";
import { ChainError, messageFor, policyErrorCode } from "../errors";
import { checkAuth, checkCall, RelayRefused } from "./relay-guard";

const server = new rpc.Server(RPC_URL);
/** 5 XLM. Normal calls cost well under 1. */
const MAX_FEE = 50_000_000n;

function relayer(): Keypair {
  const secret = process.env.RELAYER_SECRET;
  if (!secret) throw new Error("RELAYER_SECRET is not set. See apps/web/.env.example.");
  const key = Keypair.fromSecret(secret);
  if (key.publicKey() !== RELAYER) {
    throw new Error("NEXT_PUBLIC_RELAYER does not match RELAYER_SECRET.");
  }
  return key;
}

type Sent = { hash: string; returnValue: string | null };

/** One transaction at a time: they all use the relayer's sequence number. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

type Check = (entries: xdr.SorobanAuthorizationEntry[]) => void;

async function send(operation: xdr.Operation, check: Check): Promise<Sent> {
  const key = relayer();
  // Another server instance may take the same sequence number, so try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    const source = await server.getAccount(key.publicKey());
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK })
      .addOperation(operation)
      .setTimeout(60)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      const code = policyErrorCode(sim.events);
      throw new ChainError(messageFor(code), code);
    }
    check(sim.result?.auth ?? []);
    const ready = rpc.assembleTransaction(tx, sim).build();
    if (BigInt(ready.fee) > MAX_FEE) throw new RelayRefused("This call costs too much to sponsor.");
    ready.sign(key);
    const sent = await server.sendTransaction(ready);
    if (sent.status === "TRY_AGAIN_LATER" ||
        (sent.status === "ERROR" && sent.errorResult?.result.type === "txBadSeq")) {
      continue;
    }
    if (sent.status === "ERROR") throw new ChainError(messageFor(null));
    const done = await server.pollTransaction(sent.hash, { attempts: 40, sleepStrategy: () => 1000 });
    if (done.status === "NOT_FOUND") {
      throw new ChainError("The network is slow to confirm this. Reload in a minute to see if it went through.");
    }
    if (done.status !== "SUCCESS") throw new ChainError(messageFor(null));
    return { hash: sent.hash, returnValue: done.returnValue?.toXdr("base64") ?? null };
  }
  throw new ChainError("The network is busy. Nothing was changed. Try again in a moment.");
}

export async function relayCall(funcXdr: string, authXdr: string[]): Promise<Sent> {
  let func: xdr.HostFunction;
  let auth: xdr.SorobanAuthorizationEntry[];
  try {
    func = xdr.HostFunction.fromXdr(funcXdr, "base64");
    auth = authXdr.map((entry) => xdr.SorobanAuthorizationEntry.fromXdr(entry, "base64"));
  } catch {
    throw new RelayRefused("This request couldn't be read.");
  }
  checkCall(func);
  checkAuth(auth);
  return inTurn(() => send(Operation.invokeHostFunction({ func, auth }), checkAuth));
}

const ourOwnCall: Check = () => undefined;

async function accountExists(account: string): Promise<boolean> {
  try {
    await server.getContractData(account, xdr.ScVal.scvLedgerKeyContractInstance());
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 404) return false;
    throw err;
  }
}

export async function deployAccount(keyDataHex: string): Promise<{ account: string }> {
  const keyData = fromHex(keyDataHex);
  const credentialId = credentialIdOf(keyData);
  const deployer = relayer().publicKey();
  const account = accountAddress(credentialId, deployer);
  return inTurn(async () => {
    if (!(await accountExists(account))) {
      await send(Operation.createCustomContract({
        address: new Address(deployer),
        wasmHash: accountWasmHash(),
        salt: accountSalt(credentialId),
        constructorArgs: [vec([passkeySigner(keyData)]), map([])],
      }), ourOwnCall);
    }
    return { account };
  });
}

const TEST_FUNDS = 100_000_000n;

export async function sendTestFunds(account: string): Promise<Sent> {
  if (!(await accountExists(account))) throw new RelayRefused("That account doesn't exist yet.");
  return inTurn(() => send(Operation.invokeContractFunction({
    contract: TOKEN,
    function: "transfer",
    args: [addr(relayer().publicKey()), addr(account), i128(TEST_FUNDS)],
  }), ourOwnCall));
}
