# Decisions

- **Own passkey code instead of `smart-account-kit`.** The testnet script had already proven
  the signing format. Reusing it kept one code path and avoided extra dependencies. The accounts
  are the same OpenZeppelin contracts.
- **The account address comes from the passkey.** The salt is the hash of the credential id, so
  someone on a new device finds their account from the passkey alone. It also depends on the
  relayer's public key, which must not change once people have accounts.
- **Our own relayer for now.** Stellar takes one waiting transaction per sending account, so the
  relayer sends through eight accounts derived from its secret. Testnet's faucet funds them. If two
  servers pick the same one, the losing transaction is sent again only once it can no longer land.
  Mainnet has no faucet, so this would need funded accounts or OpenZeppelin Channels.
- **Invites sit behind a small interface.** A local file is used in development and Supabase
  elsewhere.
- **Reminders run once a day**, the most Vercel's free plan allows. Demo plans last minutes, so the
  plan page has a "Run check now" button.
- **Reminder links are signed with a key made from the relayer's secret**, so there is no extra
  secret to store. Changing that secret would break links in emails already sent.
- **The backup address keeps its own passkeys.** Browsers don't let a site use another domain's
  passkeys, and accounts already made there would otherwise be lost.
- **The token is configuration.** The live site uses testnet USDC. Local builds use testnet XLM
  unless told otherwise, because it is free. New users get one test token, as USDC is scarce.
- **A backup passkey gets its own rule.** The account needs every signer on a rule without a policy, so
  a second key on the owner's rule would double the ways to be locked out. The backup passkey stores
  the account's address as its user id, so it can find the account without our server.
- **Pots belong to the first passkey.** Someone using a backup can use every pot it was added to, but
  can't make new ones.
- **Each pot is its own account.** The policy has no limit on how much an heir takes, so two heirs on
  one account would race for the whole balance. Pot numbers go into the account's salt, and pot 0
  keeps the original salt, so earlier accounts are unchanged. A passkey finds its pots in order.
- **Claim alerts go out when our relayer sends the claim.** A claim sent another way is noticed at
  the daily check. The alert runs after the claim is answered, so email can't hold up a claim.
- **Letters are encrypted by the server, not for the heir's key.** Passkeys can't decrypt, and a
  secret the heir must keep for years is easily lost. The cost is that the operator can read them.
- **Finding a plan needs no signature.** `/find` asks our server which plans invited an account. Stellar
  already shows everyone who a plan names, so a second passkey prompt would protect nothing. The page
  then checks every answer against Stellar.
- **We bid up to 0.2 XLM for a place in a ledger, and resend.** On 28 Dec 2026 testnet's ledgers were
  full and most bids were 0.1 XLM. Our low bids were dropped, and browser tests timed out. The relayer now
  bids more, sends a waiting transaction again every few seconds, and makes a new one only after the old
  one has expired and can't land. The network charges less than the bid when there is room.
- **Changing the heir means stopping the plan and making a new one.** The policy reads the heir
  from the account rule, so the two can never disagree.
- **Pushing to GitHub doesn't deploy.** The site is deployed from `apps/web` with the Vercel CLI after the
  tests pass. The `vercel.json` in the top folder turns off Vercel's own builds, which ran from the wrong
  folder and replaced the site with an empty one.
