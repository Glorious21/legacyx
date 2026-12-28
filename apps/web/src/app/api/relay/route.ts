import { after } from "next/server";
import { route } from "@/lib/server/http";
import { relayCall } from "@/lib/server/relay";
import { RelayRefused } from "@/lib/server/relay-guard";
import { alertClaim, claimStartedBy, services } from "@/lib/server/reminders";

export const maxDuration = 120;

export const POST = route("relay", 30, async ({ func, auth }, request) => {
  if (typeof func !== "string" || !Array.isArray(auth) || auth.length > 4 ||
      !auth.every((entry): entry is string => typeof entry === "string")) {
    throw new RelayRefused("This request couldn't be read.");
  }
  const sent = await relayCall(func, auth);
  // Runs once the answer is on its way, so email trouble can never hold up or fail a claim.
  after(async () => {
    try {
      const plan = claimStartedBy(func);
      const on = plan && services(request);
      if (on) await alertClaim(on, plan);
    } catch (err) {
      console.error("claim alert failed", err);
    }
  });
  return sent;
});
