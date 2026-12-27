import { route } from "@/lib/server/http";
import { acceptInvite } from "@/lib/server/invites";

export const POST = route("invites-accept", 10, ({ token, keyData }) => acceptInvite(token, keyData));
