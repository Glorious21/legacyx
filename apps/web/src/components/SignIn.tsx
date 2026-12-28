"use client";
import { post } from "@/lib/api";
import { loadSession } from "@/lib/chain";
import { createPasskey, findAccount, type Session } from "@/lib/passkey";
import { useAction } from "./hooks";
import { Button, ErrorNote } from "./ui";

export async function openAccount(name: string): Promise<Session> {
  const { keyData } = await createPasskey(name);
  const { account } = await post<{ account: string }>("/api/accounts", { keyData });
  return { account, keyData };
}

type Props = { onSession: (session: Session) => void; allowCreate?: boolean };

export function SignIn({ onSession, allowCreate = false }: Props) {
  const { busy, error, run } = useAction();
  const create = () => run("create", async () => onSession(await openAccount("LegacyX owner")));
  const existing = () => run("find", async () => {
    const { account, credentialId } = await findAccount();
    onSession(await loadSession(account, credentialId));
  });
  return (
    <div className="stack">
      <ErrorNote>{error}</ErrorNote>
      <div className="row">
        {allowCreate && (
          <Button onClick={create} disabled={busy !== null} working={busy === "create" && "Opening your account…"}>
            Create my account
          </Button>
        )}
        <Button kind={allowCreate ? "plain" : "primary"} onClick={existing} disabled={busy !== null}
          working={busy === "find" && "Looking for your account…"}>
          Use a passkey I already have
        </Button>
      </div>
    </div>
  );
}
