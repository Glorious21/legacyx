import "server-only";
import { ChainError } from "../errors";
import { RelayRefused } from "./relay-guard";
import { InviteError } from "./invites";
import { LetterError } from "./letters";
import { ReminderError } from "./reminders";

const WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

/** Best effort: counts live in memory, so each server instance has its own. */
function overLimit(key: string, limit: number): boolean {
  const now = Date.now();
  if (hits.size > 5_000) for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  const entry = hits.get(key);
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

type Body = Record<string, unknown>;

export function route(name: string, limit: number, handler: (body: Body, request: Request) => Promise<object>) {
  return async (request: Request): Promise<Response> => {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (overLimit(`${name}:${ip}`, limit)) {
      return Response.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    if (typeof body !== "object" || body === null) {
      return Response.json({ error: "This request couldn't be read." }, { status: 400 });
    }
    try {
      return Response.json(await handler(body as Body, request));
    } catch (err) {
      if (err instanceof ChainError) {
        return Response.json({ error: err.message, code: err.code }, { status: 409 });
      }
      if (err instanceof RelayRefused || err instanceof InviteError ||
          err instanceof ReminderError || err instanceof LetterError) {
        return Response.json({ error: err.message }, { status: 400 });
      }
      console.error(`${name} failed`, err);
      return Response.json(
        { error: "The LegacyX server had a problem. Try again in a moment." }, { status: 500 });
    }
  };
}
