import { route } from "@/lib/server/http";
import { createInvite } from "@/lib/server/invites";

export const POST = route("invites", 10, ({ role }) => createInvite(role));
