# Threat model

Testnet prototype. Nobody outside the project has reviewed or audited it.

| Threat | What stops it | What is left |
|---|---|---|
| Heir claims early | The policy contract checks silence, the lawyer, the waiting period and the date on every transfer | If the owner forgets to check in, a claim can start. Email reminders help only if the owner turns them on |
| Someone steals an invite link | The link works once. The owner adds a key only after both people compare a six-digit code | An owner who skips the comparison can add the wrong person |
| The LegacyX server is hostile | It never holds a key to anyone's account, and passkeys sign on the person's device | It could swap an invited key for one made to give the same six digits, or serve altered pages. It can also refuse to relay |
| Owner loses their passkey | Passkeys are usually backed up by the phone's own account | The owner can add a backup passkey on a second device, and either works alone. Without a backup, the heir's claim is the only way out |
| Someone gets the owner's backup device | They still have to unlock it. The owner can remove a backup | A backup can do everything the owner can. The first passkey itself can't be removed, even if that phone is stolen |
| Someone tricks the owner into adding their key | Both devices show a six-digit code, and the owner is told to continue only for their own device | An owner who confirms a stranger's code gives them the account |
| Heir loses their passkey | The owner can stop the plan and invite them again | After the owner has died, nobody can replace it |
| Hostile lawyer | They can only confirm. They can't move money or shorten a wait, and a check-in cancels the confirmation | A false confirmation lets a claim start once the silence has passed |
| Missing lawyer | After the fallback time a claim can start without them | |
| Hostile activity monitor | The contract caps how long it can postpone a claim, and it can't act during a claim | The app doesn't use a monitor yet |
| Relayer funds are drained | The relayer pays only for listed calls, rejects any that borrow its own authority, and caps the fee | Limits are held in memory per server. Test money can still be used up by many callers |
| Relayer is down | The contracts don't depend on it. Any funded Stellar account can submit the same signed call | The app has no screen for that |
| Reminder email fails | An email never changes a plan. A failed one is tried again the next day | The owner may hear late, or not at all, and must not rely on it |
| Someone redirects the owner's reminders | Setting an address needs the owner's passkey, used on this site, and a click in the new inbox | Anyone who can read a reminder email can use its link to stop reminders |
| One heir empties another heir's pot | Each pot is its own account, so a claim can only reach the money in that pot | The owner has to check in to every pot. Missing one lets a claim start on it |
| Someone reads the letter early | The server gives it only to the heir's passkey, and only after a transaction where our policy contract let that heir take money | See "Who can read a letter" |
| The letter is lost | Nothing | It is stored only in our database. Losing the database or the relayer's secret loses it. The money doesn't depend on it |
| Site address changes | Passkeys are tied to `legacyx.lifestyle` | Passkeys made at the earlier address, `legacyx-app.vercel.app`, work only there. Losing the domain would lock people out of the app |

## Who can read a letter

- **The owner**, at any time, with their passkey.
- **The heir**, with their passkey, after they receive that pot's money. An empty pot can't be
  claimed, so its letter stays closed.
- **Whoever runs LegacyX.** The server encrypts letters with a key made from the relayer's secret.
  Anyone with both that secret and the database can read every letter, before any claim. So can
  anyone who can change the code the server runs.
- **Not the database alone.** Supabase holds only the encrypted text. The lawyer, other heirs and
  the public can't read it either.

The contract knows nothing about letters, so "only after a claim" is our server's promise. Making
letters unreadable to us would mean the heir keeping a secret for years, and losing it would
destroy the letter.

## Public information

Anyone can see on Stellar that a plan exists, along with its accounts, balances, timings and
lock date. Names, including pot names, stay in the owner's browser. All of an owner's pots carry
the same public key, so anyone can tell they belong to one person. The invite store holds hashes of the link
secrets, public keys and account addresses, and no names, emails or birth dates. If the owner
turns on reminders, the server keeps their email address next to their plan's account, and
deletes it when they stop.

## Known dependency reports

`npm audit` flags two issues in `axios`, which `@stellar/stellar-sdk` pins (GHSA-6746-99mh-37fc and
GHSA-26pv-57r2-4g6r). The offered fix is an SDK downgrade that this app can't use. The app
calls one fixed RPC address and no address supplied by a user. Update when the SDK does.
