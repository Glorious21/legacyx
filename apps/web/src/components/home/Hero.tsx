import Link from "next/link";
import { HeroDemo } from "./HeroDemo";

export function Hero() {
  return (
    <section className="hero">
      <div className="hero-text">
        <p className="badge">On Stellar’s test network · no real money</p>
        <h1>If you stop being here, can your family <em>open your wallet?</em></h1>
        <p>
          While you’re here, only your passkey can move your money. If you go quiet, the person you
          chose can claim it with a fingerprint.
        </p>
        <div className="row">
          <Link href="/plan" className="button lamp">Make a plan</Link>
          <a href="#how" className="button ghost">See how it works</a>
        </div>
        <ul className="hero-points">
          <li>No seed phrase</li>
          <li>No fees for your heir</li>
          <li>Cancel any claim by checking in</li>
        </ul>
      </div>
      <HeroDemo />
    </section>
  );
}
