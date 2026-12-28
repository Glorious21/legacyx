import { StrKey } from "@stellar/stellar-sdk";
import { fromHex, toHex, utf8, type Bytes } from "./bytes";
import { accountAddress, bytes, credentialIdOf, keyDataFrom, rawSignature, struct } from "./encoding";
import { APP_URL, RELAYER } from "./config";
import type { PasskeyProof } from "./reminder-types";

export type Session = {
  account: string;
  keyData: string;
  /** Set when `keyData` is a backup: the account's first passkey, which its pots are numbered from. */
  mainKey?: string;
};

export class PasskeyError extends Error {}

/**
 * The domain a passkey belongs to. Browsers refuse a domain other than the page's own, so any
 * other address, such as the backup site or localhost, uses its own and has separate passkeys.
 */
export function passkeyDomain(hostname: string, appUrl = APP_URL): string {
  const main = appUrl ? new URL(appUrl).hostname : hostname;
  return hostname.endsWith(`.${main}`) ? main : hostname;
}

const cancelled = (err: unknown) =>
  err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError");

function requireSupport() {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    throw new PasskeyError(
      "This browser can't use passkeys. Open this page in an up-to-date Safari, Chrome or Edge.",
    );
  }
}

/** `account` is for a backup. The passkey remembers it, as its address can't be worked out from the key. */
export async function createPasskey(name: string, account?: string): Promise<{ keyData: string }> {
  requireSupport();
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({
      publicKey: {
        rp: { id: passkeyDomain(location.hostname), name: "LegacyX" },
        user: { id: account ? utf8(account) : crypto.getRandomValues(new Uint8Array(32)), name, displayName: name },
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      },
    });
  } catch (err) {
    if (cancelled(err)) throw new PasskeyError("No passkey was created. Try again when you're ready.");
    throw err;
  }
  const publicKeyCredential = credential as PublicKeyCredential;
  const response = publicKeyCredential.response as AuthenticatorAttestationResponse;
  const spki = response.getPublicKey();
  if (!spki || response.getPublicKeyAlgorithm() !== -7) {
    throw new PasskeyError("This device made a kind of passkey LegacyX can't use. Try another device.");
  }
  // For P-256 the uncompressed point is always the last 65 bytes.
  const point = new Uint8Array(spki).slice(-65);
  return { keyData: toHex(keyDataFrom(point, new Uint8Array(publicKeyCredential.rawId))) };
}

async function assert(challenge: Bytes, credentialId?: Bytes): Promise<PublicKeyCredential> {
  requireSupport();
  try {
    const credential = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: passkeyDomain(location.hostname),
        userVerification: "required",
        allowCredentials: credentialId ? [{ type: "public-key", id: credentialId }] : [],
      },
    });
    return credential as PublicKeyCredential;
  } catch (err) {
    if (cancelled(err)) throw new PasskeyError("Not signed, so nothing was changed.");
    throw err;
  }
}

/** Finds the account behind a passkey already saved on this device. */
export async function findAccount(): Promise<{ account: string; credentialId: Bytes }> {
  const credential = await assert(crypto.getRandomValues(new Uint8Array(32)));
  const credentialId = new Uint8Array(credential.rawId);
  const { userHandle } = credential.response as AuthenticatorAssertionResponse;
  const remembered = userHandle ? new TextDecoder().decode(userHandle) : "";
  return {
    account: StrKey.isValidContract(remembered) ? remembered : accountAddress(credentialId, RELAYER),
    credentialId,
  };
}

async function answer(session: Session, digest: Bytes): Promise<AuthenticatorAssertionResponse> {
  const credential = await assert(digest, credentialIdOf(fromHex(session.keyData)));
  return credential.response as AuthenticatorAssertionResponse;
}

/** Signs a digest and returns the proof in the form our server reads. */
export async function proveToServer(session: Session, digest: Bytes): Promise<PasskeyProof> {
  const response = await answer(session, digest);
  return {
    authenticatorData: toHex(new Uint8Array(response.authenticatorData)),
    clientDataJSON: toHex(new Uint8Array(response.clientDataJSON)),
    signature: toHex(new Uint8Array(response.signature)),
  };
}

/** Signs a digest and returns the proof in the form the on-chain verifier reads. */
export async function signDigest(session: Session, digest: Bytes): Promise<Uint8Array> {
  const response = await answer(session, digest);
  return struct({
    authenticator_data: bytes(new Uint8Array(response.authenticatorData)),
    client_data: bytes(new Uint8Array(response.clientDataJSON)),
    signature: bytes(rawSignature(new Uint8Array(response.signature))),
  }).toXdr();
}

