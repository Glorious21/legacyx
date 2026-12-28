import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createWalletClient, http, publicActions, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { button, openOwner, picture } from "./people";

/** A JSON file with a funded Base Sepolia test key. The transfer test is skipped without one. */
const keyFile = process.env.BASE_TEST_KEY_FILE;

test("a page for an account that doesn't exist takes no money", async ({ page }) => {
  await page.goto("/bring/CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ");
  await expect(page.getByRole("heading", { name: "You can’t send money here" })).toBeVisible();
  await expect(button(page, "Connect my wallet")).toHaveCount(0);
});

test("USDC moves from Base into the owner's account", async ({ browser }) => {
  test.skip(!keyFile, "needs BASE_TEST_KEY_FILE");
  test.setTimeout(600_000);
  const { key } = JSON.parse(readFileSync(keyFile!, "utf8")) as { key: Hex };
  const signer = createWalletClient({
    account: privateKeyToAccount(key), chain: baseSepolia, transport: http("https://sepolia.base.org"),
  }).extend(publicActions);

  const owner = await openOwner(browser);
  // Stands in for a browser wallet. The key stays out here, and the page only sees results.
  await owner.exposeFunction("walletCall", async (method: string, params: unknown[]) => {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [signer.account.address];
    if (method === "eth_chainId") return "0x14a34";
    if (method === "eth_sendTransaction") {
      const { to, data } = params[0] as { to: Hex; data: Hex };
      return signer.sendTransaction({ to, data });
    }
    return signer.request({ method, params } as never);
  });
  await owner.addInitScript(() => {
    const call = (window as unknown as { walletCall: (method: string, params: unknown[]) => Promise<unknown> }).walletCall;
    Object.assign(window, {
      ethereum: { request: ({ method, params = [] }: { method: string; params?: unknown[] }) => call(method, params) },
    });
  });

  await owner.getByRole("link", { name: "Bring USDC from Base" }).click();
  await owner.reload();
  await button(owner, "Connect my wallet").click();
  await expect(owner.getByTestId("base-balance")).toContainText("USDC");
  await owner.getByLabel("Amount").fill("1");
  await picture(owner, "bring");
  await button(owner, "Send to my LegacyX account").click();
  const burn = owner.getByTestId("burn");
  await expect(burn.or(owner.getByRole("alert").filter({ hasText: /\S/ })).first()).toBeVisible({ timeout: 120_000 });
  console.log("burn on Base", await burn.innerText());

  // Closing the page part-way must not lose the transfer.
  await owner.reload();
  await expect(burn.or(owner.getByText("arrived.")).first()).toBeVisible();
  const arrived = owner.getByRole("status").filter({ hasText: "arrived." });
  await expect(arrived).toBeVisible({ timeout: 400_000 });
  console.log(await arrived.innerText(), await arrived.getByRole("link").getAttribute("href", { timeout: 5_000 }).catch(() => "no link"));
  await owner.getByRole("link", { name: "Back to my plan" }).click();
  await expect(owner.getByTestId("balance")).toHaveText(/^0\.99\d* /);
  await picture(owner, "bring-arrived");
});
