"use client";
import { useEffect, useState } from "react";
import { letters } from "@/lib/api";
import type { PlanRef } from "@/lib/invite-types";
import { letterChallenge } from "@/lib/letter-types";
import { proveToServer, type Session } from "@/lib/passkey";
import { loadClaim } from "@/lib/saved";
import { useAction } from "./hooks";
import { Button, ErrorNote } from "./ui";

/** Shown to the heir once the money has moved. The server decides whether it really has. */
export function LetterReader({ session, plan }: { session: Session; plan: PlanRef }) {
  const { account, ruleId } = plan;
  const [exists, setExists] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    letters.state({ account, ruleId }).then(({ state }) => setExists(state === "saved"), () => undefined);
  }, [account, ruleId]);

  if (!exists) return null;
  const open = () => run("open", async () => {
    const at = Date.now();
    const proof = await proveToServer(session, letterChallenge("open", plan, at));
    setText((await letters.open(plan, at, proof, loadClaim(plan))).text);
  });
  return (
    <section className="block">
      <h2>There’s a letter for you</h2>
      {text === null ? (
        <>
          <p>The owner left it for you to read when you’re ready. It will still be here if you come back later.</p>
          <ErrorNote>{error}</ErrorNote>
          <Button onClick={open} working={busy && "Opening…"}>Open the letter</Button>
        </>
      ) : <p className="letter" data-testid="letter">{text}</p>}
    </section>
  );
}
