const STEPS = [
  ["You choose your heir", "Send them a link. They save a passkey on their phone. There are no secret words to write down or lose."],
  ["You check in", "One button, as often as you decide. Each check-in resets the clock and cancels any claim."],
  ["If you go quiet, a claim can start", "You can ask that a lawyer confirms first. Then a waiting period begins, and you can still stop everything."],
  ["Your heir receives the money", "They use their fingerprint. They don’t need to own any crypto or pay a fee."],
] as const;

export function HowItWorks() {
  return (
    <section className="band" id="how">
      <h2>How it works</h2>
      <ol className="steps">
        {STEPS.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
      </ol>
    </section>
  );
}
