"use client";
import { useEffect, useRef, useState } from "react";
import type { Stage } from "@/lib/stage";
import { CountdownRing } from "../CountdownRing";
import { StageTrack } from "../StageTrack";
import styles from "./HowItWorks.module.css";

const STEPS: { title: string; text: string; stage: Stage; ring: { share: number; value: string; label: string } }[] = [
  {
    title: "You choose who benefits",
    text: "Send them a link. They save a passkey on their phone. There are no secret words to write down or lose.",
    stage: "active", ring: { share: 1, value: "Ada", label: "will receive this fund" },
  },
  {
    title: "You check in",
    text: "One button, as often as you decide. Each check-in resets the clock and cancels any claim.",
    stage: "active", ring: { share: 0.62, value: "56 days", label: "until a claim can start" },
  },
  {
    title: "If you stop checking in, a claim can start",
    text: "You can ask that a lawyer confirms first. Then a waiting period begins, and you can still stop everything.",
    stage: "waiting", ring: { share: 0.35, value: "20 days", label: "left to cancel the claim" },
  },
  {
    title: "Your beneficiary receives the money",
    text: "They use their fingerprint. They don’t need to own any crypto or pay a fee.",
    stage: "open", ring: { share: 0, value: "Now", label: "Ada can receive" },
  },
];

/** The steps scroll past a picture of the plan that changes with each one. */
export function HowItWorks() {
  const [on, setOn] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const items = [...(list.current?.children ?? [])];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setOn(items.indexOf(entry.target));
      }
    }, { rootMargin: "-45% 0px -45% 0px" });
    for (const item of items) observer.observe(item);
    return () => observer.disconnect();
  }, []);

  const step = STEPS[on]!;
  return (
    <section className="band" id="how">
      <p className="eyebrow">How it works</p>
      <h2>Four steps, and you stay in control at every one</h2>
      <div className="story">
        <ol className="steps" ref={list}>
          {STEPS.map(({ title, text }, i) => (
            <li key={title} className={i === on ? "on" : undefined}><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ol>
        <div className="story-visual" aria-hidden="true">
          <div className={styles.visual}>
            <div className={styles.glow} data-stage={step.stage} />
            <div className={styles.ring} key={on}>
              <CountdownRing {...step.ring} />
            </div>
            <div className={styles.track}>
              <StageTrack stage={step.stage} lawyer={false} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
