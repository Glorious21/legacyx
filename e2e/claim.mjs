// Runs the whole inheritance story on Stellar testnet and records the evidence.
//
// Signatures are real P-256 WebAuthn assertions checked by the deployed
// verifier, but the keys are generated in memory here, not by a phone.
// The token is testnet XLM unless TOKEN is set to another contract id.
import { execFileSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  Address, Asset, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder,
  authorizeEntry, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const POLICY = process.env.POLICY ?? "CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM";
const VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const TOKEN = process.env.TOKEN ?? Asset.native().contractId(Networks.TESTNET);
const SILENCE = 20, CHALLENGE = 15;
const OWNER_RULE = 0;
const AMOUNT = 50_000_000n;
const RP_ID = "localhost";

const server = new rpc.Server("https://soroban-testnet.stellar.org");
const sha256 = (b) => createHash("sha256").update(b).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- contract value encoding
const V = xdr.ScVal;
const sym = (s) => V.scvSymbol(s);
const vec = (items) => V.scvVec(items);
const bytes = (b) => V.scvBytes(b);
const addr = (a) => new Address(a).toScVal();
const u32 = (n) => nativeToScVal(n, { type: "u32" });
const u64 = (n) => nativeToScVal(n, { type: "u64" });
const i128 = (n) => nativeToScVal(n, { type: "i128" });
const map = (entries) => V.scvMap(entries.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
const struct = (o) => map(Object.keys(o).sort().map((k) => [sym(k), o[k]]));

// ---- keys
const localKey = (name) =>
  Keypair.fromSecret(
    execFileSync(`${ROOT}target/tools/cli30/stellar.exe`,
      ["keys", "secret", name, "--config-dir", `${ROOT}.stellar-keys`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim());
const relayer = localKey("relayer");
const lawyer = localKey("lawyer");
const monitor = localKey("monitor");

function passkey() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const point = Buffer.concat([
    Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url"),
  ]);
  const keyData = Buffer.concat([point, randomBytes(16)]); // public key, credential id
  return { privateKey, signer: vec([sym("External"), addr(VERIFIER), bytes(keyData)]) };
}

const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
function assertion(key, challenge) {
  const clientData = Buffer.from(JSON.stringify({
    type: "webauthn.get", challenge: challenge.toString("base64url"), origin: `https://${RP_ID}`,
  }));
  const authData = Buffer.concat([sha256(RP_ID), Buffer.from([0x05, 0, 0, 0, 0])]);
  const raw = sign("sha256", Buffer.concat([authData, sha256(clientData)]),
    { key: key.privateKey, dsaEncoding: "ieee-p1363" });
  // The host only accepts the low-S form.
  let s = BigInt(`0x${raw.subarray(32).toString("hex")}`);
  if (s > N / 2n) s = N - s;
  const signature = Buffer.concat([
    raw.subarray(0, 32), Buffer.from(s.toString(16).padStart(64, "0"), "hex"),
  ]);
  return Buffer.from(struct({
    authenticator_data: bytes(authData), client_data: bytes(clientData), signature: bytes(signature),
  }).toXdr());
}

// ---- transactions
class Rejected extends Error {
  constructor(sim) {
    super(sim.error);
    this.code = policyError(sim.events ?? []);
  }
}

/**
 * A refused signature surfaces only as a generic auth error, so take the code
 * from the diagnostic event the policy contract itself raised.
 */
function policyError(events) {
  for (const { event } of events) {
    if (!event.contractId || Address.contract(event.contractId.toXdr()).toString() !== POLICY) continue;
    for (const topic of event.body.v0.topics) {
      if (topic.type === "scvError" && topic.error.type === "sceContract") {
        return topic.error.contractCode;
      }
    }
  }
  return -1;
}

const nodes = (inv) => 1 + inv.subInvocations.reduce((n, i) => n + nodes(i), 0);

/** `as` = { account, ruleId, keys } signs for a smart account. */
async function submit(op, { signer = relayer, as } = {}) {
  const build = async (o) =>
    new TransactionBuilder(await server.getAccount(signer.publicKey()),
      { fee: BASE_FEE, networkPassphrase: Networks.TESTNET }).addOperation(o).setTimeout(60).build();
  const simulate = async (tx) => {
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Rejected(sim);
    return sim;
  };

  let tx = await build(op());
  let sim = await simulate(tx);
  if (as) {
    const until = sim.latestLedger + 60;
    const auth = await Promise.all((sim.result?.auth ?? []).map((entry) =>
      authorizeEntry(entry, async (_preimage, payload) => {
        const ruleIds = vec(Array.from({ length: nodes(entry.rootInvocation) }, () => u32(as.ruleId)));
        const digest = sha256(struct({
          account: addr(as.account), context_rule_ids: ruleIds, signature_payload: bytes(payload),
        }).toXdr());
        const signers = map(as.keys.map((k) => [k.signer, bytes(assertion(k, digest))]));
        return { signatureScVal: struct({ context_rule_ids: ruleIds, signers }) };
      }, until, Networks.TESTNET)));
    tx = await build(op(auth));
    sim = await simulate(tx); // runs __check_auth and the policy for real
  }
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(signer);
  const sent = await server.sendTransaction(ready);
  if (sent.status !== "PENDING") throw new Error(`send failed: ${sent.status}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 40, sleepStrategy: () => 1000 });
  if (done.status !== "SUCCESS") throw new Error(`transaction ${sent.hash}: ${done.status}`);
  return { hash: sent.hash, value: done.returnValue };
}

const call = (contract, fn, args) => (auth) =>
  Operation.invokeContractFunction({ contract, function: fn, args, auth });
const deployAccount = (key) => () => Operation.createCustomContract({
  address: new Address(relayer.publicKey()), wasmHash: Buffer.from(ACCOUNT_WASM, "hex"),
  salt: randomBytes(32), constructorArgs: [vec([key.signer]), map([])],
});

// ---- evidence
const steps = [];
async function ok(name, op, opts) {
  const r = await submit(op, opts);
  steps.push({ step: name, result: "success", tx: r.hash });
  console.log(`ok        ${name}  ${r.hash}`);
  return r.value;
}
async function rejected(name, code, op, opts) {
  try {
    await submit(op, opts);
  } catch (err) {
    if (!(err instanceof Rejected) || err.code !== code) throw err;
    steps.push({ step: name, result: `rejected by simulation, contract error ${code}` });
    console.log(`rejected  ${name}  (#${code})`);
    return;
  }
  throw new Error(`${name}: expected error ${code}, but it succeeded`);
}
/** Retries while the contract says it is too early. */
async function whenAllowed(name, waitCode, op, opts) {
  for (let i = 0; i < 40; i++) {
    try {
      return await ok(name, op, opts);
    } catch (err) {
      if (!(err instanceof Rejected) || err.code !== waitCode) throw err;
      await sleep(2000);
    }
  }
  throw new Error(`${name}: still too early after 80 s`);
}
async function balance(who) {
  const tx = new TransactionBuilder(await server.getAccount(relayer.publicKey()),
    { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(call(TOKEN, "balance", [addr(who)])()).setTimeout(60).build();
  return scValToNative((await server.simulateTransaction(tx)).result.retval);
}

// ---- the story
const owner = passkey(), heir = passkey();
const account = Address.fromScVal(await ok("deploy owner account", deployAccount(owner))).toString();
const heirAccount = Address.fromScVal(await ok("deploy heir account", deployAccount(heir))).toString();
await ok("fund owner account", call(TOKEN, "transfer", [addr(relayer.publicKey()), addr(account), i128(AMOUNT)]));

const params = struct({
  attester: addr(lawyer.publicKey()), monitor: addr(monitor.publicKey()),
  silence_period: u64(SILENCE), challenge_window: u64(CHALLENGE), lawyer_fallback: u64(3600),
  max_monitor_extension: u64(3600), unlock_at: u64(0),
});
const asOwner = { as: { account, ruleId: OWNER_RULE, keys: [owner] } };
const rule = scValToNative(await ok("owner creates plan", call(account, "add_context_rule", [
  vec([sym("CallContract"), addr(TOKEN)]), nativeToScVal("heir"), V.scvVoid(),
  vec([heir.signer]), map([[addr(POLICY), params]]),
]), asOwner));

const plan = [addr(account), u32(rule.id)];
const start = call(POLICY, "start_claim", plan);
const attest = call(POLICY, "attest", plan);
const claim = call(TOKEN, "transfer", [addr(account), addr(heirAccount), i128(AMOUNT)]);
const asHeir = { as: { account, ruleId: rule.id, keys: [heir] } };

await rejected("claim started while owner is active", 24, start);
await rejected("heir transfers before any claim", 20, claim, asHeir);
await sleep(SILENCE * 1000);
await whenAllowed("lawyer attests", 32, attest, { signer: lawyer });
await whenAllowed("claim starts", 24, start);
await rejected("heir transfers inside challenge window", 21, claim, asHeir);
await ok("owner vetoes by checking in", call(POLICY, "check_in", plan), asOwner);
await rejected("heir transfers after veto", 20, claim, asHeir);

await sleep(SILENCE * 1000);
await rejected("claim started without a new attestation", 25, start);
await whenAllowed("lawyer attests again", 32, attest, { signer: lawyer });
await whenAllowed("second claim starts", 24, start);
await sleep(CHALLENGE * 1000);
await rejected("transfer with no signature", 10, claim, { as: { ...asHeir.as, keys: [] } });
await whenAllowed("heir claims", 21, claim, asHeir);

const [left, received] = [await balance(account), await balance(heirAccount)];
if (left !== 0n || received !== AMOUNT) throw new Error(`balances: owner ${left}, heir ${received}`);
console.log(`heir account holds ${received}, owner account holds ${left}`);

mkdirSync(`${ROOT}docs/evidence`, { recursive: true });
writeFileSync(`${ROOT}docs/evidence/testnet-claim.json`, `${JSON.stringify({
  network: "testnet", ranAt: new Date().toISOString(), policy: POLICY, token: TOKEN,
  tokenIsTestnetXlm: TOKEN === Asset.native().contractId(Networks.TESTNET),
  ownerAccount: account, heirAccount, silenceSeconds: SILENCE, challengeSeconds: CHALLENGE,
  note: "Passkey signatures come from in-memory P-256 keys. The relayer account paid all fees except the lawyer's.",
  steps,
}, null, 2)}\n`);
