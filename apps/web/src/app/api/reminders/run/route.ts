import { checkEveryPlan, services } from "@/lib/server/reminders";

export const maxDuration = 300;

/** Called once a day by Vercel. See vercel.json. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }
  const on = services(request);
  if (!on) return Response.json({ error: "Email isn't set up." }, { status: 503 });
  const total = await checkEveryPlan(on);
  return Response.json(total, { status: total.failed > 0 ? 500 : 200 });
}
