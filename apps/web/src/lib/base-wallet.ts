import {
  createPublicClient, createWalletClient, custom, erc20Abi, parseAbi, type EIP1193Provider, UserRejectedRequestError,
  BaseError,
} from "viem";
import { baseSepolia } from "viem/chains";
import { BASE_DOMAIN, BASE_MESSENGER, BASE_USDC, burnArgs, CIRCLE_API, FAST, maxFeeFor, STELLAR_DOMAIN } from "./cctp";

type Address = `0x${string}`;
const messengerAbi = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

export const hasBaseWallet = (): boolean => "ethereum" in window;

function clients() {
  const provider = (window as { ethereum?: EIP1193Provider }).ethereum;
  if (!provider) throw new Error("No wallet found in this browser.");
  const options = { chain: baseSepolia, transport: custom(provider) };
  return { wallet: createWalletClient(options), reader: createPublicClient(options) };
}

/** Wallet errors are long and technical, so say the useful part in plain words. */
export function walletMessage(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((cause) => cause instanceof UserRejectedRequestError)) return "You cancelled in your wallet, so nothing was sent.";
    if (/insufficient funds|exceeds the balance/i.test(err.message)) {
      return "Your wallet needs a little test ETH on Base Sepolia to pay its network fee.";
    }
    return `Your wallet or Base refused this: ${err.shortMessage}`;
  }
  return err instanceof Error ? err.message : "Your wallet couldn't do that. Try again.";
}

export type BaseWallet = { address: Address; usdc: bigint };

const usdcOf = (address: Address) =>
  clients().reader.readContract({ address: BASE_USDC, abi: erc20Abi, functionName: "balanceOf", args: [address] });

export async function connect(): Promise<BaseWallet> {
  const { wallet } = clients();
  const [address] = await wallet.requestAddresses();
  if (!address) throw new Error("Your wallet didn't share an address.");
  if ((await wallet.getChainId()) !== baseSepolia.id) {
    try {
      await wallet.switchChain({ id: baseSepolia.id });
    } catch (err) {
      if (err instanceof BaseError && err.walk((cause) => cause instanceof UserRejectedRequestError)) throw err;
      await wallet.addChain({ chain: baseSepolia });
      await wallet.switchChain({ id: baseSepolia.id });
    }
  }
  return { address, usdc: await usdcOf(address) };
}

export async function currentMaxFee(amount: bigint): Promise<bigint> {
  const response = await fetch(`${CIRCLE_API}/burn/USDC/fees/${BASE_DOMAIN}/${STELLAR_DOMAIN}`);
  const fees = response.ok ? ((await response.json()) as { finalityThreshold: number; minimumFee: number }[]) : [];
  const fast = fees.find((fee) => fee.finalityThreshold === FAST);
  if (!fast) throw new Error("Circle isn't answering right now. Nothing was sent. Try again in a few minutes.");
  return maxFeeFor(amount, fast.minimumFee);
}

/** `onSent` gets the transaction the moment it exists, so it can be saved before anything can go wrong. */
export async function sendToStellar(
  from: Address, amount: bigint, recipient: string, maxFee: bigint,
  onStep: (step: "allow" | "send" | "confirm") => void, onSent: (hash: string) => void,
): Promise<void> {
  const { wallet, reader } = clients();
  if ((await wallet.getChainId()) !== baseSepolia.id) throw new Error("Switch your wallet to Base Sepolia, then try again.");
  const allowed = await reader.readContract({
    address: BASE_USDC, abi: erc20Abi, functionName: "allowance", args: [from, BASE_MESSENGER],
  });
  if (allowed < amount) {
    onStep("allow");
    const approval = await wallet.writeContract({
      account: from, address: BASE_USDC, abi: erc20Abi, functionName: "approve", args: [BASE_MESSENGER, amount],
    });
    const { status } = await reader.waitForTransactionReceipt({ hash: approval });
    if (status !== "success") throw new Error("Base refused the permission step. No money was moved.");
  }
  onStep("send");
  const hash = await wallet.writeContract({
    account: from, address: BASE_MESSENGER, abi: messengerAbi, functionName: "depositForBurnWithHook",
    args: burnArgs(amount, recipient, maxFee),
  });
  onSent(hash);
  onStep("confirm");
  const { status } = await reader.waitForTransactionReceipt({ hash });
  if (status !== "success") throw new Error("Base refused the transfer. Your USDC is still in your wallet.");
}
