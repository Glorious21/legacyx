"use client";
import { useState } from "react";
import type { Stage } from "@/lib/stage";
import styles from "./GoQuiet.module.css";

const QUIET = 90, LAWYER = 10, WAITING = 30;
const CLAIM = QUIET + LAWYER, END = CLAIM + WAITING;

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

function stageAt(day: number): Stage {
  if (day < QUIET) return "active";
  if (day < CLAIM) return "needs-lawyer";
  return day < END ? "waiting" : "open";
}

function story(day: number): { title: string; text: string } {
  switch (stageAt(day)) {
    case "active":
      return day === 0
        ? { title: "You checked in today.", text: "Nobody else can move your money." }
        : { title: "It’s still only yours.", text: `You have ${days(QUIET - day)} left before your next check-in is due.` };
    case "needs-lawyer":
      return { title: "Your lawyer can now confirm.", text: "You missed a check-in. Ada has to wait until your lawyer says that you can no longer act." };
    case "waiting":
      return { title: "Ada has started a claim.", text: `You have ${days(END - day)} left to stop it. One tap is enough.` };
    default:
      return { title: "Ada can receive the money.", text: "All it takes is a fingerprint. There’s no fee to pay." };
  }
}

/** The whole plan on one line: drag through the days since a check-in and read what changes. */
export function GoQuiet() {
  const [day, setDay] = useState(34);
  const { title, text } = story(day);
  return (
    <section className={`band ${styles.quiet}`}>
      <h2>What if you go quiet?</h2>
      <div className={styles.now} data-stage={stageAt(day)}>
        <p className={styles.day}><b>{day}</b> {day === 1 ? "day" : "days"} without a check-in</p>
        <div className={styles.story} aria-live="polite"><h3>{title}</h3><p>{text}</p></div>
      </div>
      <div className={styles.control}>
        <input type="range" min={0} max={END} value={day} aria-label="Days since your last check-in"
          aria-valuetext={`Day ${day}`} style={{ "--at": day / END } as React.CSSProperties}
          onChange={(event) => setDay(Number(event.target.value))} />
        <ol className={styles.parts} aria-hidden="true" style={{ gridTemplateColumns: `${QUIET}fr ${LAWYER}fr ${WAITING}fr` }}>
          <li>Only you</li><li>Lawyer</li><li>Time to cancel</li>
        </ol>
      </div>
      <div className={styles.end}>
        <button type="button" className="button plain" onClick={() => setDay(0)}>I’m still here</button>
        <p>You choose every wait. The lawyer is optional, and if they never answer, a claim can still start after a longer wait.</p>
      </div>
    </section>
  );
}
