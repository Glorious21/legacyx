import { route } from "@/lib/server/http";
import { confirmReminders, ReminderError, required, stopReminders } from "@/lib/server/reminders";

export const POST = route("reminders-manage", 10, async ({ token, action }, request) => {
  const on = required(request);
  if (action === "confirm") await confirmReminders(on, token);
  else if (action === "stop") await stopReminders(on, token);
  else throw new ReminderError("Choose to turn reminders on or stop them.");
  return {};
});
