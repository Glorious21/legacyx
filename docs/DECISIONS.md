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
- **The backup address keeps its own passkeys.** Browsers don't let a site use another domain's
  passkeys, and accounts already made there would otherwise be lost.
- **The token is configuration.** It is testnet XLM until test USDC is available.
- **Changing the heir means stopping the plan and making a new one.** The policy reads the heir
  from the account rule, so the two can never disagree.
