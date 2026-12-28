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
- Live at https://legacyx.lifestyle, with invites on Supabase. All 12 browser tests pass there,
  including a claim that pays the heir. `docs/evidence/live-claim.json` has hashes from the same
  tests at the earlier address
- The earlier address, https://legacyx-app.vercel.app, stays up as a backup with its own passkeys
- **Gate 2:** the project owner reports that the phone test passed at both addresses
- 12 accounts opened at once through three local servers sharing one relayer all succeed

- The live site uses testnet USDC. Hashes of a full claim are in `docs/evidence/usdc-claim.json`
- Email reminders: the owner proves the plan is theirs with their passkey, confirms by email, and is
  reminded as the deadline nears, when it passes, and when a claim starts. The project owner
  received a real confirmation and a real reminder from the live site

- On the `feat/family-pots` branch, tested locally against testnet and not yet on the live site:
  claim alerts by email as soon as a claim starts, family pots, and the legacy letter. All 15 browser
  tests and 114 unit tests pass there. The alert was tested with a stand-in for the email provider

## Not proven yet

- The daily check sending a reminder by itself. The reminder above came from "Run check now"


## Next

- A second owner passkey, for a lost phone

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
