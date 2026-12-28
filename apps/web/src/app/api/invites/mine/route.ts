import { route } from "@/lib/server/http";
import { plansFor } from "@/lib/server/invites";

export const POST = route("invites-mine", 10, async ({ account }) => ({ plans: await plansFor(account) }));
