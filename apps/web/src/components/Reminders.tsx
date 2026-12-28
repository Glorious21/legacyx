"use client";
import { useCallback, useEffect, useState } from "react";
import { reminders } from "@/lib/api";
import type { PlanRef } from "@/lib/invite-types";
import { proveToServer, type Session } from "@/lib/passkey";
import { reminderChallenge, type ReminderState } from "@/lib/reminder-types";
import { useAction } from "./hooks";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "./ui";

type Props = { session: Session; plan: PlanRef };

export function Reminders({ session, plan }: Props) {
  const { account, ruleId } = plan;
  const [state, setState] = useState<ReminderState>("unavailable");
  const [email, setEmail] = useState("");
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const { busy, error, run } = useAction();

  const refresh = useCallback(async () => {
    // Reminders are an extra: if this fails, the rest of the plan still works.
    const next = await reminders.state({ account, ruleId }).catch(() => null);
    if (next) setState(next.state);
  }, [account, ruleId]);
  useEffect(() => {
    void refresh();
    // The owner confirms from their inbox, usually in another tab.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  if (state === "unavailable") return null;

  const register = () => run("register", async () => {
    const to = email.trim();
    const at = Date.now();
    const proof = await proveToServer(session, reminderChallenge(plan, to, at));
    await reminders.register(plan, to, at, proof);
    setOutcome({ text: `We sent a link to ${to}. Open it to turn on reminders.` });
    setEditing(false);
    await refresh();
  });
  const check = () => run("check", async () => {
    const { sent } = await reminders.check(plan);
    setOutcome({ text: sent ? "We sent you a reminder." : "Nothing new to remind you about yet." });
  });

  const form = editing || state === "off";
  return (
    <section className="block">
      <h2>Email reminders</h2>
      {state !== "on" && <p className="note bad">Right now, nobody will warn you if someone starts a claim.</p>}
      {state === "on" && <p>Reminders are on. We’ll email you before your check-in is due, and if someone starts a claim.</p>}
      {state === "unconfirmed" && <p>Reminders are off until you open the link we emailed you.</p>}
      {form && (
        <>
          <p>We’ll email you before your check-in is due, and if someone starts a claim. We store your address only for this, and delete it when you stop.</p>
          <label className="field">
            Your email
            <input type="email" autoComplete="email" maxLength={254} value={email}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      <div className="row">
        {form ? (
          <Button onClick={register} disabled={busy !== null || !email.trim()} working={busy === "register" && "Setting up…"}>
            Email me reminders
          </Button>
        ) : (
          <Button kind="plain" onClick={() => setEditing(true)} disabled={busy !== null}>Use a different email</Button>
        )}
        {state === "on" && (
          <Button kind="plain" onClick={check} disabled={busy !== null} working={busy === "check" && "Checking…"}>
            Run check now
          </Button>
        )}
      </div>
      {state === "on" && <p className="hint">We check once a day, and email you straight away if a claim starts in LegacyX. Every email has a link to stop them.</p>}
    </section>
  );
}
