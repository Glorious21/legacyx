import Link from "next/link";
import { HeroDays } from "@/components/HeroDays";
import { DEMO_VIDEO_ID, EXAMPLE_CLAIM, POLICY, explorerContract, explorerTx } from "@/lib/config";

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>If you stop being here, can your family open your wallet?</h1>
          <p>
            While you’re here, only your passkey can move your money. If you go quiet, the person you
            chose can claim it with a fingerprint.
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

      <section className="band video">
        <h2>Watch a claim from start to finish</h2>
        {DEMO_VIDEO_ID ? (
          <iframe src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_ID}`} title="LegacyX demo video"
            loading="lazy" allowFullScreen />
        ) : (
          <div className="video-soon">
            <p>The demo video isn’t ready yet. You can try it yourself with test money.</p>
            <Link href="/plan" className="button lamp">Try it now</Link>
          </div>
        )}
      </section>

      <section className="band">
        <h2>More than one person to think of?</h2>
        <div className="answer">
          <p>
            <strong>Make a pot for each.</strong> One for your partner, one for school fees. Every pot has its own
            money, heir and check-in, so one person’s claim can’t touch another’s. You open them all with the same passkey.
          </p>
          <p>
            <strong>Hear about a claim.</strong> Turn on email reminders and we’ll write when a check-in is due, and
            when someone starts a claim.
          </p>
          <p>
            <strong>Leave a letter.</strong> Your heir can open it only after they receive the money. We encrypt it, but
            the people who run LegacyX could still read it, so keep passwords and secret words out of it.
          </p>
        </div>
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

      <section className="band">
        <h2>What if I lose my phone?</h2>
        <div className="answer">
          <p>
            <strong>If your phone backed up your passkey</strong>, sign in to the same Apple, Google or
            password manager account on a new phone. Then open My plan and choose “Use a passkey I already have”.
          </p>
          <p>
            <strong>If it wasn’t backed up, nobody can get you back in, including us.</strong> You couldn’t check
            in or move your money. Once the times in your plan had passed, your heir could still claim it.
          </p>
          <p>
            <strong>So add a backup passkey on a second device.</strong> Either one opens your account by itself.
            Anyone who can unlock that device can spend your money, so keep it somewhere safe.
          </p>
          <p>
            <strong>If your heir loses their link</strong>, they can <Link href="/find">find the plan with their passkey</Link>.
          </p>
          <p>
            <strong>If your heir loses their phone</strong> and has no backup, stop your plan and make a new one with a new
            link. You can only do this while you still have your own passkey.
          </p>
        </div>
      </section>

      <section className="band stellar">
        <h2>Built on Stellar</h2>
        <div className="answer">
          <p>
            Your account is a smart contract on Stellar that opens with your passkey. Another contract holds
            your plan’s rules, and the network checks them every time your heir tries to move money.
          </p>
          <p>
            We’ve tested full claims with small amounts of USDC on Stellar’s test network. We haven’t tested
            real USDC, or USDC from other networks.
          </p>
          <ul>
            <li><a href={explorerContract(POLICY)} target="_blank" rel="noreferrer">See the contract that holds the rules</a></li>
            <li><a href={explorerTx(EXAMPLE_CLAIM)} target="_blank" rel="noreferrer">See a test claim where an heir received 1 USDC</a></li>
          </ul>
        </div>
      </section>
    </>
  );
}
