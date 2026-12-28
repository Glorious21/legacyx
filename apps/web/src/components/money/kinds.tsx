import type { ReactNode } from "react";

/** Funds most people need, one tap away. Anything else can be typed. */
export const KINDS: { name: string; icon: ReactNode }[] = [
  { name: "Rent", icon: <><path d="M5 15 16 5l11 10" /><path d="M8 13v14h16V13" /><path d="M13.5 27v-7h5v7" /></> },
  { name: "Food", icon: <><path d="M4 14h24l-2.5 13h-19z" /><path d="m10 14 4-9M22 14l-4-9" /><path d="M12 18.5v4M16 18.5v4M20 18.5v4" /></> },
  { name: "Transport", icon: <><rect x="4" y="7" width="24" height="16" rx="3" /><path d="M4 16h24M16 7v9" /><circle cx="10" cy="24" r="2.5" /><circle cx="22" cy="24" r="2.5" /></> },
  { name: "Bills", icon: <path d="M18 4 7 18h8l-1 10 11-14h-8z" /> },
  { name: "Savings", icon: <><circle cx="16" cy="16" r="11.5" /><circle cx="16" cy="16" r="6.5" /><circle cx="16" cy="16" r="1.5" /></> },
  { name: "School fees", icon: <><path d="m3 12 13-6 13 6-13 6z" /><path d="M9 15v7c4 3.5 10 3.5 14 0v-7M29 12v8" /></> },
  { name: "Health", icon: <><path d="M16 27C8 21 4 17 4 11.5a6 6 0 0 1 12-2 6 6 0 0 1 12 2C28 17 24 21 16 27z" /><path d="M9 15.5h4l2-4 2.5 7 1.5-3h4" /></> },
  { name: "Family", icon: <><circle cx="11" cy="10" r="4.5" /><circle cx="22" cy="12" r="3.5" /><path d="M3 26c0-10 16-10 16 0M20 19c5-1.5 9 1.5 9 7" /></> },
];
