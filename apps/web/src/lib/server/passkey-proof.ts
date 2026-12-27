import "server-only";
import { createHash, createPublicKey, verify } from "node:crypto";
import { fromHex, type Bytes } from "../bytes";
import { passkeyDomain } from "../passkey";
import type { PasskeyProof } from "../reminder-types";

/** The fixed header that turns a raw P-256 point into a key Node can read. */
const SPKI_HEADER = "3059301306072a8648ce3d020106082a8648ce3d030107034200";
const POINT_HEX = 130;
const PRESENT_AND_VERIFIED = 0x05;

/** True when this passkey answered this challenge, on this site, with the person verified. */
export function isValidProof(
  proof: PasskeyProof, keyDataHex: string, challenge: Bytes, origin: string,
): boolean {
  try {
    const authenticatorData = Buffer.from(fromHex(proof.authenticatorData));
    const clientDataJSON = Buffer.from(fromHex(proof.clientDataJSON));
    const client = JSON.parse(clientDataJSON.toString("utf8")) as Record<string, unknown>;
    const domain = passkeyDomain(new URL(origin).hostname);
    const flags = authenticatorData[32] ?? 0;
    if (client.type !== "webauthn.get" || client.origin !== origin ||
        client.challenge !== Buffer.from(challenge).toString("base64url") ||
        !authenticatorData.subarray(0, 32).equals(createHash("sha256").update(domain).digest()) ||
        (flags & PRESENT_AND_VERIFIED) !== PRESENT_AND_VERIFIED) {
      return false;
    }
    const key = createPublicKey({
      key: Buffer.from(SPKI_HEADER + keyDataHex.slice(0, POINT_HEX), "hex"), format: "der", type: "spki",
    });
    const signed = Buffer.concat([authenticatorData, createHash("sha256").update(clientDataJSON).digest()]);
    return verify("sha256", signed, key, fromHex(proof.signature));
  } catch {
    return false;
  }
}
