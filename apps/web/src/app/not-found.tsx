import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | LegacyX" };

export default function NotFound() {
  return (
    <div className="page narrow">
      <h1>We can’t find that page</h1>
      <p>The address may have a typo or an extra character at the end. Your plan and your money aren’t affected.</p>
      <Link className="button primary" href="/plan">Go to my plan</Link>
      <p className="hint">If someone sent you a link, ask them to send it again, and open it without changing it.</p>
    </div>
  );
}
