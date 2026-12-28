# LegacyX

Inheritance for USDC on Stellar. The owner keeps the money in their own smart
account. If the owner goes silent and does not object, the person they chose can
claim it with a passkey: no seed phrase needed.

**Try it: [legacyx.lifestyle](https://legacyx.lifestyle)**

**Testnet only. Not audited. Do not use it with real money.** LegacyX is not a
will, and a lawyer's confirmation in the app is not legal proof of death.

## How a claim works

1. The owner names an heir and, optionally, a lawyer.
2. The owner checks in from time to time. Each check-in cancels any claim.
3. After a long enough silence, and once the lawyer confirms, anyone can start a
   claim. If the lawyer never answers, a longer fallback period applies.
4. A challenge window opens. The owner can still cancel by checking in.
5. When the window closes, and any age lock has passed, the heir can transfer
   the token.

An owner can make several pots, each with its own heir. Every pot is a separate
smart account opened by the same passkey, because the policy lets an heir take all
of the token in an account.

An owner can also leave a letter for each heir. The server releases it only after
Stellar shows that the heir received the money. This is a rule our server applies,
not the contract, and [whoever runs the server could read a letter](docs/THREAT_MODEL.md#who-can-read-a-letter).

The heir can do nothing else with the account. The lawyer and the activity
monitor can never move funds. The policy has no admin key and no upgrade function.

## Status

| Part | State | How it was tested |
|---|---|---|
| Policy contract | Built, on testnet | 35 local tests, and a [scripted testnet run](docs/evidence/testnet-claim.json) with six refused actions |
| Web app | Live at [legacyx.lifestyle](https://legacyx.lifestyle) | 16 browser tests on the live site, and 122 unit tests |
| Full claim, with a lawyer, a veto and a lock date | Working | Browser tests, with [transaction hashes](docs/evidence/live-claim.json) |
| USDC | Working with testnet USDC only | Full claims in the browser, with [transaction hashes](docs/evidence/usdc-claim.json) |
| Passkeys | Working | Chromium's virtual passkey device, and by hand on a phone |
| Fees | Paid by testnet accounts our relayer controls | The heir's account held no XLM before a claim |
| Invites | Working, stored in Supabase | Browser tests on the live site |
| Email reminders | Working, sent through Resend | A real reminder sent by hand from the plan page. The daily run hasn't been observed yet |
| Email as soon as a claim starts | Live | Tested locally with a stand-in for the email provider. Not yet seen in a real inbox |
| Family pots, each with its own heir | Working | A browser test on the live site: one heir's claim left the other pot untouched |
| Legacy letter | Working. Our server enforces it, not the contract | A browser test on the live site, and unit tests for early and wrong readers |
| Backup passkey for a lost phone | Working | A browser test on the live site: the backup alone opened every pot, checked in and sent money. Not tried on real devices yet |
| Activity monitor | The contract supports one. No service runs it | Contract tests only |
| USDC from other chains | Not built | |
| Security audit | None | |

Policy on testnet: `CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`

## What this is not ready for

LegacyX is a testnet prototype. Before real money it would need an independent audit, separate keys for
each job the server does, stronger rate limits, and a test of claims after months of silence. Testnet
itself is wiped a few times a year, which deletes every plan. The full list is in the
[threat model](docs/THREAT_MODEL.md#limits-of-this-version).

## Run it

Needs Rust 1.91 or newer with the `wasm32v1-none` target, and Stellar CLI 30.0.1.

```
cargo test
stellar contract build --package inheritance-policy
```

### Web app

Needs Node 22.12 or newer and a funded testnet account.

```
cd apps/web
npm install
cp .env.example .env.local   # then fill in the two relayer values
npm run dev
```

Checks: `npm run typecheck`, `npm test`, and `npm run build && npm run test:e2e`. The last one
makes real testnet transactions and needs `npx playwright install chromium` once. Set `BASE_URL` to
test a deployed site instead of the local build.

### Testnet script

The testnet script, `e2e/claim.mjs`, currently expects the Stellar CLI in
`target/tools/cli30` and funded keys named `relayer`, `lawyer` and `monitor` in
`.stellar-keys`. It has only been run on Windows.

## Code we did not write

The smart account and WebAuthn verifier come from
[OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts).
We also use `soroban-sdk` and `@stellar/stellar-sdk`. The web app
uses Next.js and React, and the typeface is Atkinson Hyperlegible Next.

More: [threat model](docs/THREAT_MODEL.md), [decisions](docs/DECISIONS.md), [status](docs/STATUS.md).

## Licence

[MIT](LICENSE).
