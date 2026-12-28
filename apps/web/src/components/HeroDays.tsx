"use client";
import { useState } from "react";
import { Days } from "./Days";

const QUIET = 90, LAWYER = 10, WAITING = 30;
const CLAIM = QUIET + LAWYER, END = CLAIM + WAITING;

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

export function HeroDays() {
  const [day, setDay] = useState(34);
  return (
    <div className="hero-days">
      <Days quiet={QUIET} lawyer={LAWYER} waiting={WAITING} passed={day} />
      <p className="story" aria-live="polite">{story(day)}</p>
      <label className="slide">
        Move through the days since your last check-in
        <input type="range" min={0} max={END} value={day}
          aria-valuetext={`Day ${day}`} onChange={(event) => setDay(Number(event.target.value))} />
      </label>
      <button type="button" className="button lamp" onClick={() => setDay(0)}>I’m still here</button>
      <p className="small">This is an example with a lawyer, who is optional. You choose the times. If the lawyer never answers, a claim can start after a longer wait.</p>
    </div>
  );
}
