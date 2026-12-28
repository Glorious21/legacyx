"use client";
import { useState, type ReactNode } from "react";
import { explorerTx } from "@/lib/config";

type ButtonProps = {
  children: ReactNode;
  onClick: () => void;
  /** Text shown while this button's action is running. */
  working?: string | false | null;
  disabled?: boolean;
  kind?: "primary" | "plain" | "danger";
};

export function Button({ children, onClick, working, disabled, kind = "primary" }: ButtonProps) {
  return (
    <button type="button" className={`button ${kind}`} onClick={onClick}
      disabled={disabled || Boolean(working)} aria-busy={Boolean(working)}>
      {working || children}
    </button>
  );
}

/** A placeholder in the shape of the page, while it loads. The label is read out, not shown. */
export const Loading = ({ label = "Loading…" }: { label?: string }) => (
  <div className="loading" role="status">
    <span className="visually-hidden">{label}</span>
    <div className="skeleton card" aria-hidden="true" />
    <div className="skeleton line" aria-hidden="true" />
    <div className="skeleton line short" aria-hidden="true" />
  </div>
);

export const ErrorNote =({ children }: { children: string | null }) => (
  <div role="alert">{children && <p className="note bad">{children}</p>}</div>
);

export type Outcome = { text: string; hash?: string } | null;

export const OutcomeNote = ({ outcome }: { outcome: Outcome }) => (
  <div role="status">
    {outcome && (
      <p className="note good">
        {outcome.text}{" "}
        {outcome.hash && (
          <a href={explorerTx(outcome.hash)} target="_blank" rel="noreferrer">See it on Stellar</a>
        )}
      </p>
    )}
  </div>
);

export function ShareLink({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="share">
      <label>
        {label}
        <input readOnly value={url} onFocus={(event) => event.target.select()} />
      </label>
      <Button kind="plain" onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
    </div>
  );
}
