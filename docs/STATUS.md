# Status

Updated 28 Dec 2026. Testnet only. Nothing has been audited.

## Done

- Inheritance policy contract, with 35 local tests run through OpenZeppelin's account logic
- 12 deliberate breakages of the security checks, each caught by at least one test
- Policy deployed to testnet: `CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`
- **Gate 1, with testnet XLM:** plan, attestation, veto and heir claim run by script on
  testnet. Hashes are in `docs/evidence/testnet-claim.json`

The six rejections in that file come from testnet simulation, so they have no
transaction hash. Each one was matched to the policy's own error code.

- Web app: owner, invite, heir and lawyer screens. Browser tests on testnet cover a claim with
  a lawyer, a veto, spending, signing in again, stopping a plan, a reused invite link, adding,
  replacing and removing a lawyer, and a lock date that outlasts the waiting period
- Fees paid by accounts the app's relayer controls. The heir's account held no XLM before the claim
- Live at https://legacyx.lifestyle, with invites on Supabase. Browser tests pass there,
  including a claim that pays the heir. `docs/evidence/live-claim.json` has hashes from the same
  tests at the earlier address
- The earlier address, https://legacyx-app.vercel.app, stays up as a backup with its own passkeys
- **Gate 2:** the project owner reports that the phone test passed at both addresses
- 12 accounts opened at once through three local servers sharing one relayer all succeed

- The live site uses testnet USDC. Hashes of a full claim are in `docs/evidence/usdc-claim.json`
- Email reminders: the owner proves the plan is theirs with their passkey, confirms by email, and is
  reminded as the deadline nears, when it passes, and when a claim starts. The project owner
  received a real confirmation and a real reminder from the live site

- Family pots and the legacy letter are live, and all 15 browser tests pass at
  https://legacyx.lifestyle with testnet USDC. Hashes from that run:
  - Claim with a lawyer: `54dca46eb771639cc4e082119d8539a0840a305a3fc10b5e2d176336f8a26a8d`
  - Claim that opened a letter: `481fbda3f983bfc36340848179f82c497143a3a99e2882780c1a243b5961487e`
  - Claim on one of two pots: `4a85b245ef6b1b7181573861110e624e294f6a56820934462a9094aa9b2eaa1b`

- A backup passkey is live. All 16 browser tests pass at https://legacyx.lifestyle, along with 122 unit
  tests. Hashes from that run:
  - Backup added: `e3561aea900de3ae3446ef90e03751033c2c7b99203b272b55076e2c5821bd38`
  - Check-in signed by the backup alone: `ab4d9908c327bb59fd1beeaa8b456e6d40855df0e969d4d4d7bffcad6071529a`

## From the 28 Dec review

Live since 28 Dec. The first live run passed 12 of 18 browser tests: the other six timed out because
testnet was busy and our transactions were dropped. After the fix below, all 18 pass at
https://legacyx.lifestyle with testnet USDC, along with 143 unit tests. Hashes from that run:

- Claim with a lawyer: `7fc523f06dc65140f34d697fd534a5c06c5e74f7d238b5a684570f2632e6acfe`
- Claim after a backup passkey was added and removed: `134cdf1882eaf85f0fc694e9b69e7028186976f6a80e90cffa5a3f576d59db14`

What changed:

- Email links open the pot they are about
- The heir and the lawyer can't be the same account, whichever is confirmed first
- Lock dates must be in the future and within 30 years
- `/find` shows an heir or lawyer their plans from the passkey alone
- An heir can send the money on from the page where they received it
- A warning on the plan page while reminders are off
- A content security policy
- A higher network fee bid, and dropped transactions sent again

## New design and one-command demo

The dark design went live on 28 Dec. All 18 browser tests passed at https://legacyx.lifestyle, but across
two runs: 14 passed in the first, two hit the five-minute limit on a busy laptop, and the run stopped
before the last two. Those four passed when run again.

`npm run demo` was tried in a fresh clone on Windows. A claim with a lawyer and an owner's veto both
passed there in the browser tests.

## Not proven yet

- A backup passkey made and used on real devices
- The email sent as soon as a claim starts arriving in a real inbox. It is live, but was tested only
  with a stand-in for the email provider
- Pots and letters on a real phone
- USDC from Base arriving. It is built on `feat/bring-usdc`, and no real transfer has been made
- A claim after months of silence, once Stellar has archived the plan's data
- The daily check sending a reminder by itself. The reminder above came from "Run check now"


## Behaviour the spec left open

- The heir and token are read from the context rule, which must have exactly one signer
- Replacing an heir means removing the rule and adding a new one, which restarts the timers
- Changing the lawyer counts as a check-in and cancels any pending claim
- Sending funds does not count as a check-in. The owner must check in
- Monitor activity makes an earlier lawyer attestation stale. The lawyer can attest again
- Every duration must be at most 10 years

## Waiting on the owner

- Channels testnet key, in `.env` only
- More testnet USDC, as new users use it up
