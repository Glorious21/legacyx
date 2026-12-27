import "server-only";
import { createHmac } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";

const COUNT = 8;

/**
 * Stellar takes one waiting transaction per sending account, so the relayer sends from several.
 * They come from its own secret: nothing extra to configure, and every server finds the same ones.
 */
export function channelKeys(relayer: Keypair): Keypair[] {
  return Array.from({ length: COUNT }, (_, index) =>
    Keypair.fromRawEd25519Seed(
      createHmac("sha256", relayer.rawSecretKey()).update(`legacyx-channel-${index}`).digest()));
}

const inUse = new Set<string>();

/** Runs `job` with a channel this server isn't using, or answers null if all are taken. */
export async function withChannel<T>(
  keys: Keypair[], job: (key: Keypair) => Promise<T>,
): Promise<T | null> {
  const free = keys.filter((key) => !inUse.has(key.publicKey()));
  const key = free[Math.floor(Math.random() * free.length)];
  if (!key) return null;
  inUse.add(key.publicKey());
  try {
    return await job(key);
  } finally {
    inUse.delete(key.publicKey());
  }
}
