import Link from "next/link";
import { DEMO_VIDEO_ID } from "@/lib/config";

/** The film. YouTube won't play without knowing which site it's on, and the rest of the site sends no referrer. */
export function Film() {
  if (!DEMO_VIDEO_ID) return null;
  return (
    <section className="band video">
      <h2>Watch the film</h2>
      <iframe src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_ID}`} title="The LegacyX film"
        loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen />
    </section>
  );
}

/** How to run a whole claim yourself. */
export function TryIt() {
  return (
    <section className="band split">
      <h2>See a whole claim in three minutes</h2>
      <div className="try">
        <p>Use test money and play both people.</p>
        <ol className="steps">
          <li><strong>Open an account</strong> with your fingerprint, then add test money.</li>
          <li><strong>Invite your beneficiary.</strong> Open the link on a second phone, or in another browser.</li>
          <li><strong>Tick demo timing,</strong> so a claim can start after one minute without a check-in.</li>
          <li><strong>Start a claim</strong> as your beneficiary. A minute later, receive the money.</li>
        </ol>
        <Link href="/plan" className="button plain">Try it now</Link>
      </div>
    </section>
  );
}
