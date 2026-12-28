"use client";
import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { post } from "@/lib/api";
import { sendFunds } from "@/lib/chain";
import { TOKEN_LABEL } from "@/lib/config";
import { amount, parseAmount } from "@/lib/format";
import type { Session } from "@/lib/passkey";
import { useAction } from "./hooks";
import { Button, ErrorNote, OutcomeNote, type Outcome } from "./ui";

/** Another pot of the owner's, to move money to. */
export type Shortcut = { name: string; account: string };
type Props = { session: Session; balance: bigint | null; shortcuts: Shortcut[]; onChanged: () => void; /** An heir has no check-in, and nothing to try out. */ forHeir?: boolean };

export function Money({ session, balance, shortcuts, onChanged, forHeir = false }: Props) {
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const { busy, error, run } = useAction();

  const getFunds = () => run("funds", async () => {
    const { hash } = await post<{ hash: string }>("/api/test-funds", { account: session.account });
    setOutcome({ text: "Test money added.", hash });
    onChanged();
  });
  const send = () => run("send", async () => {
    const address = to.trim();
    const value = parseAmount(text);
    if (!StrKey.isValidContract(address) && !StrKey.isValidEd25519PublicKey(address)) {
      throw new Error("That isn’t a Stellar address. It should start with G or C.");
    }
    if (value === null) throw new Error("Enter an amount, like 2.50.");
    if (balance !== null && value > balance) throw new Error(`You have ${amount(balance)}. Enter less.`);
    const { hash } = await sendFunds(session, address, value);
    setOutcome({ text: `Sent ${amount(value)}.`, hash });
    setText("");
    onChanged();
  });

  return (
    <section className="block">
      <h2>Your money</h2>
      <p className="balance" data-testid="balance">{balance === null ? "Checking…" : <Amount text={amount(balance)} />}</p>
      <ErrorNote>{error}</ErrorNote>
      <OutcomeNote outcome={outcome} />
      {!forHeir && (
        <Button kind="plain" onClick={getFunds} disabled={busy !== null} working={busy === "funds" && "Adding…"}>
          Add {TOKEN_LABEL} to try this out
        </Button>
      )}
      <details>
        <summary>Send money</summary>
        <div className="stack">
          {!forHeir && <p className="hint">Sending money does not count as a check-in.</p>}
          <label className="field">Send to
            <input value={to} autoComplete="off" spellCheck={false} onChange={(e) => setTo(e.target.value)} />
          </label>
          {shortcuts.length > 0 && (
            <div className="row">
              {shortcuts.map(({ name, account }) => (
                <Button key={account} kind="plain" onClick={() => setTo(account)}>To {name}</Button>
              ))}
            </div>
          )}
          <label className="field">Amount
            <input value={text} inputMode="decimal" onChange={(e) => setText(e.target.value)} />
          </label>
          <Button onClick={send} disabled={busy !== null} working={busy === "send" && "Sending…"}>Send</Button>
        </div>
      </details>
      <details>
        <summary>Your account address</summary>
        <p className="address">{session.account}</p>
      </details>
    </section>
  );
}

/** "1.00 test XLM": the number large, the unit quieter. */
function Amount({ text }: { text: string }) {
  const [number, ...unit] = text.split(" ");
  return <>{number} <span className="balance-unit">{unit.join(" ")}</span></>;
}
