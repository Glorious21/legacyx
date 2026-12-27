import { route } from "@/lib/server/http";
import { planFrom, reminderState, services } from "@/lib/server/reminders";

export const POST = route("reminders-status", 60, async ({ account, ruleId }, request) => {
  const on = services(request);
  const here = request.headers.get("origin");
  // Passkeys from another address, such as the backup site, can't be checked here.
  if (!on || here !== on.origin) return { state: "unavailable" };
  return { state: await reminderState(on, planFrom(account, ruleId)) };
});
