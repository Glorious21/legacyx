"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { useAction } from "@/components/hooks";
import { Button, ErrorNote, OutcomeNote } from "@/components/ui";
import { post } from "@/lib/api";
import { connect, currentMaxFee, hasBaseWallet, sendToStellar, walletMessage, type BaseWallet } from "@/lib/base-wallet";
import { STELLAR_USDC } from "@/lib/cctp";
import { accountExists } from "@/lib/chain";
import { TOKEN } from "@/lib/config";
import { describe } from "@/lib/errors";
import { amount, parseAmount } from "@/lib/format";
import { loadBring, saveBring } from "@/lib/saved";

type Progress = { state: "waiting" } | { state: "done"; account: string; amount: string; hash: string | null };
const STEPS = {
  allow: "1 of 2: allow this amount in your wallet…",
  send: "2 of 2: approve the transfer in your wallet…",
  confirm: "Waiting for Base to confirm…",
};
/** The page counts in Stellar's 7 decimals. Base uses 6. */
const toBase = (stellar: bigint) => stellar / 10n;
const toStellar = (base: bigint) => base * 10n;

export default function BringPage() {
  const { account } = useParams<{ account: string }>();
  const [ready, setReady] = useState<boolean | null>(null);
  const [wallet, setWallet] = useState<BaseWallet | null>(null);
  const [hasWallet, setHasWallet] = useState(true);
  const [text, setText] = useState("");
  const [step, setStep] = useState<keyof typeof STEPS | null>(null);
  /** The transfer's transaction on Base, from the moment it is sent until it arrives. */
  const [burn, setBurn] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [arrived, setArrived] = useState<Extract<Progress, { state: "done" }> | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    setHasWallet(hasBaseWallet());
    if (!StrKey.isValidContract(account) || TOKEN !== STELLAR_USDC) return setReady(false);
    setBurn(loadBring(account));
    // Money sent to an account that doesn't exist could never be moved again.
    accountExists(account).then(setReady, (err: unknown) => setLoadError(describe(err)));
  }, [account]);

  const check = useCallback(async () => {
    if (!burn) return;
    try {
      const next = await post<Progress>("/api/bring", { hash: burn });
      setCheckError(null);
      if (next.state !== "done") return;
      saveBring(account, null);
      setBurn(null);
      setArrived(next);
    } catch (err) {
      setCheckError(describe(err));
    }
  }, [burn, account]);
  useEffect(() => {
    if (!burn || step) return;
    let stopped = false;
    const loop = async () => {
      while (!stopped) {
        await check();
        await new Promise((resolve) => setTimeout(resolve, 6_000));
      }
    };
    void loop();
    return () => { stopped = true; };
  }, [burn, step, check]);

  const inPlainWords = async (job: () => Promise<void>) => {
    try {
      await job();
    } catch (err) {
      throw new Error(walletMessage(err));
    }
  };
  const link = () => run("connect", () => inPlainWords(async () => setWallet(await connect())));
  const send = () => run("send", async () => {
    const value = parseAmount(text);
    if (!wallet) return;
    if (value === null || value % 10n !== 0n) throw new Error("Enter an amount, like 2.50. Use up to 6 decimal places.");
    if (value < 100_000n) throw new Error("Send at least 0.01 USDC.");
    if (toBase(value) > wallet.usdc) throw new Error(`Your wallet has ${amount(toStellar(wallet.usdc))}. Enter less.`);
    setArrived(null);
    try {
      await inPlainWords(async () => {
        const maxFee = await currentMaxFee(toBase(value));
        await sendToStellar(wallet.address, toBase(value), account, maxFee, setStep, (hash) => {
          saveBring(account, hash);
          setBurn(hash);
        });
      });
      setText("");
    } finally {
      setStep(null);
    }
  });
  const resume = () => run("resume", async () => {
    const hash = typed.trim();
    if (!/^0x[0-9a-f]{64}$/i.test(hash)) throw new Error("That isn’t a transaction ID from Base. It starts with 0x.");
    saveBring(account, hash);
    setBurn(hash);
  });
  const forget = () => {
    saveBring(account, null);
    setBurn(null);
    setCheckError(null);
  };

  if (ready === null) {
    return <div className="page narrow">{loadError ? <ErrorNote>{loadError}</ErrorNote> : <p role="status">Loading…</p>}</div>;
  }
  if (!ready) {
    return (
      <div className="page narrow">
        <h1>You can’t send money here</h1>
        <p>This address isn’t a LegacyX account. Open My plan and use the link there. Don’t send anything to it.</p>
      </div>
    );
  }
  return (
    <div className="page narrow">
      <h1>Bring USDC from Base</h1>
      <p>Move test USDC from a wallet on Base Sepolia into this LegacyX account:</p>
      <p className="address">{account}</p>
      <p className="hint">Only go on if you opened this page from your own plan. Test money only.</p>

      {arrived && (
        <>
          <OutcomeNote outcome={{ text: `${amount(BigInt(arrived.amount))} arrived.`, hash: arrived.hash ?? undefined }} />
          <Link className="button primary" href="/plan">Back to my plan</Link>
        </>
      )}

      {burn && !step ? (
        <section className="block">
          <h2>Your money is on its way</h2>
          <p role="status">This usually takes under two minutes. You can close this page and come back to it in this browser.</p>
          <p className="hint">Your transaction on Base, in case you need it:</p>
          <p className="address" data-testid="burn">{burn}</p>
          <ErrorNote>{checkError ?? error}</ErrorNote>
          {(checkError ?? error) && <Button kind="plain" onClick={forget}>Stop watching this transfer</Button>}
        </section>
      ) : (
        <section className="block">
          {!hasWallet && (
            <p className="note bad">
              No wallet found. Open this page in a browser with a wallet such as MetaMask, or in your wallet app’s own browser.
            </p>
          )}
          {hasWallet && !wallet && (
            <Button onClick={link} working={busy === "connect" && "Waiting for your wallet…"}>Connect my wallet</Button>
          )}
          {wallet && (
            <>
              <p>In your wallet: <strong data-testid="base-balance">{amount(toStellar(wallet.usdc))}</strong></p>
              <label className="field">Amount
                <input value={text} inputMode="decimal" disabled={busy !== null} onChange={(event) => setText(event.target.value)} />
                <span className="hint">Circle takes a small fee from this, about 0.013%.</span>
              </label>
              <p>Your wallet will ask you twice: once to allow the amount, and once to send it.</p>
              <Button onClick={send} disabled={busy !== null} working={busy === "send" && (step ? STEPS[step] : "Checking the fee…")}>
                Send to my LegacyX account
              </Button>
            </>
          )}
          <ErrorNote>{error}</ErrorNote>
          <details>
            <summary>I already sent it, but it hasn’t arrived</summary>
            <div className="stack">
              <label className="field">Transaction ID on Base
                <input value={typed} autoComplete="off" spellCheck={false} onChange={(event) => setTyped(event.target.value)} />
              </label>
              <Button kind="plain" onClick={resume} disabled={busy !== null}>Find it</Button>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
