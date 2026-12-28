"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CardFan } from "../cards/FundCard";
import { FUNDS } from "../cards/funds";
import type { Stage } from "../cards/scene";
import styles from "./Story.module.css";

const LONGEST = 90;
type Mode = "loading" | "live" | "flat";

/**
 * The opening: metal cards that rearrange as you scroll. The words are ordinary page text, stacked
 * one screen after another, and only overlap once the 3D scene is running.
 */
export function Story() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const story = useRef<HTMLElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [mode, setMode] = useState<Mode>("loading");
  const [front, setFront] = useState(2);
  const [days, setDays] = useState(56);

  useEffect(() => {
    let gone = false;
    const chapters = [...story.current!.querySelectorAll<HTMLElement>("[data-chapter]")];
    const onChapter = (at: number) => {
      chapters.forEach((chapter, i) => {
        const shown = Math.max(0, 1 - Math.abs(at - i) * 2.6);
        chapter.style.opacity = String(shown);
        chapter.style.visibility = shown > 0.02 ? "visible" : "hidden";
        chapter.inert = shown < 0.6;
      });
      const bar = keys.current;
      if (bar) {
        bar.style.opacity = String(Math.max(0, 1 - at * 4));
        bar.style.visibility = at > 0.24 ? "hidden" : "visible";
      }
    };
    import("../cards/scene")
      .then(({ createStage }) => gone ? null : createStage({
        canvas: canvas.current!, story: story.current!, onChapter, onFront: setFront,
        textBottom: (chapter) => { const words = chapters[chapter]!.firstElementChild as HTMLElement; return words.offsetTop + words.offsetHeight; },
      }))
      .then((made) => {
        if (gone) return made?.dispose();
        stage.current = made;
        setMode("live");
      })
      // No WebGL, or the scene didn't download. The page still says everything it needs to.
      .catch(() => { if (!gone) setMode("flat"); });
    return () => {
      gone = true;
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  // The longer check-in resets the clock, one day at a time.
  const [counting, setCounting] = useState(false);
  useEffect(() => {
    if (!counting) return;
    if (days >= LONGEST) { setCounting(false); return; }
    const timer = setTimeout(() => setDays(days + 1), 18);
    return () => clearTimeout(timer);
  }, [counting, days]);
  const checkIn = () => {
    if (counting || days >= LONGEST) return;
    stage.current?.checkIn();
    setCounting(true);
  };

  return (
    <section className={styles.story} data-mode={mode} ref={story}>
      <canvas className={styles.canvas} ref={canvas} aria-hidden="true" />
      <span id="how" className={styles.anchor} />
      <div className={styles.pin}>
        <div className={`${styles.chapter} ${styles.first}`} data-chapter>
          <div className={styles.words}>
            <h1>
              <span className={styles.line}><span>Build it.</span></span>{" "}
              <span className={styles.line}><span>Own it.</span></span>{" "}
              <span className={styles.line}><span>Pass it on.</span></span>
            </h1>
            <p>LegacyX splits your money into funds only you can open. Put a name on one, and someday it can be theirs.</p>
            <div className={styles.go}>
              <Link href="/money" className="button primary">Plan my money</Link>
              <a href="#how">See how</a>
            </div>
          </div>
          {mode === "flat" && <CardFan />}
        </div>
        <div className={styles.chapter} data-chapter>
          <div className={styles.words}>
            <h2>Build it.</h2>
            <p>Decide what every payday is for. Rent, savings, someone you love: each share goes to its own account, and only your passkey opens it.</p>
          </div>
        </div>
        <div className={styles.chapter} data-chapter>
          <div className={styles.words}>
            <h2>Own it.</h2>
            <p>Tap once in a while to say you’re still here. As long as you do, nobody else can claim the fund you set aside for Ada.</p>
            <div className={styles.go}>
              <button type="button" className="button primary" onClick={checkIn}>I’m still here</button>
              <span className={styles.days}><b>{days}</b> days left</span>
            </div>
          </div>
        </div>
        <div className={styles.chapter} data-chapter>
          <div className={styles.words}>
            <h2>Pass it on.</h2>
            <p>If you stop checking in, a wait that you chose begins. When it ends, Ada can receive the fund with a fingerprint. No seed phrase.</p>
          </div>
        </div>
        {mode === "live" && (
          <div className={styles.keys} ref={keys} role="group" aria-label="Bring a fund to the front">
            {FUNDS.map(({ name }, i) => (
              <button key={name} type="button" aria-pressed={front === i} onClick={() => stage.current?.bring(i)}>{name}</button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
