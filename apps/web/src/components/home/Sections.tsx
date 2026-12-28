import Link from "next/link";
import type { ReactNode } from "react";
import { EXAMPLE_CLAIM, POLICY, explorerContract, explorerTx } from "@/lib/config";

const ROLES = [
  ["You", "Spend, check in, stop a claim or change the plan at any time. Nothing is locked away from you."],
  ["Your beneficiary", "Receives one fund, and only after every wait has passed. They can’t claim early or change the plan."],
  ["Your lawyer, if you want one", "Confirms that you can no longer act. They can never move money or shorten a wait."],
  ["LegacyX", "Has no key to your account, and can’t change the contract that holds your plan."],
] as const;

const QUESTIONS: [string, ReactNode][] = [
  ["What if I lose my phone?", "If your phone backed up your passkey, sign in to the same Apple, Google or password manager account on a new one, then choose “Use a passkey I already have”. If it wasn’t backed up, nobody can get you back in, including us. Add a backup passkey on a second device before that happens."],
  ["What if my beneficiary loses their link or phone?", <>With their passkey, they can <Link href="/find">find the plan again</Link>. If the passkey is gone too, stop your plan and invite them again. You can do that for as long as you have your own passkey.</>],
  ["Can I plan for more than one person?", "Yes. Make a fund for each. Every fund has its own money, beneficiary and check-in, so one person’s claim can’t touch another’s. The same passkey opens them all."],
  ["Will I know if someone starts a claim?", "Turn on email reminders and we’ll write when a check-in is due, and when a claim starts."],
  ["Can I leave them a message?", "Yes, a letter that opens only after they receive the money. We encrypt it, but the people who run LegacyX could still read it, so keep passwords out of it."],
  ["Does LegacyX invest my money?", "No. It sits in your own account until you move it."],
];

export function WhoCanDoWhat() {
  return (
    <section className="band split">
      <h2>Who can do what</h2>
      <dl className="rows">
        {ROLES.map(([who, what]) => <div key={who}><dt>{who}</dt><dd>{what}</dd></div>)}
      </dl>
    </section>
  );
}

export function Questions() {
  return (
    <section className="band split">
      <h2>Good to know</h2>
      <div className="answers">
        {QUESTIONS.map(([question, answer]) => (
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}
      </div>
    </section>
  );
}

export function BuiltOnStellar() {
  return (
    <section className="band split">
      <h2>Check it yourself</h2>
      <div className="proof">
        <p>
          Your account is a smart contract on Stellar that opens with your passkey. A second contract holds
          your plan’s rules, and the network checks them every time your beneficiary tries to move money.
        </p>
        <p>We’ve tested full claims with small amounts of USDC on Stellar’s test network. LegacyX doesn’t handle real USDC yet.</p>
        <ul>
          <li><a href={explorerContract(POLICY)} target="_blank" rel="noreferrer">See the contract that holds the rules</a></li>
          <li><a href={explorerTx(EXAMPLE_CLAIM)} target="_blank" rel="noreferrer">See a test claim where a beneficiary received 1 USDC</a></li>
        </ul>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="band closing">
      <h2>Start with your next payday.</h2>
      <Link href="/money" className="button primary">Plan my money</Link>
    </section>
  );
}
