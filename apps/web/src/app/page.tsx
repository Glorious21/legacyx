import Link from "next/link";
import { HeroDays } from "@/components/HeroDays";

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>If you stop being here, can your family open your wallet?</h1>
          <p>
            Choose who should have your crypto. While you keep checking in, only you can move it.
            If you go quiet, they can claim it with a fingerprint.
          </p>
          <Link href="/plan" className="button lamp">Make a plan</Link>
        </div>
        <HeroDays />
      </section>

      <section className="band">
        <h2>How it works</h2>
        <ol className="steps">
          <li><h3>You choose your heir</h3><p>Send them a link. They save a passkey on their phone. There are no secret words to write down or lose.</p></li>
          <li><h3>You check in</h3><p>One button, as often as you decide. Each check-in resets the clock and cancels any claim.</p></li>
          <li><h3>If you go quiet, a claim can start</h3><p>You can ask that a lawyer confirms first. Then a waiting period begins, and you can still stop everything.</p></li>
          <li><h3>Your heir receives the money</h3><p>They use their fingerprint. They don’t need to own any crypto or pay a fee.</p></li>
        </ol>
      </section>

      <section className="band who">
        <h2>Who can do what</h2>
        <dl>
          <div><dt>You</dt><dd>Spend, check in, stop a claim, or change the plan at any time. Nothing is locked away from you.</dd></div>
          <div><dt>Your heir</dt><dd>Can receive one kind of token, and only after every wait has passed. They can’t claim early or change the plan.</dd></div>
          <div><dt>Your lawyer, if you want one</dt><dd>Can confirm that you have died or can’t act. They can never move money or shorten a wait.</dd></div>
          <div><dt>LegacyX</dt><dd>Has no key to your account. The plan’s contract can’t be changed by us.</dd></div>
        </dl>
      </section>
    </>
  );
}
