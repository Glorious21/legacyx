[![The LegacyX home page: "Build it. Own it. Pass it on." beside four metal cards, one for each fund](docs/images/home.png)](https://legacyx.lifestyle)

# LegacyX

**Build it. Own it. Pass it on.**

LegacyX lets you split your income into funds on Stellar that only your passkey can open, and choose who
receives each one if you stop checking in.

**[Try it live](https://legacyx.lifestyle)** · **[Watch the film](https://youtu.be/i8VsH6h7T7o)** (1:45) · [Run it locally](#how-to-run) · [Check the proof](#proof) · [Threat model](docs/THREAT_MODEL.md)

**Testnet only. Not audited. Do not use it with real money.** LegacyX is not a will, and a lawyer's
confirmation in the app is not legal proof of anything.

Built for **Stellar Hacks: Full Orbit**, 27 to 29 December 2026.

| At a glance | |
|---|---|
| What it is | A budget planner and beneficiary plan for USDC in your own Stellar smart account. A contract enforces the plan |
| Who it's for | People who hold USDC themselves and have family who don't use crypto |
| How it's safe | The money stays in the owner's own account. The contract has no admin key and no upgrade function |
| Proof | A deployed contract that matches this source, and [transactions you can open](#proof) |
| Try it | [legacyx.lifestyle](https://legacyx.lifestyle), with test money and one-minute timing. No wallet needed |

**Reviewing with an AI tool?** Start with the [claims and where to check them](#check-these-claims) and the
[code map](#code-map).

## The problem

**Money comes in, and it goes out without a plan.** Payday arrives, everything sits in one balance, and rent,
savings and school fees all compete with today's spending. A budget in a notebook or a spreadsheet is only a
list. It doesn't move the money or keep it apart, so a year can pass with plenty earned and little built.

**And if something happens to you, the money can be stuck.** When you hold your own money, one key opens it,
and that key is yours. If your account goes quiet for months, nobody checks on you, and the people you were
building for may have no way to reach it.

**The usual answers solve only part of this.** A budgeting app plans your money but can't pass it on. Sharing
your seed phrase lets someone spend everything today. Writing it down means it may be found too early or
never. Leaving the money with an exchange means you no longer hold it yourself.

**LegacyX does both in one place.** You set each payday aside in separate funds for what matters, and only you
can open them. You also choose who receives a fund. If you stop checking in for as long as you chose, that
person can claim it after a waiting period, and you can cancel the claim if you're still here.

## How it works

Say Ngozi is paid in USDC and has a daughter, Ada. She makes a fund for rent and one for Ada, enters her
income, gives each fund a share, and moves the money with her passkey. Then she plans who benefits from
Ada's fund:

1. **Ngozi makes a plan.** She sends Ada a link. Ada saves a passkey on her phone, and both compare a
   six-digit code.
2. **Ngozi checks in** at least every 90 days. It is one button.
3. **She stops checking in.** After 90 days a claim can start. If she named a lawyer, the lawyer must confirm
   first. If the lawyer never answers, a longer wait applies.
4. **A 30-day waiting period begins.** Ngozi can still cancel the claim by checking in.
5. **Ada receives the USDC** with her fingerprint. She pays no fee and never needs XLM.

Ngozi chooses these times herself. She can also lock the money until a date, such as Ada's 18th birthday.

```mermaid
stateDiagram-v2
    Active: Checked in
    Silent: Check-in missed
    Waiting: Waiting period
    Open: Beneficiary can receive
    [*] --> Active
    Active --> Silent: no check-in for the time she chose
    Silent --> Waiting: lawyer confirms, claim starts
    Waiting --> Open: wait ends, lock date passed
    Silent --> Active: owner checks in
    Waiting --> Active: owner checks in
    Open --> Active: owner checks in
    Open --> [*]: beneficiary receives the USDC
```

### What it looks like

Both pictures are from the live site, with test money.

**Split an income into funds.** Each move is a real testnet transaction, signed with the owner's passkey.

![The money page: 40% of an income moved into Rent, 25% into Savings, and the rest left in the main fund](docs/images/money.png)

**Name a beneficiary, then check in.** The plan counts down to the day a claim could start.

![The plan page: the owner is checked in, with 90 days until a claim can start and an "I'm still here" button](docs/images/plan.png)

### What else it does

- **A budget planner.** Enter a salary or other income, tap the funds you need, give each a percentage, and move each
  share. The income must already be in your account: LegacyX can't collect it from an employer or bank.
- **Funds.** One passkey can open up to six, each with its own money, beneficiary and check-in.
- **A letter for the beneficiary.** It opens after they receive the money. Our server enforces this, not the
  contract, and [whoever runs the server could read it](docs/THREAT_MODEL.md#who-can-read-a-letter).
- **A backup passkey** on a second device, in case the first is lost.
- **Email reminders** when a check-in is due and when a claim starts.

### What is different about it

Dead man's switches already exist. In LegacyX the money never moves into an escrow contract. It stays in
the owner's own smart account, where they can spend it at any time. The plan is a policy attached to that
account, and it decides one thing: whether the beneficiary's passkey is good enough to transfer that
token yet. The contract's code calls the beneficiary the heir.

### What it uses from Stellar

| Part | Where |
|---|---|
| OpenZeppelin smart accounts, with our own policy attached | [`contracts/inheritance-policy`](contracts/inheritance-policy/src/lib.rs) |
| Passkey signatures checked on-chain by OpenZeppelin's WebAuthn verifier | [`passkey.ts`](apps/web/src/lib/passkey.ts) |
| Fees paid by a relayer, so no user needs XLM | [`relay.ts`](apps/web/src/lib/server/relay.ts) |
| Circle's testnet USDC | [`config.ts`](apps/web/src/lib/config.ts) |

## How to run

You need Node 22.12 or newer. You don't need an account with anyone, and it uses only free test money.

```bash
git clone https://github.com/Glorious21/legacyx.git
cd legacyx/apps/web
npm install
npm run demo
```

`npm run demo` makes a testnet account, funds it from Stellar's faucet, saves it in `.env.local` and
starts the app. Open http://localhost:3000 on the same computer, because passkeys work only on
`localhost` or an https address. If your computer has no fingerprint reader, use its PIN.

**See a whole claim in about three minutes:**

1. Press **Open my plan**, then **Create my account**. Save a passkey and add test money.
2. Make an invite link for the beneficiary and open it in another browser. Save a passkey there too.
3. Compare the codes, tick **Demo timing** and start the plan.
4. Wait a minute without checking in, then start the claim from the beneficiary's page. A minute later they
   can receive the money.

Locally the money is test XLM, because it is free. Letters and email reminders stay hidden until you add
Supabase and Resend.

<details>
<summary><b>Settings</b>: everything in <code>.env.local</code></summary>

| Name | What it does | Default |
|---|---|---|
| `RELAYER_SECRET` | Pays fees, creates accounts and hands out test money | Made by `npm run demo` |
| `NEXT_PUBLIC_RELAYER` | The public key of `RELAYER_SECRET` | Made by `npm run demo` |
| `NEXT_PUBLIC_APP_URL` | The site's main address. Passkeys belong to its domain | Empty |
| `NEXT_PUBLIC_TOKEN`, `NEXT_PUBLIC_TOKEN_LABEL` | The token that plans protect, and its name | Test XLM |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Stores invites, letters and reminders | A local file, for invites only |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends reminder emails | Reminders hidden |
| `CRON_SECRET` | Protects the daily reminder check | Empty |

The database tables are in [`services/supabase`](services/supabase).

</details>

### Tests

```bash
npm run typecheck                    # in apps/web
npm test                             # 157 unit tests
npx playwright install chromium      # once
npm run build && npm run test:e2e    # browser tests, using real testnet transactions
```

The contract needs Rust 1.91 or newer:

```bash
cargo test                           # in the top folder: 35 contract tests
```

## Check these claims

| Claim | Where to check |
|---|---|
| The beneficiary can't take money before a claim, during the waiting period or before the lock date | `enforce` in [`lib.rs`](contracts/inheritance-policy/src/lib.rs), and [its tests](contracts/inheritance-policy/src/test.rs) |
| The beneficiary can only transfer the plan's token out of that account | `parse_transfer` in [`lib.rs`](contracts/inheritance-policy/src/lib.rs) |
| A check-in cancels any claim | `check_in` in [`lib.rs`](contracts/inheritance-policy/src/lib.rs), and [a veto on testnet](https://stellar.expert/explorer/testnet/tx/5100d549aa2aa11fc7773eefb803497a940cc11ea387afb91bcf7c3166cb9c0f) |
| The contract has no admin key and no upgrade function | The whole of [`lib.rs`](contracts/inheritance-policy/src/lib.rs) |
| The relayer sends only LegacyX transactions, and can't be made to spend its own money | [`relay-guard.ts`](apps/web/src/lib/server/relay-guard.ts), and [its tests](apps/web/tests/unit/relay-guard.test.ts) |
| The deployed contract is this source | [Compare them yourself](#compare-the-deployed-contract) |

## Proof

The policy is on testnet at
[`CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM`](https://stellar.expert/explorer/testnet/contract/CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM).

One claim with testnet USDC, from start to finish on 27 December, made by the browser tests on a local build:

| Time (UTC) | What happened | Transaction |
|---|---|---|
| 22:08:05 | The plan starts | [`5014da3d`](https://stellar.expert/explorer/testnet/tx/5014da3d0b59547488cd5ce784d4b282423b13e7b221f55924694b922b60ef6c) |
| 22:08:45 | The lawyer confirms | [`3473b35a`](https://stellar.expert/explorer/testnet/tx/3473b35a151340057bad584f024fe50b1c129acb6f104fc59646e41172c638b7) |
| 22:08:55 | The claim starts | [`91d3c161`](https://stellar.expert/explorer/testnet/tx/91d3c161a81c811aff7983576522082a81f25662d287e46c28837fa3d1449125) |
| 22:09:25 | The beneficiary receives 10 USDC | [`269d31cd`](https://stellar.expert/explorer/testnet/tx/269d31cd35dce7c72c4e8a19c4d3e0db512a266ac07437e51395715e8b6b6c46) |

More from the live site, all with testnet USDC on 28 December:

| What happened | Transaction |
|---|---|
| A beneficiary receives 1 USDC after a lawyer confirms | [`7fc523f0`](https://stellar.expert/explorer/testnet/tx/7fc523f06dc65140f34d697fd534a5c06c5e74f7d238b5a684570f2632e6acfe) |
| A beneficiary receives 1 USDC, which opens a letter | [`481fbda3`](https://stellar.expert/explorer/testnet/tx/481fbda3f983bfc36340848179f82c497143a3a99e2882780c1a243b5961487e) |
| A beneficiary empties one of two funds, and the other keeps its money | [`4a85b245`](https://stellar.expert/explorer/testnet/tx/4a85b245ef6b1b7181573861110e624e294f6a56820934462a9094aa9b2eaa1b) |
| The budget planner moves 40% of an income into a Rent fund | [`37c742de`](https://stellar.expert/explorer/testnet/tx/37c742dea1fa90f44a12c0a285bac751fcc8927a7cac789e1e89605659193fe9) |
| A beneficiary receives 0.20 USDC from a fund made in the budget planner | [`ac1b5c67`](https://stellar.expert/explorer/testnet/tx/ac1b5c67bd60dd8a3e1a18a2fdeb46b59390dfa94bd84811961a88737e6b7c27) |
| A backup passkey checks in by itself | [`ab4d9908`](https://stellar.expert/explorer/testnet/tx/ab4d9908c327bb59fd1beeaa8b456e6d40855df0e969d4d4d7bffcad6071529a) |

A [separate script](docs/evidence/testnet-claim.json) records six actions the contract refused, such as a
beneficiary transferring too early. All the recorded runs are in [`docs/evidence`](docs/evidence) and
[status](docs/STATUS.md).

### Compare the deployed contract

With Stellar CLI 30.0.1 and the `wasm32v1-none` Rust target, from the top folder:

```bash
stellar contract build --package inheritance-policy
stellar contract fetch --id CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM --network testnet --out-file deployed.wasm
sha256sum target/wasm32v1-none/release/inheritance_policy.wasm deployed.wasm
```

On 28 December both were `a120162122b80c9cb61c2e68954b3191ece37e06dae0a8b079cb054b54b7f067`, built on
Windows. A different Rust version or system may produce a different file.

## Status

| Part | State | How it was tested |
|---|---|---|
| Policy contract | On testnet | 35 contract tests and a scripted testnet run |
| Web app | Live at [legacyx.lifestyle](https://legacyx.lifestyle) | 157 unit tests and 19 browser tests. All 19 passed on the live site on 29 December. Two of them needed a second run: one page stalled, and one check came too late, on a busy laptop. The film was added to the home page after that |
| Passkeys | Working | Chromium's virtual passkey device, and by hand on a phone |
| Budget planner, funds, letters and backup passkeys | Working | Browser tests on the live site. Not tried on real devices yet |
| Email reminders | Working | A real reminder arrived after a check started by hand. The daily check hasn't been seen running by itself |
| Email when a claim starts | Live | Tested with a stand-in for the email provider. Not yet seen in a real inbox |
| Activity monitor, which would count the owner's other transactions | Not running | The contract supports one, with contract tests only |
| USDC from other chains | Not built | |
| Security audit | None | |

### Not ready for real money

It would first need an independent audit, separate keys for each job the server does, stronger rate
limits, and a test of claims after months of silence. Testnet itself is wiped a few times a year, which
deletes every plan. The full list is in the [threat model](docs/THREAT_MODEL.md#limits-of-this-version).

### What's next

None of this is built yet.

- **Quantum-resistant signers.** A plan may need to stay safe for decades, so owners and beneficiaries should be able
  to add a signer that a quantum computer can't break. Stellar now supports these on contract accounts.
- **Cash for the beneficiary.** A ramp would let them turn USDC into local money without learning about crypto. We
  haven't chosen a provider or checked which countries each one covers.
- **An independent audit**, before any real money.

## Code map

| Folder | What is in it |
|---|---|
| [`contracts/inheritance-policy`](contracts/inheritance-policy) | The contract that decides when a beneficiary can receive money |
| [`apps/web`](apps/web) | The Next.js app and its server: relayer, invites, letters and reminders |
| [`services/supabase`](services/supabase) | The database tables |
| [`e2e`](e2e) | The scripted testnet run. It expects local tools and keys, and has only been run on Windows |
| [`video`](video) | The source of [the film](https://youtu.be/i8VsH6h7T7o), which uses recordings of the live site |
| [`docs`](docs) | [Threat model](docs/THREAT_MODEL.md), [decisions](docs/DECISIONS.md), [status](docs/STATUS.md) and evidence |

Read these first: [`lib.rs`](contracts/inheritance-policy/src/lib.rs), [`chain.ts`](apps/web/src/lib/chain.ts),
[`passkey.ts`](apps/web/src/lib/passkey.ts), [`relay-guard.ts`](apps/web/src/lib/server/relay-guard.ts) and
[`claim.spec.ts`](apps/web/tests/e2e/claim.spec.ts).

## Code we did not write

The smart account and WebAuthn verifier come from
[OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts). We also use
`soroban-sdk` and `@stellar/stellar-sdk`. The web app uses Next.js, React and
three.js, which draws the metal cards. The typefaces are Manrope and Marcellus. The film has
[its own list](video/README.md#not-ours).

## Licence

[MIT](LICENSE).
