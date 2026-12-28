import { StrKey } from "@stellar/stellar-sdk";
import { concat, fromHex, toHex, utf8, type Bytes } from "./bytes";

/**
 * Circle's CCTP, from Base Sepolia to Stellar testnet. Addresses are from
 * https://developers.circle.com/cctp/references/stellar-contracts and .../contract-addresses,
 * and Base's record of Stellar's contract was checked on-chain.
 */
export const BASE_DOMAIN = 6;
export const STELLAR_DOMAIN = 27;
export const BASE_CHAIN_ID = 84532;
export const BASE_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
export const BASE_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
export const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
export const TRANSMITTER = "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY";
export const STELLAR_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const CIRCLE_API = "https://iris-api-sandbox.circle.com/v2";
/** Asks Circle to confirm in seconds, for a small fee, instead of about 20 minutes. */
export const FAST = 1000;

type Hex = `0x${string}`;
const hex = (data: Uint8Array): Hex => `0x${toHex(data)}`;

/** Bytes 0-23 zero, 24-27 version 0, 28-31 length, then the recipient's address as text. */
export function hookData(recipient: string): Bytes {
  if (!StrKey.isValidContract(recipient)) throw new Error("Not a LegacyX account address");
  const address = utf8(recipient);
  const head = new Uint8Array(32);
  new DataView(head.buffer).setUint32(28, address.length);
  return concat(head, address);
}

/**
 * The burn on Base. `mintRecipient` and `destinationCaller` must both be the forwarder:
 * anything else locks the money for good. The real recipient goes in the hook data.
 */
export function burnArgs(amount: bigint, recipient: string, maxFee: bigint) {
  const forwarder = hex(new Uint8Array(StrKey.decodeContract(FORWARDER)));
  return [
    amount, STELLAR_DOMAIN, forwarder, BASE_USDC, forwarder, maxFee, FAST, hex(hookData(recipient)),
  ] as const;
}

/** Circle quotes hundredths of a percent. A fifth is added in case it moves, and it is rounded up. */
export function maxFeeFor(amount: bigint, basisPoints: number): bigint {
  const scaled = BigInt(Math.ceil(basisPoints * 1_000));
  return (amount * scaled * 12n + 99_999_999n) / 100_000_000n;
}

export type Transfer = { nonce: Bytes; recipient: string; amount: bigint };

/** Reads a CCTP v2 message, and accepts only one that our forwarder can deliver. */
export function readMessage(messageHex: string): Transfer {
  const data = fromHex(messageHex.replace(/^0x/, ""));
  const wrong = new Error("This transfer wasn't made for LegacyX.");
  if (data.length < 376 + 32) throw wrong;
  const view = new DataView(data.buffer);
  const at = (offset: number) => new Uint8Array(data.slice(offset, offset + 32));
  const BODY = 148, HOOK = BODY + 228;
  const forwarder = toHex(new Uint8Array(StrKey.decodeContract(FORWARDER)));
  const right =
    view.getUint32(0) === 1 && view.getUint32(4) === BASE_DOMAIN && view.getUint32(8) === STELLAR_DOMAIN &&
    toHex(at(108)) === forwarder && toHex(at(BODY + 36)) === forwarder &&
    toHex(at(BODY + 4)) === BASE_USDC.slice(2).toLowerCase().padStart(64, "0");
  if (!right) throw wrong;
  const length = view.getUint32(HOOK + 28);
  const recipient = new TextDecoder().decode(data.slice(HOOK + 32, HOOK + 32 + length));
  if (!StrKey.isValidContract(recipient)) throw wrong;
  const number = (offset: number) => BigInt(`0x${toHex(at(offset))}`);
  return { nonce: at(12), recipient, amount: number(BODY + 68) - number(BODY + 164) };
}
