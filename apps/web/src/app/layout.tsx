import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Instrument_Serif } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { APP_URL } from "@/lib/config";
import "../styles/tokens.css";
import "./globals.css";

const font = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font" });
const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-display" });

export const metadata: Metadata = {
  ...(APP_URL && { metadataBase: new URL(APP_URL), alternates: { canonical: "./" } }),
  title: "LegacyX: leave your crypto to someone you trust",
  description:
    "If you go silent, the person you chose can claim your money with a fingerprint. Until then only you can move it. Testnet only.",
};
export const viewport: Viewport = { themeColor: "#07070b" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${font.variable} ${display.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top">
          <Link href="/" className="brand">LegacyX</Link>
          <nav aria-label="Main">
            <Link href="/#how" className="nav-extra">How it works</Link>
            <Link href="/plan" className="nav-cta">My plan</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <div className="foot-about">
            <Link href="/" className="brand">LegacyX</Link>
            <p>
              LegacyX runs on Stellar’s test network with test money. It has not been audited. It is
              not a will, and a lawyer’s confirmation here is not legal proof of death.
            </p>
          </div>
          <nav aria-label="More" className="foot-links">
            <Link href="/plan">My plan</Link>
            <Link href="/find">Chosen as an heir or lawyer? Find your plan</Link>
            <a href="https://github.com/Glorious21/legacyx">Read the code</a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
