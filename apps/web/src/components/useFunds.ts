"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { describe } from "@/lib/errors";
import type { Session } from "@/lib/passkey";
import { loadPots, type Pot } from "@/lib/pots";
import { loadPotNames, savePotNames } from "@/lib/saved";
import type { PotNames } from "./Pots";

/** Every fund this passkey opens, kept up to date, and the names saved for them in this browser. */
export function useFunds(session: Session | null | undefined) {
  const [pots, setPots] = useState<Pot[]>([]);
  const [names, setNames] = useState<PotNames>({});
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  useEffect(() => setNames(loadPotNames()), []);

  /** Rejects if Stellar can't be reached, and keeps the last list. */
  const load = useCallback(async () => {
    if (!session) return [];
    const request = ++latest.current;
    const found = await loadPots(session);
    if (request === latest.current) {
      setPots(found);
      setError(null);
    }
    return found;
  }, [session]);
  const refresh = useCallback(async () => {
    await load().catch((err: unknown) => setError(describe(err)));
  }, [load]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    return () => {
      clearInterval(timer);
      // An answer for the last session must not land in this one.
      latest.current++;
      setPots([]);
    };
  }, [refresh]);

  /** Stellar can answer with the old balance for a few seconds after money moves, so look again. */
  const changed = useCallback(async () => {
    for (const wait of [2_500, 6_000]) setTimeout(() => void refresh(), wait);
    await refresh();
  }, [refresh]);

  const rename = useCallback((account: string, name: string) => {
    const next = { ...loadPotNames(), [account]: name };
    savePotNames(next);
    setNames(next);
  }, []);

  return { pots, names, error, load, refresh, changed, rename };
}
