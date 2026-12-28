import "server-only";
import {
  type Account, Address, BASE_FEE, Keypair, Operation, TransactionBuilder, rpc, xdr,
} from "@stellar/stellar-sdk";
import { fromHex } from "../bytes";
import { FORWARDER, TRANSMITTER } from "../cctp";
import { getBalance, isNonceUsed } from "../chain";
import { NETWORK, RELAYER, RPC_URL, TOKEN } from "../config";
import {
  accountAddress, accountSalt, accountWasmHash, addr, bytes, credentialIdOf, i128, map, passkeySigner, vec,
} from "../encoding";
import { ChainError, messageFor, policyErrorCode } from "../errors";
import { channelKeys, withChannel } from "./channels";
import { confirm, networkLookups } from "./confirm";
import { checkAuth, checkCall, RelayRefused } from "./relay-guard";
import { BUSY, retryWhileBusy } from "./retry";

const server = new rpc.Server(RPC_URL);
/** 5 XLM. Normal calls cost well under 1. */
const MAX_FEE = 50_000_000n;
/** Leaves time to confirm the transaction within the routes' 120 second limit. */
const MAX_WAIT_MS = 60_000;
/** The public RPC server's "retry later" answer. */
const RPC_QUEUE_FULL = -32004;
const FAUCET_URL = "https://friendbot.stellar.org";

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

type Check = (entries: xdr.SorobanAuthorizationEntry[]) => void;

/** Testnet's faucet sets a channel up on first use, and again after a network reset. */
async function openChannel(channel: Keypair): Promise<Account | null> {
  try {
    return await server.getAccount(channel.publicKey());
  } catch (err) {
    if (!(err instanceof Error && /not found/i.test(err.message))) throw err;
    await fetch(`${FAUCET_URL}?addr=${channel.publicKey()}`);
    return null;
  }
}

/**
 * The channel gives the sequence number and pays the fee. The relayer stays the operation's
 * source, which is what lets `checkAuth` spot a call that borrows its authority.
 */
async function trySend(
  operation: xdr.Operation, check: Check, key: Keypair, channel: Keypair,
): Promise<Sent | typeof BUSY> {
  const source = await openChannel(channel);
  if (!source) return BUSY;
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK })
    .addOperation(operation)
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx).catch((err: unknown): typeof BUSY => {
    if ((err as { code?: number }).code === RPC_QUEUE_FULL) return BUSY;
    throw err;
  });
  if (sim === BUSY) return BUSY;
  if (rpc.Api.isSimulationError(sim)) {
    const code = policyErrorCode(sim.events);
    throw new ChainError(messageFor(code), code);
  }
  check(sim.result?.auth ?? []);
  const ready = rpc.assembleTransaction(tx, sim).build();
  if (BigInt(ready.fee) > MAX_FEE) throw new RelayRefused("This call costs too much to sponsor.");
  ready.sign(channel, key);
  const sent = await server.sendTransaction(ready);
  // Another server instance is using this channel. This transaction was not accepted.
  if (sent.status === "TRY_AGAIN_LATER" ||
      (sent.status === "ERROR" && sent.errorResult?.result.type === "txBadSeq")) {
    return BUSY;
  }
  if (sent.status === "ERROR") throw new ChainError(messageFor(null));
  const done = await confirm(sent.hash, BigInt(ready.sequence), networkLookups(server, channel));
  if (done === "replaced") return BUSY;
  if (done === "unknown") {
    throw new ChainError("The network is slow to confirm this. Reload in a minute to see if it went through.");
  }
  if (done.status !== "SUCCESS") throw new ChainError(messageFor(null));
  return { hash: sent.hash, returnValue: done.returnValue?.toXdr("base64") ?? null };
}

async function send(operation: xdr.Operation, check: Check): Promise<Sent> {
  const key = relayer();
  const channels = channelKeys(key);
  const sent = await retryWhileBusy(async () =>
    (await withChannel(channels, (channel) => trySend(operation, check, key, channel))) ?? BUSY,
  Date.now() + MAX_WAIT_MS);
  if (sent === BUSY) {
    throw new ChainError("The network is busy. Nothing was changed. Try again in a moment.");
  }
  return sent;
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
  return send(Operation.invokeHostFunction({ func, auth, source: RELAYER }), checkAuth);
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

export async function deployAccount(keyDataHex: string, pot = 0): Promise<{ account: string }> {
  const keyData = fromHex(keyDataHex);
  const credentialId = credentialIdOf(keyData);
  const deployer = relayer().publicKey();
  const account = accountAddress(credentialId, deployer, pot);
  if (!(await accountExists(account))) {
    await send(Operation.createCustomContract({
      address: new Address(deployer),
      wasmHash: accountWasmHash(),
      salt: accountSalt(credentialId, pot),
      constructorArgs: [vec([passkeySigner(keyData)]), map([])],
      source: deployer,
    }), ourOwnCall);
  }
  return { account };
}

/** One token. Testnet USDC comes from a faucet in small amounts, so it has to go round. */
const TEST_FUNDS = 10_000_000n;

export async function sendTestFunds(account: string): Promise<Sent> {
  if (!(await accountExists(account))) throw new RelayRefused("That account doesn't exist yet.");
  if ((await getBalance(RELAYER)) < TEST_FUNDS) {
    throw new RelayRefused("We've run out of test money for now. Try again later.");
  }
  return send(Operation.invokeContractFunction({
    contract: TOKEN,
    function: "transfer",
    args: [addr(relayer().publicKey()), addr(account), i128(TEST_FUNDS)],
    source: RELAYER,
  }), ourOwnCall);
}

export const isMinted = (nonce: Uint8Array): Promise<boolean> => isNonceUsed(TRANSMITTER, nonce);

/** Turns a message Circle has signed into USDC in the account it names. */
export const mintAndForward = (message: Uint8Array, attestation: Uint8Array): Promise<Sent> =>
  send(Operation.invokeContractFunction({
    contract: FORWARDER,
    function: "mint_and_forward",
    args: [bytes(message), bytes(attestation)],
    source: RELAYER,
  }), checkAuth);
