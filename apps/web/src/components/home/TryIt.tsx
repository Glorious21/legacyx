import Link from "next/link";
import { DEMO_VIDEO_ID } from "@/lib/config";

/** The demo video once there is one. Until then, how to run a whole claim yourself. */
export function TryIt() {
  if (DEMO_VIDEO_ID) {
    return (
      <section className="band video">
        <h2>Watch a claim from start to finish</h2>
        <iframe src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_ID}`} title="LegacyX demo video"
          loading="lazy" allowFullScreen />
      </section>
    );
  }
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
