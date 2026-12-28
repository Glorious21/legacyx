import Link from "next/link";

/** Everyday questions: more than one heir, and a lost phone. */
export function MoreThanOne() {
  return (
    <section className="band">
      <h2>More than one person to think of?</h2>
      <div className="answer cards">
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
  );
}

export function LostPhone() {
  return (
    <section className="band">
      <h2>What if I lose my phone?</h2>
      <div className="answer cards">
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
  );
}
