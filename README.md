# LegacyX

Inheritance for USDC on Stellar. The owner keeps the money in their own smart
account. If the owner goes silent and does not object, the person they chose can
claim it with a passkey: no seed phrase needed.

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

The heir can do nothing else with the account. The lawyer and the activity
monitor can never move funds. The policy has no admin key and no upgrade function.

## Status

| Part | State |
|---|---|
| Policy contract | Built, 35 local tests |
| Web app | Live at [legacyx-app.vercel.app](https://legacyx-app.vercel.app). Accounts and test money work there. Invites don't yet, so a full claim runs only on a local build |
| Full claim in the browser | Working on testnet, with [transaction hashes](docs/evidence/browser-claim.json) |
| Passkeys | Tested with Chromium's virtual passkey device. Not tested on a phone yet |
| Fees | Paid by our own testnet relayer. The heir needs no XLM |
| USDC | Not tested yet. Runs so far used testnet XLM |
| Invites on Supabase | Written, not run against a real project. Local runs use a file |
| Reminders, activity monitor service, USDC from other chains | Not built |

Policy on testnet: `CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`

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
