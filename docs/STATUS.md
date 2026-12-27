# Status

Updated 27 Dec 2026. Testnet only. Nothing has been audited.

## Done

- Inheritance policy contract, with 35 local tests run through OpenZeppelin's account logic
- 12 deliberate breakages of the security checks, each caught by at least one test
- Policy deployed to testnet: `CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`
- **Gate 1, with testnet XLM:** plan, attestation, veto and heir claim run by script on
  testnet. Hashes are in `docs/evidence/testnet-claim.json`

The six rejections in that file come from testnet simulation, so they have no
transaction hash. Each one was matched to the policy's own error code.

- Web app: owner, invite, heir and lawyer screens. Browser tests on testnet cover a claim with
  a lawyer, a veto, spending, signing in again, stopping a plan and a reused invite link
- Fees paid by the app's relayer. The heir's account held no XLM before the claim
- Deployed to https://legacyx-app.vercel.app. Opening an account, adding test money and the relayer's
  refusal to spend its own funds were tested there

## Not proven yet

- **Gate 2:** the full flow on a real phone, on a deployed site
- The same claim with testnet USDC
- The Supabase invite store. The live site can't make invites until it is connected
- Changing or removing a lawyer in the app, and the lock date, have no browser test

## Next

- Connect Supabase, then test on a phone
- Reminders, so an owner who forgets to check in hears about it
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
- Testnet USDC
- Supabase, Resend, a phone
- A licence for the public repository
