import { StrKey } from "@stellar/stellar-sdk";
import { decodeFunctionData, encodeFunctionData, parseAbi } from "viem";
import { describe, expect, it } from "vitest";
import { BASE_USDC, burnArgs, FORWARDER, hookData, maxFeeFor, readMessage } from "@/lib/cctp";
import { toHex } from "@/lib/bytes";

const ACCOUNT = "CCS4JPBOOTLQH66E5ECJYUL2K2B35VOB2GPRKGGRE2SEZ4PMXAKNG7XK";
/** Worked out separately from the app's code, and the same as the forwarder's id on Stellar. */
const FORWARDER_HEX = "3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e";

/** Circle's published example, with only the types tidied: developers.circle.com/cctp/references/stellar */
function circlesHookData(recipient: string): string {
  const recipientBytes = Buffer.from(recipient, "utf8");
  const hook = Buffer.alloc(32 + recipientBytes.length);
  hook.writeUInt32BE(0, 24);
  hook.writeUInt32BE(recipientBytes.length, 28);
  recipientBytes.copy(hook, 32);
  return hook.toString("hex");
}

describe("a transfer from Base", () => {
  it("names the recipient exactly as Circle's example does", () => {
    expect(toHex(hookData(ACCOUNT))).toBe(circlesHookData(ACCOUNT));
    expect(toHex(hookData(ACCOUNT)).slice(0, 64)).toBe(`${"0".repeat(62)}38`);
  });

  it("goes to the forwarder, which alone may finish it", () => {
    const abi = parseAbi([
      "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
    ]);
    const data = encodeFunctionData({ abi, args: burnArgs(1_000_000n, ACCOUNT, 156n) });
    expect(decodeFunctionData({ abi, data }).args).toEqual([
      1_000_000n, 27, `0x${FORWARDER_HEX}`, BASE_USDC, `0x${FORWARDER_HEX}`, 156n, 1000, `0x${circlesHookData(ACCOUNT)}`,
    ]);
    expect(StrKey.encodeContract(Buffer.from(FORWARDER_HEX, "hex"))).toBe(FORWARDER);
  });

  it.each(["", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", ACCOUNT.slice(0, -1), ACCOUNT.toLowerCase()])(
    "is never made for a bad address: %s", (bad) => expect(() => burnArgs(1n, bad, 0n)).toThrow());

  it("allows Circle's fee plus a fifth, rounded up", () => {
    expect(maxFeeFor(1_000_000n, 1.3)).toBe(156n);
    expect(maxFeeFor(10_000n, 1.3)).toBe(2n);
    expect(maxFeeFor(1_000_000n, 0)).toBe(0n);
  });
});

describe("a message from Circle", () => {
  const word = (hex: string) => hex.padStart(64, "0");
  const u32 = (n: number) => n.toString(16).padStart(8, "0");
  const message = (change: Record<string, string> = {}) => {
    const field: Record<string, string> = {
      source: u32(6), destination: u32(27), caller: FORWARDER_HEX, token: word(BASE_USDC.slice(2)),
      recipient: FORWARDER_HEX, hook: circlesHookData(ACCOUNT), ...change,
    };
    return `0x${[
      u32(1), field.source, field.destination, "ab".repeat(32), word("1"), word("2"), field.caller, u32(1000), u32(1000),
      u32(1), field.token, field.recipient, word((1_000_000).toString(16)), word("3"), word("9c"), word("82"), word("0"), field.hook,
    ].join("")}`;
  };

  it("gives the account, the amount after the fee, and its number", () => {
    const { nonce, recipient, amount } = readMessage(message());
    expect({ nonce: toHex(nonce), recipient, amount }).toEqual({ nonce: "ab".repeat(32), recipient: ACCOUNT, amount: 999_870n });
  });

  it.each<[string, Record<string, string>]>([
    ["came from another network", { source: u32(0) }],
    ["is for another network", { destination: u32(0) }],
    ["someone else must finish", { caller: word("1") }],
    ["pays someone other than the forwarder", { recipient: word("1") }],
    ["is for another token", { token: word("1") }],
    ["names no account", { hook: "" }],
    ["names an ordinary wallet", { hook: circlesHookData("GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5") }],
  ])("is refused if it %s", (_name, change) => expect(() => readMessage(message(change))).toThrow(/wasn't made for LegacyX/));
});
