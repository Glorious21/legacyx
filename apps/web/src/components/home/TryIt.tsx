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
    <section className="band try">
      <div className="try-card">
        <h2>See a whole claim in about three minutes</h2>
        <p>Everything runs on test money, so you can play both people.</p>
        <ol className="try-steps">
          <li><strong>Open an account.</strong> Use your fingerprint, then add test money.</li>
          <li><strong>Invite your beneficiary.</strong> Open the link on a second phone, or in another browser.</li>
          <li><strong>Tick demo timing.</strong> A claim can start after one minute without a check-in.</li>
          <li><strong>Watch it happen.</strong> Your beneficiary starts a claim and, a minute later, receives the money.</li>
        </ol>
        <Link href="/plan" className="button lamp">Try it now</Link>
      </div>
    </section>
  );
}
