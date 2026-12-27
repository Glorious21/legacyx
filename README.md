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
| Claim on testnet | Working by script, [with transaction hashes](docs/evidence/testnet-claim.json) |
| USDC | Not tested yet. The testnet run used testnet XLM |
| Passkeys on a phone | Not tested yet. The run used P-256 keys made in memory |
| Sponsored fees | Not built. A test account paid the fees |
| Web app, reminders, activity monitor service | Not built |

Policy on testnet: `CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`

## Run it

Needs Rust 1.91 or newer with the `wasm32v1-none` target, and Stellar CLI 30.0.1.

```
cargo test
stellar contract build --package inheritance-policy
```

The testnet script, `e2e/claim.mjs`, currently expects the Stellar CLI in
`target/tools/cli30` and funded keys named `relayer`, `lawyer` and `monitor` in
`.stellar-keys`. It has only been run on Windows.

## Code we did not write

The smart account and WebAuthn verifier come from
[OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts).
We also use `soroban-sdk` and `@stellar/stellar-sdk`.
