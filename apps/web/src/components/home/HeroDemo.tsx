"use client";
import { useEffect, useRef, useState } from "react";
import type { Stage } from "@/lib/stage";
import { Days } from "../Days";
import { StageTrack } from "../StageTrack";
import styles from "./HeroDemo.module.css";

const QUIET = 90, LAWYER = 10, WAITING = 30;
const CLAIM = QUIET + LAWYER, END = CLAIM + WAITING;
/** Where the example starts, after a short play-through from day 0. */
const START = 34;

function story(day: number): string {
  if (day === 0) return "You checked in today. Nobody else can move your money.";
  if (day < QUIET) return `${day} ${day === 1 ? "day" : "days"} since you checked in. Your money is still only yours.`;
  if (day < CLAIM) return `You've been quiet for ${day} days. Your lawyer can now confirm that you have died or can't act. Your heir has to wait for that.`;
  if (day < END) {
    const left = END - day;
    return `Your lawyer confirmed, and your heir has started a claim. You have ${left} ${left === 1 ? "day" : "days"} left to stop it.`;
  }
  return `Nobody heard from you for ${END} days. Your heir can now receive the money with a fingerprint.`;
}

function stageAt(day: number): Stage {
  if (day < QUIET) return "active";
  if (day < CLAIM) return "needs-lawyer";
  if (day < END) return "waiting";
  return "open";
}

const SCREEN: Record<Stage, string> = {
  active: "Only you can move this money",
  "needs-lawyer": "You missed your check-in",
  ready: "A claim can start",
  waiting: "Someone started a claim",
  open: "Ada can receive the money",
};

/** What an owner would hear about by email at this point, if anything. */
function notice(stage: Stage): { title: string; text: string } | null {
  if (stage === "needs-lawyer") return { title: "Your check-in is overdue", text: "Check in to reset the clock." };
  if (stage === "waiting") return { title: "Someone started a claim", text: "Check in now to cancel it." };
  if (stage === "open") return { title: "Ada received 250.00 USDC", text: "Every wait you chose had passed." };
  return null;
}

/** The home page's example: a phone running a plan, moved through time with a slider. */
export function HeroDemo() {
  const [day, setDay] = useState(0);
  const touched = useRef(false);

  // A short play-through on arrival. Stops as soon as someone uses the slider or button.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDay(START);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (time: number) => {
      if (touched.current) return;
      const t = Math.min(1, (time - began) / 1400);
      setDay(Math.round(START * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const move = (next: number) => {
    touched.current = true;
    setDay(next);
  };
  const stage = stageAt(day);
  const note = notice(stage);

  return (
    <div className={styles.demo}>
      <div className={styles.stagearea}>
        <div className={styles.phone} aria-hidden="true">
          <div className={styles.notch} />
          <div className={`${styles.screen} ${stage === "active" ? "" : styles.alert}`}>
            <div className={styles.bar}>
              <span className={styles.brand}>LegacyX</span>
              <span>Main pot</span>
            </div>
            <p className={styles.label}>In your pot</p>
            <p className={styles.balance}>{stage === "open" ? "0.00" : "250.00"} <small>USDC</small></p>
            <p className={styles.status} key={stage}>{SCREEN[stage]}</p>
            <StageTrack stage={stage} lawyer />
            <Days quiet={QUIET} lawyer={LAWYER} waiting={WAITING} passed={day} columns={26} />
            <div className={styles.heir}>
              <span className={styles.avatar}>A</span>
              <span><strong>Ada</strong> · your heir</span>
            </div>
            <span className={styles.fakebutton}>I’m still here</span>
          </div>
        </div>
        {note && (
          <div className={styles.notice} key={note.title} aria-hidden="true">
            <span className={styles.mail}>✉</span>
            <span><strong>{note.title}</strong>{note.text}</span>
          </div>
        )}
      </div>

      <p className={styles.story} aria-live="polite">{story(day)}</p>
      <label className={styles.slide}>
        Move through the days since your last check-in
        <input type="range" min={0} max={END} value={day}
          aria-valuetext={`Day ${day}`} onChange={(event) => move(Number(event.target.value))} />
      </label>
      <button type="button" className="button lamp" onClick={() => move(0)}>I’m still here</button>
      <p className={styles.small}>
        This is an example with a lawyer, who is optional. You choose the times. If the lawyer never answers, a
        claim can start after a longer wait.
      </p>
    </div>
  );
}
