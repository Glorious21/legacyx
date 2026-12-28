"use client";
import { useEffect, useState } from "react";
import { letters, type LetterState } from "@/lib/api";
import type { PlanRef } from "@/lib/invite-types";
import { letterChallenge, MAX_LETTER } from "@/lib/letter-types";
import { proveToServer, type Session } from "@/lib/passkey";
import { useAction } from "./hooks";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "./ui";

/** Where the owner writes the letter their heir reads after a claim. */
export function LetterEditor({ session, plan }: { session: Session; plan: PlanRef }) {
  const { account, ruleId } = plan;
  const [state, setState] = useState<LetterState>("unavailable");
  /** null while a saved letter is still closed */
  const [text, setText] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    // A letter is an extra: if this fails, the rest of the plan still works.
    letters.state({ account, ruleId }).then((next) => {
      setState(next.state);
      if (next.state === "none") setText("");
    }, () => undefined);
  }, [account, ruleId]);

  if (state === "unavailable") return null;

  const open = () => run("open", async () => {
    const at = Date.now();
    const proof = await proveToServer(session, letterChallenge("read", plan, at));
    setText((await letters.read(plan, at, proof)).text);
    setOutcome(null);
  });
  const save = (next: string) => run("save", async () => {
    const at = Date.now();
    const proof = await proveToServer(session, letterChallenge("save", plan, at, next));
    await letters.save(plan, next, at, proof);
    setState(next.trim() ? "saved" : "none");
    setText(next.trim() ? null : "");
    setOutcome({ text: next.trim() ? "Your letter is saved." : "Your letter was deleted." });
  });

  return (
    <section className="block">
      <h2>A letter for your beneficiary</h2>
      <p>Your beneficiary can open it only after they receive this fund’s money. If the fund is empty, there’s nothing to receive, so the letter stays closed.</p>
      <p>We encrypt it before storing it, but the people who run LegacyX could still read it. <strong>Don’t put passwords or secret words in it.</strong></p>
      {text !== null && (
        <label className="field">
          Your letter
          <textarea rows={8} maxLength={MAX_LETTER} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      <div className="row">
        {text === null
          ? <Button kind="plain" onClick={open} working={busy && "Opening…"}>Read or change my letter</Button>
          : <Button onClick={() => save(text)} disabled={busy !== null || !text.trim()} working={busy && "Saving…"}>Save my letter</Button>}
        {text !== null && state === "saved" && (
          <Button kind="danger" onClick={() => save("")} disabled={busy !== null}>Delete it</Button>
        )}
      </div>
    </section>
  );
}
