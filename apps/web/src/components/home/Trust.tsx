import Link from "next/link";
import { EXAMPLE_CLAIM, POLICY, explorerContract, explorerTx } from "@/lib/config";

const ROLES = [
  ["You", "Spend, check in, stop a claim, or change the plan at any time. Nothing is locked away from you."],
  ["Your beneficiary", "Can receive one kind of token, and only after every wait has passed. They can’t claim early or change the plan."],
  ["Your lawyer, if you want one", "Can confirm that you can no longer act. They can never move money or shorten a wait."],
  ["LegacyX", "Has no key to your account. The plan’s contract can’t be changed by us."],
] as const;

const PILLARS = [
  ["Own", "Your money sits in your own account on Stellar. It opens with your passkey, and we hold no key to it."],
  ["Manage", "Enter your salary or other income and choose a share for each part of your budget, such as rent, food or school fees. Then move each share into its own fund, with no network fees."],
  ["Build", "Give each goal its own fund, such as a home or a business, and add to it whenever you’re paid. LegacyX doesn’t invest your money."],
  ["Protect", "Add a backup passkey on a second device. Choose how long anyone must wait, and cancel any claim you didn’t expect."],
  ["Legacy", "Choose who benefits from each fund, and when. You can leave them a letter too."],
] as const;

const FACTS = [
  ["0", "seed phrases to write down"],
  ["0", "fees for your beneficiary to pay"],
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

/** What LegacyX is for, in five words. Each line describes something the app does today. */
export function Pillars() {
  return (
    <section className="band pillars">
      <p className="eyebrow">What you can do</p>
      <h2>Your money. Your future. Your legacy.</h2>
      <dl>
        {PILLARS.map(([word, what]) => <div key={word}><dt>{word}</dt><dd>{what}</dd></div>)}
      </dl>
    </section>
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
          your plan’s rules, and the network checks them every time your beneficiary tries to move money.
        </p>
        <p>
          We’ve tested full claims with small amounts of USDC on Stellar’s test network. We haven’t tested
          real USDC, or USDC from other networks.
        </p>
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
      <h2>Build today. Secure tomorrow. Leave a legacy.</h2>
      <p>A plan takes a few minutes to make, and you can change it at any time. Your money stays in your own account.</p>
      <Link href="/plan" className="button lamp">Make a plan</Link>
    </section>
  );
}
