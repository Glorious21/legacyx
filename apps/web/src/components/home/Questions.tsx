import Link from "next/link";
import type { ReactNode } from "react";

type Card = { title: string; body: ReactNode };

const Cards = ({ cards }: { cards: Card[] }) => (
  <div className="answer cards">
    {cards.map(({ title, body }) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
  </div>
);

/** Everyday questions: more than one beneficiary, and a lost phone. */
export function MoreThanOne() {
  return (
    <section className="band">
      <h2>A plan for everyone who matters</h2>
      <Cards cards={[
        { title: "Make a fund for each", body: "One for your partner, one for school fees. Every fund has its own money, beneficiary and check-in, so one person’s claim can’t touch another’s. You open them all with the same passkey." },
        { title: "Hear about a claim", body: "Turn on email reminders and we’ll write when a check-in is due, and when someone starts a claim." },
        { title: "Leave a letter", body: "Your beneficiary can open it only after they receive the money. We encrypt it, but the people who run LegacyX could still read it, so keep passwords and secret words out of it." },
      ]} />
    </section>
  );
}

export function LostPhone() {
  return (
    <section className="band">
      <h2>What if I lose my phone?</h2>
      <Cards cards={[
        { title: "If your phone backed up your passkey", body: "Sign in to the same Apple, Google or password manager account on a new phone. Then open My plan and choose “Use a passkey I already have”." },
        { title: "If it wasn’t backed up", body: "Nobody can get you back in, including us. You couldn’t check in or move your money. Once the times in your plan had passed, your beneficiary could still claim it." },
        { title: "So add a backup passkey", body: "Put one on a second device. Either one opens your account by itself. Anyone who can unlock that device can spend your money, so keep it somewhere safe." },
        { title: "If your beneficiary loses their link", body: <>They can <Link href="/find">find the plan with their passkey</Link>.</> },
        { title: "If your beneficiary loses their phone", body: "If they have no backup, stop your plan and make a new one with a new link. You can only do this while you still have your own passkey." },
      ]} />
    </section>
  );
}
