"use client";
import { useCallback, useEffect, useState } from "react";
import { getBalance } from "@/lib/chain";
import type { Session } from "@/lib/passkey";
import { Money } from "./Money";

/** What the heir has in their own account. Appears once there is something in it. */
export function HeirMoney({ session }: { session: Session }) {
  const { account } = session;
  const [balance, setBalance] = useState<bigint | null>(null);
  const [shown, setShown] = useState(false);
  const refresh = useCallback(async () => {
    const held = await getBalance(account).catch(() => null);
    if (held === null) return;
    setBalance(held);
    if (held > 0n) setShown(true);
  }, [account]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  return shown ? <Money session={session} balance={balance} shortcuts={[]} onChanged={refresh} forHeir /> : null;
}
