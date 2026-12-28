// Makes .env.local for a local demo: a new testnet account, funded by Stellar's free faucet.
// It never changes an .env.local that already exists.
import { existsSync, writeFileSync } from "node:fs";
import { Keypair } from "@stellar/stellar-sdk";

const file = new URL("../.env.local", import.meta.url);

if (existsSync(file)) {
  console.log("Using the .env.local that is already here.");
} else {
  const relayer = Keypair.random();
  const response = await fetch(`https://friendbot.stellar.org?addr=${relayer.publicKey()}`).catch(() => null);
  if (!response?.ok) {
    console.error("Stellar's testnet faucet didn't answer, so nothing was saved. Wait a minute and run this again.");
    process.exit(1);
  }
  writeFileSync(
    file,
    `# Testnet only. Made by scripts/setup.mjs. See .env.example for the optional settings.
RELAYER_SECRET=${relayer.secret()}
NEXT_PUBLIC_RELAYER=${relayer.publicKey()}
`,
    { flag: "wx", mode: 0o600 },
  );
  console.log(`Made .env.local with a funded testnet account: ${relayer.publicKey()}`);
}
