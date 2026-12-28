import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { concat, fromHex, sha256, toHex, utf8, type Bytes } from "./bytes";
import { ACCOUNT_WASM, NETWORK, VERIFIER } from "./config";

type ScVal = xdr.ScVal;

export const sym = (s: string): ScVal => xdr.ScVal.scvSymbol(s);
export const vec = (items: ScVal[]): ScVal => xdr.ScVal.scvVec(items);
export const bytes = (b: Uint8Array): ScVal => xdr.ScVal.scvBytes(b);
export const addr = (a: string): ScVal => new Address(a).toScVal();
export const u32 = (n: number): ScVal => nativeToScVal(n, { type: "u32" });
export const u64 = (n: number | bigint): ScVal => nativeToScVal(n, { type: "u64" });
export const i128 = (n: bigint): ScVal => nativeToScVal(n, { type: "i128" });
export const none = (): ScVal => xdr.ScVal.scvVoid();
export const map = (entries: [ScVal, ScVal][]): ScVal =>
  xdr.ScVal.scvMap(entries.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
/** Contract structs are maps with their field names in sorted order. */
export const struct = (fields: Record<string, ScVal>): ScVal =>
  map(Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [sym(k), v]));

const POINT_LENGTH = 65;

/**
 * What the verifier stores for a passkey: the uncompressed public key followed
 * by the credential id. The id is kept so the browser can be asked for that key.
 */
export function keyDataFrom(point: Uint8Array, credentialId: Uint8Array): Bytes {
  if (point.length !== POINT_LENGTH || point[0] !== 4) throw new Error("Not a P-256 public key");
  return concat(point, credentialId);
}

export const credentialIdOf = (keyData: Uint8Array): Bytes =>
  new Uint8Array(keyData.slice(POINT_LENGTH));

export function isKeyData(hex: string): boolean {
  return /^04[0-9a-f]{128}([0-9a-f]{2}){16,191}$/.test(hex);
}

export const passkeySigner = (keyData: Uint8Array): ScVal =>
  vec([sym("External"), addr(VERIFIER), bytes(keyData)]);

/** The highest pot number. The main account is pot 0. */
export const MAX_POT = 5;

/** Pot 0 must stay the plain hash: accounts people already have depend on it. */
export const accountSalt = (credentialId: Uint8Array, pot = 0): Bytes =>
  sha256(pot === 0 ? credentialId : concat(credentialId, utf8(`|legacyx-pot|${pot}`)));

/** A passkey always leads to the same accounts, so nothing else has to be remembered. */
export function accountAddress(credentialId: Uint8Array, deployer: string, pot = 0): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: sha256(utf8(NETWORK)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: new Address(deployer).toScAddress(),
          salt: accountSalt(credentialId, pot),
        }),
      ),
    }),
  );
  return Address.contract(sha256(preimage.toXdr())).toString();
}

export const accountWasmHash = (): Bytes => fromHex(ACCOUNT_WASM);

/** Raw r||s in the low-S form the network requires, from the DER a browser returns. */
export function rawSignature(der: Uint8Array): Bytes {
  const order = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  let at = 2;
  const readInt = (): bigint => {
    const length = der[at + 1];
    if (der[at] !== 0x02 || length === undefined) throw new Error("Unexpected signature format");
    const value = BigInt(`0x${toHex(der.slice(at + 2, at + 2 + length))}`);
    at += 2 + length;
    return value;
  };
  if (der[0] !== 0x30) throw new Error("Unexpected signature format");
  const r = readInt();
  const s = readInt();
  const lowS = s > order / 2n ? order - s : s;
  return fromHex([r, lowS].map((n) => n.toString(16).padStart(64, "0")).join(""));
}

/**
 * Six digits both people can read aloud. It covers the invite, the account and
 * the key, so a different key behind the same link gives a different code.
 */
export function verificationCode(token: string, account: string, keyDataHex: string): string {
  const digest = sha256(utf8(`legacyx-invite|${token}|${account}|${keyDataHex}`));
  const n = new DataView(digest.buffer).getUint32(0) % 1_000_000;
  const digits = n.toString().padStart(6, "0");
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}
