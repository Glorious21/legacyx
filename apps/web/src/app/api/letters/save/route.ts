import { route } from "@/lib/server/http";
import { requiredLetters, saveLetter } from "@/lib/server/letters";
import { planFrom } from "@/lib/server/reminders";

export const POST = route("letters-save", 10, async ({ account, ruleId, at, proof, text }, request) => {
  await saveLetter(requiredLetters(request), planFrom(account, ruleId), text, { at, proof });
  return {};
});
