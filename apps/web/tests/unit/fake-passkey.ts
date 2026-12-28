import { createHash, generateKeyPairSync, sign } from "node:crypto";

export const ORIGIN = "https://legacyx.lifestyle";
export type Tweaks = { origin?: string; domain?: string; flags?: number; as?: FakePasskey };
export type FakePasskey = ReturnType<typeof fakePasskey>;

const sha = (data: string | Buffer) => createHash("sha256").update(data).digest();

/** Answers challenges the way a phone does. Tweaks make the answer wrong in one respect. */
export function fakePasskey() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const point = publicKey.export({ type: "spki", format: "der" }).subarray(-65).toString("hex");
  return {
    keyData: `${point}${"aa".repeat(16)}`,
    privateKey,
    prove(challenge: Uint8Array, { origin = ORIGIN, domain = "legacyx.lifestyle", flags = 5, as }: {
      origin?: string; domain?: string; flags?: number; as?: { privateKey: typeof privateKey };
    } = {}) {
      const authenticatorData = Buffer.concat([sha(domain), Buffer.from([flags, 0, 0, 0, 0])]);
      const clientDataJSON = Buffer.from(JSON.stringify({
        type: "webauthn.get", origin, challenge: Buffer.from(challenge).toString("base64url"),
      }));
      const signature = sign("sha256", Buffer.concat([authenticatorData, sha(clientDataJSON)]), as?.privateKey ?? privateKey);
      return {
        authenticatorData: authenticatorData.toString("hex"), clientDataJSON: clientDataJSON.toString("hex"),
        signature: signature.toString("hex"),
      };
    },
  };
}
