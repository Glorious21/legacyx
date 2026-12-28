"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { useAction } from "@/components/hooks";
import { Button, ErrorNote, Loading } from "@/components/ui";
import { invites } from "@/lib/api";
import { verificationCode } from "@/lib/encoding";
import { describe } from "@/lib/errors";
import type { InviteView } from "@/lib/invite-types";
import { createPasskey } from "@/lib/passkey";

/** Opened on the owner's second device, to make a passkey for the account named in the link. */
export default function BackupPage() {
  const [token, setToken] = useState("");
  const [account, setAccount] = useState("");
  const [view, setView] = useState<InviteView | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    const [first = "", second = ""] = location.hash.slice(1).split(".");
    setToken(first);
    setAccount(second);
    if (!StrKey.isValidContract(second)) setLoadError("Open the full link from your other device.");
  }, []);

  const valid = StrKey.isValidContract(account);
  const refresh = useCallback(async () => {
    if (!valid) return;
    try {
      const next = await invites.open(token);
      if (next.role !== "backup") throw new Error("This link is for something else. Make a new one on your other device.");
      setView(next);
      setLoadError(null);
    } catch (err) {
      setLoadError(describe(err));
    }
  }, [token, valid]);
  const finished = Boolean(view?.plan);
  useEffect(() => {
    if (finished) return;
    void refresh();
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [refresh, finished]);

  const join = () => run("join", async () => {
    const { keyData } = await createPasskey("LegacyX backup", account);
    const next = await invites.accept(token, keyData);
    setMine(keyData);
    setView(next);
  });

  if (!view) {
    return (
      <div className="page narrow">
        {loadError ? <><h1>This link didn’t open</h1><ErrorNote>{loadError}</ErrorNote></>
          : <Loading label="Opening your link…" />}
      </div>
    );
  }
  if (view.accepted && view.plan) {
    return (
      <div className="page narrow">
        <h1>This device can open your account</h1>
        <p>Try it now, so you know it works. Choose “Use a passkey I already have”.</p>
        <Link className="button primary" href="/plan">Open my account</Link>
      </div>
    );
  }
  if (view.accepted && view.accepted.keyData !== mine) {
    return (
      <div className="page narrow">
        <h1>This link has been used</h1>
        <p>If that wasn’t you, choose “They’re different” on your other device. Then make a new link.</p>
      </div>
    );
  }
  if (view.accepted) {
    return (
      <div className="page narrow">
        <h1>Check this code on your other device</h1>
        <p className="code" data-testid="backup-code">
          {verificationCode(token, view.accepted.account, view.accepted.keyData)}
        </p>
        <p role="status">Keep this page open until you confirm it there…</p>
      </div>
    );
  }
  if (view.expired) {
    return (
      <div className="page narrow">
        <h1>This link has expired</h1>
        <p>Make a new one on your other device. Links last 48 hours.</p>
      </div>
    );
  }
  return (
    <div className="page narrow">
      <h1>Make this your backup device</h1>
      <p>
        It will save a passkey that opens your LegacyX account and can spend from it. Only do this if you made the
        link yourself and this device is yours.
      </p>
      <ErrorNote>{error ?? loadError}</ErrorNote>
      <Button onClick={join} working={busy && "Saving your passkey…"}>Save a passkey here</Button>
    </div>
  );
}
