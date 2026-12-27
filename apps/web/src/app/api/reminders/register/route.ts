import { route } from "@/lib/server/http";
import { planFrom, register, required } from "@/lib/server/reminders";

export const POST = route("reminders-register", 3, async ({ account, ruleId, email, at, proof }, request) => {
  await register(required(request), { plan: planFrom(account, ruleId), email, at, proof });
  return {};
});
