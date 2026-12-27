import { TOKEN_DECIMALS, TOKEN_LABEL } from "./config";

const UNITS: [number, string][] = [[86_400, "day"], [3_600, "hour"], [60, "minute"], [1, "second"]];

/** "2 days 3 hours": the two largest units, rounded down. */
export function duration(totalSeconds: number): string {
  let left = Math.max(0, Math.floor(totalSeconds));
  const parts: string[] = [];
  for (const [size, name] of UNITS) {
    const n = Math.floor(left / size);
    left -= n * size;
    if (n > 0) parts.push(`${n} ${name}${n === 1 ? "" : "s"}`);
    else if (parts.length > 0) break;
    if (parts.length === 2) break;
  }
  return parts.join(" ") || "0 seconds";
}

export const dateTime = (unix: number): string =>
  new Date(unix * 1000).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" });

export function amount(raw: bigint): string {
  const digits = raw.toString().padStart(TOKEN_DECIMALS + 1, "0");
  const whole = BigInt(digits.slice(0, -TOKEN_DECIMALS)).toLocaleString("en-GB");
  const fraction = digits.slice(-TOKEN_DECIMALS).replace(/0+$/, "").padEnd(2, "0");
  return `${whole}.${fraction} ${TOKEN_LABEL}`;
}

/** Null when the text isn't a positive amount the token can represent. */
export function parseAmount(text: string): bigint | null {
  const match = /^(\d{1,12})(?:\.(\d+))?$/.exec(text.trim());
  if (!match || (match[2] ?? "").length > TOKEN_DECIMALS) return null;
  const raw = BigInt(match[1]! + (match[2] ?? "").padEnd(TOKEN_DECIMALS, "0"));
  return raw > 0n ? raw : null;
}

export const shortAddress = (address: string): string => `${address.slice(0, 6)}…${address.slice(-6)}`;
