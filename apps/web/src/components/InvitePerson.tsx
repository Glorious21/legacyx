"use client";
import { useEffect, useState } from "react";
import { invites } from "@/lib/api";
import { verificationCode } from "@/lib/encoding";
import { describe } from "@/lib/errors";
import type { Accepted, InviteRole } from "@/lib/invite-types";
import type { Invited } from "@/lib/saved";
import { useAction } from "./hooks";
import { Button, ErrorNote, ShareLink } from "./ui";

type Props = {
  role: InviteRole;
  invited: Invited | undefined;
  onChange: (invited: Invited | undefined) => void;
  /** Return a reason to refuse this person, or null. */
  check?: (accepted: Accepted) => string | null;
};

export function InvitePerson({ role, invited, onChange, check }: Props) {
  const [name, setName] = useState("");
  const [accepted, setAccepted] = useState<Accepted | null>(null);
  const [expired, setExpired] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const token = invited?.token;
  const waiting = Boolean(token) && !invited?.confirmed && !accepted && !expired;

  useEffect(() => {
    setAccepted(null);
    setExpired(false);
    setPollError(null);
  }, [token]);

  useEffect(() => {
    if (!token || !waiting) return;
    let stopped = false;
    const look = async () => {
      try {
        const view = await invites.open(token);
        if (stopped) return;
        setAccepted(view.accepted);
        setExpired(view.expired);
        setPollError(null);
      } catch (err) {
        if (!stopped) setPollError(describe(err));
      }
    };
    void look();
    const timer = setInterval(look, 4000);
    return () => { stopped = true; clearInterval(timer); };
  }, [token, waiting]);

  const invite = () => run("invite", async () => {
    const created = await invites.create(role);
    onChange({ name: name.trim(), ...created });
  });
  const startOver = () => onChange(undefined);

  if (!invited) {
    return (
      <div className="stack">
        <label className="field">
          {role === "heir" ? "Your heir’s name" : "Your lawyer’s name"}
          <input value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          <span className="hint">Only saved in this browser, so you know who is who.</span>
        </label>
        <ErrorNote>{error}</ErrorNote>
        <Button onClick={invite} disabled={!name.trim()} working={busy && "Making the link…"}>
          Make an invite link
        </Button>
      </div>
    );
  }

  if (invited.confirmed) {
    return (
      <div className="stack">
        <p className="note good">{invited.name} is confirmed.</p>
        <Button kind="plain" onClick={startOver}>Choose someone else</Button>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="stack">
        <p className="note bad">The link for {invited.name} expired before they used it.</p>
        <Button onClick={startOver}>Make a new link</Button>
      </div>
    );
  }

  if (accepted) {
    const problem = check?.(accepted) ?? null;
    return (
      <div className="stack">
        <p>
          {invited.name} opened the link. Call them, or stand next to them, and ask for the code on
          their screen. It must be the same as this one:
        </p>
        <p className="code" data-testid="code">
          {verificationCode(invited.token, accepted.account, accepted.keyData)}
        </p>
        <ErrorNote>{problem}</ErrorNote>
        <div className="row">
          <Button disabled={problem !== null} onClick={() => onChange({ ...invited, confirmed: accepted })}>
            The codes match
          </Button>
          <Button kind="danger" onClick={startOver}>They’re different</Button>
        </div>
        <p className="hint">Different codes mean someone else used the link. They get nothing unless you confirm.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <ShareLink label={`Send this link to ${invited.name}`} url={`${location.origin}/invite#${invited.token}`} />
      <p className="hint">It works once and expires after 48 hours.</p>
      <p role="status">Waiting for {invited.name} to open it…</p>
      <ErrorNote>{pollError}</ErrorNote>
      <Button kind="plain" onClick={startOver}>Cancel this link</Button>
    </div>
  );
}
