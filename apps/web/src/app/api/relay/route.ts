import { after } from "next/server";
import { afterCall } from "@/lib/server/after-call";
import { route } from "@/lib/server/http";
import { relayCall } from "@/lib/server/relay";
import { RelayRefused } from "@/lib/server/relay-guard";

export const maxDuration = 120;

export const POST = route("relay", 30, async ({ func, auth }, request) => {
  if (typeof func !== "string" || !Array.isArray(auth) || auth.length > 4 ||
      !auth.every((entry): entry is string => typeof entry === "string")) {
    throw new RelayRefused("This request couldn't be read.");
  }
  const sent = await relayCall(func, auth);
  after(() => afterCall(func, sent.hash, request));
  return sent;
});
