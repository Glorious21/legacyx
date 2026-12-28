import { route } from "@/lib/server/http";
import { requiredLetters, readOwnLetter } from "@/lib/server/letters";
import { planFrom } from "@/lib/server/reminders";

export const POST = route("letters-read", 10, async ({ account, ruleId, at, proof }, request) => {
  return { text: await readOwnLetter(requiredLetters(request), planFrom(account, ruleId), { at, proof }) };
});
