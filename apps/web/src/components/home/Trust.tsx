import Link from "next/link";
import { EXAMPLE_CLAIM, POLICY, explorerContract, explorerTx } from "@/lib/config";

const ROLES = [
  ["You", "Spend, check in, stop a claim, or change the plan at any time. Nothing is locked away from you."],
  ["Your heir", "Can receive one kind of token, and only after every wait has passed. They can’t claim early or change the plan."],
  ["Your lawyer, if you want one", "Can confirm that you have died or can’t act. They can never move money or shorten a wait."],
  ["LegacyX", "Has no key to your account. The plan’s contract can’t be changed by us."],
] as const;

const FACTS = [
  ["0", "seed phrases to write down"],
  ["0", "fees for your heir to pay"],
  ["0", "admin keys on the contract"],
  ["35", "tests on the rules contract"],
] as const;

/** Plain facts, right under the hero. */
export function Proof() {
  return (
    <dl className="proof">
      {FACTS.map(([value, what]) => <div key={what}><dt>{what}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function WhoCanDoWhat() {
  return (
    <section className="band who">
      <h2>Who can do what</h2>
      <dl>
        {ROLES.map(([who, what]) => <div key={who}><dt>{who}</dt><dd>{what}</dd></div>)}
      </dl>
    </section>
  );
}

export function BuiltOnStellar() {
  return (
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
  );
}

export function Closing() {
  return (
    <section className="band closing">
      <h2>It takes a few minutes, and you can stop at any time</h2>
      <p>Your money stays in your own account. Nothing moves until every wait you chose has passed.</p>
      <Link href="/plan" className="button lamp">Make a plan</Link>
    </section>
  );
}
