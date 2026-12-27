import { route } from "@/lib/server/http";
import { openInvite } from "@/lib/server/invites";

export const POST = route("invites-open", 120, ({ token }) => openInvite(token));
