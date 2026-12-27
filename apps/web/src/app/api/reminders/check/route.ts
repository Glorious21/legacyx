import { route } from "@/lib/server/http";
import { checkPlan, planFrom, ReminderError, required } from "@/lib/server/reminders";

/** Anyone may ask: a plan gets each reminder once, however often this runs. */
export const POST = route("reminders-check", 6, async ({ account, ruleId }, request) => {
  const on = required(request);
  const row = await on.store.forPlan(planFrom(account, ruleId));
  if (!row?.confirmed) throw new ReminderError("Turn on reminders first.");
  return { sent: (await checkPlan(on, row)) === "sent" };
});
