"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAction } from "@/components/hooks";
import { openAccount } from "@/components/SignIn";
import { Button, ErrorNote, Loading } from "@/components/ui";
import { invites } from "@/lib/api";
import { verificationCode } from "@/lib/encoding";
import { describe } from "@/lib/errors";
import type { InviteView } from "@/lib/invite-types";
import type { Session } from "@/lib/passkey";
import { loadSaved, saveSession } from "@/lib/saved";

export default function InvitePage() {
  // The token sits after the # so it is never sent in a web address or a log.
  const [token, setToken] = useState("");
  const [view, setView] = useState<InviteView | null>(null);
  const [mine, setMine] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => setToken(location.hash.slice(1)), []);

  const refresh = useCallback(async () => {
    try {
      const next = await invites.open(location.hash.slice(1));
      setView(next);
      setMine(loadSaved(next.role));
      setLoadError(null);
    } catch (err) {
      setLoadError(describe(err));
    }
  }, []);
  const finished = Boolean(view?.plan);
  useEffect(() => {
    if (finished) return;
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [refresh, finished]);

  const join = (saved: Session | null) => run("join", async () => {
    if (!view) return;
    const session = saved ?? await openAccount(view.role === "heir" ? "LegacyX beneficiary" : "LegacyX lawyer");
    const next = await invites.accept(token, session.keyData);
    saveSession(view.role, session);
    setMine(session);
    setView(next);
  });

  if (!view) {
    return (
      <div className="page narrow">
        {loadError ? <><h1>This link didn’t open</h1><ErrorNote>{loadError}</ErrorNote></>
          : <Loading label="Opening your invite…" />}
      </div>
    );
  }

  const heir = view.role === "heir";
  const isMine = view.accepted !== null && mine?.keyData === view.accepted.keyData;

  if (view.accepted && !isMine) {
    return (
      <div className="page narrow">
        <h1>This invite has been used</h1>
        <p>If you used it, open it again in the same browser. If you didn’t, tell the person who sent it straight away and ask for a new link.</p>
      </div>
    );
  }
  if (view.expired) {
    return (
      <div className="page narrow">
        <h1>This invite has expired</h1>
        <p>Ask the person who sent it for a new link. Links last 48 hours.</p>
      </div>
    );
  }
  if (view.accepted && view.plan) {
    return (
      <div className="page narrow">
        <h1>You’re set up</h1>
        <p>
          {heir ? "There is nothing to do now. When it’s time, you’ll receive the money from the page below."
            : "There is nothing to do now. If you’re ever asked to confirm, you’ll do it on the page below."}
        </p>
        <Link className="button primary" href={`/${view.role}/${view.plan.account}/${view.plan.ruleId}`}>Open my page</Link>
        <p className="hint">Save that page somewhere you’ll find it in a few years. If you lose it, your passkey can find it again at {location.host}/find.</p>
      </div>
    );
  }
  if (view.accepted) {
    return (
      <div className="page narrow">
        <h1>Read this code to the person who invited you</h1>
        <p className="code" data-testid="code">
          {verificationCode(token, view.accepted.account, view.accepted.keyData)}
        </p>
        <p>Do it on a call or in person. They’ll check that their screen shows the same code.</p>
        <p role="status">Keep this page open until they finish the plan…</p>
      </div>
    );
  }
  return (
    <div className="page narrow">
      <h1>{heir ? "Someone chose you to look after their money" : "Someone asked you to be their lawyer here"}</h1>
      <p>
        {heir
          ? "If one day they stop checking in, you’ll be able to receive what they saved. You don’t need to own crypto or pay anything."
          : "If they stop checking in, you may be asked to confirm that they can no longer act for themselves. You can’t move their money, and nobody will ask you to."}
      </p>
      <p>Your phone will save a passkey for this, unlocked with your fingerprint, face or screen lock.</p>
      <ErrorNote>{error ?? loadError}</ErrorNote>
      <Button onClick={() => join(null)} working={busy && "Setting you up…"}>Accept with a passkey</Button>
      {mine && (
        <>
          <p>Someone already accepted an invite in this browser. If that was you, you can use the same passkey for both.</p>
          <Button kind="plain" onClick={() => join(mine)} disabled={busy !== null}>Use the one I already have</Button>
        </>
      )}
    </div>
  );
}
