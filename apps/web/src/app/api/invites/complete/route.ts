import { route } from "@/lib/server/http";
import { completeInvite } from "@/lib/server/invites";

export const POST = route("invites-complete", 20, ({ token, ownerKey, account, ruleId }) =>
  completeInvite(token, ownerKey, account, ruleId));
