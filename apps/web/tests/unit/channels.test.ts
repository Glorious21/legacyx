import { Keypair } from "@stellar/stellar-sdk";
import { expect, test } from "vitest";
import { channelKeys, withChannel } from "@/lib/server/channels";

const names = (keys: Keypair[]) => keys.map((key) => key.publicKey());

test("every server derives the same separate channels, none of them the relayer", () => {
  const relayer = Keypair.random();
  const channels = names(channelKeys(relayer));
  expect(names(channelKeys(relayer))).toEqual(channels);
  expect(new Set([...channels, relayer.publicKey()]).size).toBe(channels.length + 1);
  expect(names(channelKeys(Keypair.random()))).not.toEqual(channels);
});

test("never shares a channel, and frees it even after a failure", async () => {
  const keys = channelKeys(Keypair.random()).slice(0, 2);
  const seen: string[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const jobs = keys.map(() => withChannel(keys, async (key) => { seen.push(key.publicKey()); await held; }));
  expect(new Set(seen).size).toBe(2);
  expect(await withChannel(keys, async () => "sent")).toBeNull();
  release();
  await Promise.all(jobs);
  for (let i = 0; i < 3; i++) {
    await expect(withChannel(keys, async () => { throw new Error("refused"); })).rejects.toThrow("refused");
  }
  expect(await withChannel(keys, async () => "sent")).toBe("sent");
});
