import { finishTransfer } from "@/lib/server/bring";
import { route } from "@/lib/server/http";

export const maxDuration = 120;

export const POST = route("bring", 20, ({ hash }) => finishTransfer(hash));
