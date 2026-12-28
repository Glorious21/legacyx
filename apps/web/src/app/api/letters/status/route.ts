import { route } from "@/lib/server/http";
import { letterServices } from "@/lib/server/letters";
import { planFrom } from "@/lib/server/reminders";

/** Says only whether a letter exists. */
export const POST = route("letters-status", 60, async ({ account, ruleId }, request) => {
  const on = letterServices(request);
  // Passkeys from another address, such as the backup site, can't be checked here.
  if (!on || request.headers.get("origin") !== on.origin) return { state: "unavailable" };
  return { state: (await on.store.find(planFrom(account, ruleId))) ? "saved" : "none" };
});
