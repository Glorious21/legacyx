"use client";
import { useEffect, useState } from "react";
import { invites } from "@/lib/api";
import { addBackup, removeBackup } from "@/lib/chain";
import { verificationCode } from "@/lib/encoding";
import type { Session } from "@/lib/passkey";
import type { Pot } from "@/lib/pots";
import { loadPendingBackup, savePendingBackup, type PendingBackup } from "@/lib/saved";
import { useAccepted, useAction } from "./hooks";
import { Button, ErrorNote, OutcomeNote, ShareLink, type Outcome } from "./ui";

type Props = { session: Session; pots: Pot[]; onChanged: () => Promise<void> };

/** Other passkeys that open every pot, so losing one device doesn't lock the owner out. */
export function BackupPasskeys({ session, pots, onChanged }: Props) {
  const [pending, setPending] = useState<PendingBackup | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const { accepted, expired, pollError } = useAccepted(pending?.token);
  useEffect(() => setPending(loadPendingBackup()), []);

  const change = (next: PendingBackup | null) => {
    savePendingBackup(next);
    setPending(next);
  };
  const invite = () => run("invite", async () => {
    setOutcome(null);
    change(await invites.create("backup"));
  });

  /** Each pot is its own account, so each one has to agree. Pots already covered are skipped. */
  const cover = async (keyData: string) => {
    let last = { ruleId: 0, hash: "" };
    for (const pot of pots) {
      if (pot.backups.some((backup) => backup.keyData === keyData)) continue;
      last = await addBackup({ ...session, account: pot.account }, keyData);
    }
    return last;
  };
  const confirm = () => run("confirm", async () => {
    if (!pending || !accepted) return;
    try {
      const { ruleId, hash } = await cover(accepted.keyData);
      await invites.complete(pending.token, pending.ownerKey, session.account, ruleId).catch(() => undefined);
      change(null);
      setOutcome({ text: "Your backup passkey is ready.", hash });
    } finally {
      // If one pot failed, the others are already covered and won't be asked again.
      await onChanged();
    }
  });
  const finish = (keyData: string) => run("finish", async () => {
    try {
      const { hash } = await cover(keyData);
      setOutcome({ text: "Your backup now opens every fund.", hash });
    } finally {
      await onChanged();
    }
  });
  const remove = (keyData: string) => run("remove", async () => {
    try {
      for (const pot of pots) {
        const backup = pot.backups.find((entry) => entry.keyData === keyData);
        if (backup) await removeBackup({ ...session, account: pot.account }, backup.ruleId);
      }
      setRemoving(null);
      setOutcome({ text: "That backup passkey no longer works." });
    } finally {
      await onChanged();
    }
  });

  const keys = [...new Set(pots.flatMap((pot) => pot.backups.map((backup) => backup.keyData)))];
  const prompts = pots.length > 1 ? ` Your passkey will be asked for ${pots.length} times, once for each fund.` : "";

  return (
    <section className="block">
      <h2>If you lose your phone</h2>
      <p>
        {keys.length === 0
          ? "Add a passkey on a second device you own, such as a tablet or computer. If you lose this one, the other still opens your account."
          : "You have a backup, so losing one device won’t lock you out."}
      </p>
      <OutcomeNote outcome={outcome} />
      <ErrorNote>{error}</ErrorNote>

      {keys.length > 0 && (
        <ul className="stack">
          {keys.map((keyData, index) => {
            const covered = pots.filter((pot) => pot.backups.some((backup) => backup.keyData === keyData)).length;
            return (
              <li key={keyData} className="stack">
                <p>
                  <strong>Backup {index + 1}</strong>{keyData === session.keyData && ", used on this device"}
                  {covered < pots.length && `. It opens ${covered} of your ${pots.length} funds.`}
                </p>
                <div className="row">
                  {covered < pots.length && keyData !== session.keyData && (
                    <Button onClick={() => finish(keyData)} disabled={busy !== null} working={busy === "finish" && "Adding…"}>
                      Add it to every fund
                    </Button>
                  )}
                  {keyData !== session.keyData && (removing === keyData
                    ? <>
                        <Button kind="danger" onClick={() => remove(keyData)} disabled={busy !== null}
                          working={busy === "remove" && "Removing…"}>Yes, remove this backup</Button>
                        <Button kind="plain" onClick={() => setRemoving(null)} disabled={busy !== null}>Keep it</Button>
                      </>
                    : <Button kind="plain" onClick={() => setRemoving(keyData)} disabled={busy !== null}>Remove this backup</Button>)}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!pending && (
        <Button kind="plain" onClick={invite} disabled={busy !== null || pots.length === 0}
          working={busy === "invite" && "Making the link…"}>
          {keys.length === 0 ? "Add a backup passkey" : "Add another backup passkey"}
        </Button>
      )}
      {pending && !accepted && !expired && (
        <div className="stack">
          <ShareLink label="Open this link on your other device"
            url={`${location.origin}/backup#${pending.token}.${session.account}`} />
          <p className="hint">Only for a device you own. Whoever has this passkey can spend your money.</p>
          <p role="status">Waiting for your other device…</p>
          <ErrorNote>{pollError}</ErrorNote>
          <Button kind="plain" onClick={() => change(null)}>Cancel this link</Button>
        </div>
      )}
      {pending && expired && (
        <div className="stack">
          <p className="note bad">The link expired before it was used.</p>
          <Button kind="plain" onClick={() => change(null)}>Start again</Button>
        </div>
      )}
      {pending && accepted && (
        <div className="stack">
          <p>Your other device should show this same code:</p>
          <p className="code" data-testid="backup-code">
            {verificationCode(pending.token, accepted.account, accepted.keyData)}
          </p>
          <p><strong>Only continue if you can see it on your own device.</strong> This passkey will be able to spend your money.{prompts}</p>
          <div className="row">
            <Button onClick={confirm} disabled={busy !== null || pots.length === 0} working={busy === "confirm" && "Adding your backup…"}>
              It’s my device and the codes match
            </Button>
            <Button kind="danger" onClick={() => change(null)} disabled={busy !== null}>They’re different</Button>
          </div>
        </div>
      )}
    </section>
  );
}
