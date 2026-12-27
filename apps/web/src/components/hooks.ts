"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBalance, getStatus, type Status } from "@/lib/chain";
import { describe } from "@/lib/errors";
import type { PlanRef } from "@/lib/invite-types";

/** The ledger closes a few seconds behind the clock, so stay just behind it. */
const LEDGER_LAG = 6;
const chainNow = () => Math.floor(Date.now() / 1000) - LEDGER_LAG;

export function useNow(): number {
  const [now, setNow] = useState(chainNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(chainNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Runs one action at a time and keeps its outcome for the page to show. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (name: string, job: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(name);
    setError(null);
    try {
      await job();
    } catch (err) {
      setError(describe(err));
    } finally {
      running.current = false;
      setBusy(null);
    }
  }, []);
  return { busy, error, run };
}

type PlanData = { status: Status; balance: bigint };

export function usePlan(plan: PlanRef | null) {
  const [data, setData] = useState<PlanData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const account = plan?.account;
  const ruleId = plan?.ruleId;
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (account === undefined || ruleId === undefined) return;
    const request = ++latest.current;
    try {
      const [status, balance] = await Promise.all([getStatus({ account, ruleId }), getBalance(account)]);
      if (request !== latest.current) return;
      setData({ status, balance });
      setError(null);
    } catch (err) {
      if (request === latest.current) setError(describe(err));
    }
  }, [account, ruleId]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);

  return { data, error, refresh };
}
