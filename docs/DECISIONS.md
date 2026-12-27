# Decisions

- **Own passkey code instead of `smart-account-kit`.** The testnet script had already proven
  the signing format. Reusing it kept one code path and avoided extra dependencies. The accounts
  are the same OpenZeppelin contracts.
- **The account address comes from the passkey.** The salt is the hash of the credential id, so
  someone on a new device finds their account from the passkey alone. It also depends on the
  relayer's public key, which must not change once people have accounts.
- **Our own relayer for now.** It is a testnet account that sends one transaction at a time, so
  people queue behind each other. OpenZeppelin Channels would remove that limit.
- **Invites sit behind a small interface.** A local file is used in development and Supabase
  elsewhere. The Supabase version has not been run against a real project.
- **The token is configuration.** It is testnet XLM until test USDC is available.
- **Changing the heir means stopping the plan and making a new one.** The policy reads the heir
  from the account rule, so the two can never disagree.
