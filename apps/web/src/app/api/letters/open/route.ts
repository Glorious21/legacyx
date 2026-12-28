import { route } from "@/lib/server/http";
import { requiredLetters, openLetter } from "@/lib/server/letters";
import { planFrom } from "@/lib/server/reminders";

export const POST = route("letters-open", 10, async ({ account, ruleId, at, proof, hash }, request) => {
  return { text: await openLetter(requiredLetters(request), planFrom(account, ruleId), { at, proof }, hash) };
});
