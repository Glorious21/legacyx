import { hash } from "@stellar/stellar-sdk";

export type Bytes = Uint8Array<ArrayBuffer>;

export const sha256 = (data: Uint8Array): Bytes => new Uint8Array(hash(data));
export const utf8 = (text: string): Bytes => new TextEncoder().encode(text);

export const toHex = (data: Uint8Array): string =>
  Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");

export function fromHex(hex: string): Bytes {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) throw new Error("Invalid hex");
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
