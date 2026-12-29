import { Asset, Networks } from "@stellar/stellar-sdk";

export const NETWORK = Networks.TESTNET;
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const POLICY = "CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM";
export const VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
export const ACCOUNT_WASM = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";

/** The site's main address, such as https://legacyx.lifestyle. Empty in local development. */
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "";

/** The part of the film's YouTube address after "v=". Empty shows no film. */
export const DEMO_VIDEO_ID: string = "i8VsH6h7T7o";
/** An heir receiving testnet USDC on the live site. Listed in docs/evidence/usdc-claim.json. */
export const EXAMPLE_CLAIM = "eab00266b9f24c59fb83d044f23b9dad0476709b330f0311a5e9774218ec8ad7";

export const RELAYER = process.env.NEXT_PUBLIC_RELAYER ?? "";
export const TOKEN = process.env.NEXT_PUBLIC_TOKEN || Asset.native().contractId(NETWORK);
export const TOKEN_LABEL = process.env.NEXT_PUBLIC_TOKEN_LABEL || "test XLM";
/** Both testnet XLM and testnet USDC use 7 decimals on Stellar. */
export const TOKEN_DECIMALS = 7;

/** The rule every new smart account starts with: its own passkey, no policy. */
export const OWNER_RULE = 0;

export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = (id: string) =>
  `https://stellar.expert/explorer/testnet/contract/${id}`;
