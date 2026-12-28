import Link from "next/link";
import { HeroDemo } from "./HeroDemo";

export function Hero() {
  return (
    <section className="hero">
      <div className="hero-text">
        <p className="badge">On Stellar’s test network · no real money</p>
        <h1><span>Build your wealth.</span> <span>Own your future.</span> <em>Leave your legacy.</em></h1>
        <p>
          Plan your salary and income, budget it into funds for what matters, and decide who benefits
          from what you build. Your money stays in an account only you control.
        </p>
        <div className="row">
          <Link href="/plan" className="button lamp">Make a plan</Link>
          <a href="#how" className="button ghost">See how it works</a>
        </div>
        <ul className="hero-points">
          <li>No seed phrase</li>
          <li>No network fees</li>
          <li>Change your plan at any time</li>
        </ul>
      </div>
      <HeroDemo />
    </section>
  );
}
