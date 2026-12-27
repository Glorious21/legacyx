"use client";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/hooks";
import { Button, ErrorNote } from "@/components/ui";
import { reminders } from "@/lib/api";

/** Opening the link changes nothing by itself, as some inboxes open links to scan them. */
export default function RemindersPage() {
  const [done, setDone] = useState<"confirm" | "stop" | null>(null);
  const { busy, error, run } = useAction();
  const choose = (action: "confirm" | "stop") => () => run(action, async () => {
    // The token sits after the # so it is never sent in a web address or a log.
    await reminders.manage(location.hash.slice(1), action);
    setDone(action);
  });

  return (
    <div className="page narrow">
      <h1>{done === "confirm" ? "Reminders are on" : done === "stop" ? "Reminders are off" : "Your email reminders"}</h1>
      <p role="status">
        {done === "confirm" ? "We’ll email you before your check-in is due, and if someone starts a claim."
          : done === "stop" ? "We deleted your email address. Your plan hasn’t changed, so keep checking in."
            : "LegacyX can email you before your check-in is due, and if someone starts a claim."}
      </p>
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        {done === null && (
          <Button onClick={choose("confirm")} disabled={busy !== null} working={busy === "confirm" && "Turning on…"}>
            Turn on reminders
          </Button>
        )}
        {done !== "stop" && (
          <Button kind="plain" onClick={choose("stop")} disabled={busy !== null} working={busy === "stop" && "Stopping…"}>
            Stop reminders
          </Button>
        )}
      </div>
      <Link href="/plan">Go to my plan</Link>
    </div>
  );
}
