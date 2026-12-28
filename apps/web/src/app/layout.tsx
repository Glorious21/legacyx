import type { Metadata, Viewport } from "next";
import { Manrope, Marcellus } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { APP_URL } from "@/lib/config";
import "../styles/tokens.css";
import "./globals.css";

const font = Manrope({ subsets: ["latin"], variable: "--font" });
const display = Marcellus({ subsets: ["latin"], weight: "400", variable: "--font-display" });

export const metadata: Metadata = {
  ...(APP_URL && { metadataBase: new URL(APP_URL), alternates: { canonical: "./" } }),
  title: "LegacyX: build it, own it, pass it on",
  description:
    "LegacyX splits your money into funds only you can open. Put a name on one, and someday it can be theirs. On Stellar’s test network.",
};
export const viewport: Viewport = { themeColor: "#08090a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${font.variable} ${display.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top">
          <Link href="/" className="brand" aria-label="LegacyX home"><Logo /></Link>
          <nav aria-label="Main">
            <Link href="/#how" className="nav-extra">How it works</Link>
            <Link href="/plan" className="button primary">Open my plan</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <p>© 2026 LegacyX</p>
          <nav aria-label="Footer">
            <Link href="/#how">How it works</Link>
            <Link href="/money">Plan my money</Link>
            <Link href="/plan">My plan</Link>
            <Link href="/find">For beneficiaries and lawyers</Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
