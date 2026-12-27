# Status

Updated 27 Dec 2026. Nothing is deployed. Nothing has been audited.

## Done

- Inheritance policy contract: `contracts/inheritance-policy`
- 35 local tests, run through OpenZeppelin's real account logic
- 12 deliberate breakages of the security checks, each caught by at least one test
- WASM build with Stellar CLI 30.0.1 (21,784 bytes). No admin or upgrade function

## Not proven yet

- Gate 1 is **not passed**: it needs a real claim on testnet
- Tests use a stand-in signature verifier, not real passkeys
- Sponsored (no XLM) transactions are untested
- The pinned smart account WASM hash has not been checked

## Behaviour the spec left open

- The heir and token are read from the context rule, which must have exactly one signer
- Replacing an heir means removing the rule and adding a new one, which restarts the timers
- Changing the lawyer counts as a check-in and cancels any pending claim
- Sending funds does not count as a check-in. The owner must check in
- Monitor activity makes an earlier lawyer attestation stale. The lawyer can attest again
- Every duration must be at most 10 years

## Waiting on the owner

- Go-ahead to create the public repository `Glorious21/legacyx`
- Channels testnet key, in `.env` only
- A VM or separate Windows user before any testnet key is created
- Domain, Supabase, Vercel, Resend, testnet USDC, a phone

## Commands

```
cargo test
target/tools/cli30/stellar.exe contract build --package inheritance-policy
```

The CLI in `target/tools` is a local, checksum-verified download and is not in git.
