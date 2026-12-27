"use client";
import { useState } from "react";
import { Days } from "./Days";

const QUIET = 90, WAITING = 30;

function story(day: number): string {
  if (day === 0) return "You checked in today. Nobody else can move your money.";
  if (day < QUIET) return `${day} ${day === 1 ? "day" : "days"} since you checked in. Your money is still only yours.`;
  if (day < QUIET + WAITING) {
    const left = QUIET + WAITING - day;
    return `You've been quiet for ${day} days, so your heir has asked to claim. You have ${left} ${left === 1 ? "day" : "days"} left to stop it.`;
  }
  return "Nobody heard from you for 120 days. Your heir can now receive the money with a fingerprint.";
}

export function HeroDays() {
  const [day, setDay] = useState(34);
  return (
    <div className="hero-days">
      <Days quiet={QUIET} waiting={WAITING} passed={day} />
      <p className="story" aria-live="polite">{story(day)}</p>
      <label className="slide">
        Move through the days since your last check-in
        <input type="range" min={0} max={QUIET + WAITING} value={day}
          aria-valuetext={`Day ${day}`} onChange={(event) => setDay(Number(event.target.value))} />
      </label>
      <button type="button" className="button lamp" onClick={() => setDay(0)}>I’m still here</button>
      <p className="small">This is an example. Nothing here touches a real account.</p>
    </div>
  );
}
