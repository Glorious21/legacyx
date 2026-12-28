import { expect, test } from "@playwright/test";
import { addTestMoney, button, openOwner, person, press, savedPasskeySites } from "./people";

for (const width of [360, 768, 1280]) {
  test(`home fits a ${width}px screen and the example works`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // The cards are up: another fund comes to the front when it's asked for.
    const keys = page.getByRole("group", { name: "Bring a fund to the front" });
    await expect(keys.getByRole("button", { name: "Ada" })).toHaveAttribute("aria-pressed", "true");
    await expect(async () => {
      await keys.getByRole("button", { name: "Savings" }).click();
      await expect(keys.getByRole("button", { name: "Savings" })).toHaveAttribute("aria-pressed", "true", { timeout: 2_000 });
    }).toPass();
    await expect(page.getByRole("link", { name: "See the contract" })).toHaveAttribute("href", /contract\/CDGAW4FC/);
    await expect(page.getByRole("link", { name: "See a test claim" })).toHaveAttribute("href", /testnet\/tx\/[0-9a-f]{64}$/);
    await page.getByRole("slider").fill("95");
    await expect(page.getByText("Your lawyer can now confirm")).toBeVisible();
    await page.getByRole("slider").fill("110");
    await expect(page.getByText("20 days left to stop it")).toBeVisible();
    await button(page, "I’m still here").click();
    await expect(page.getByText("You checked in today")).toBeVisible();
    await page.screenshot({ path: `test-results/home-${width}.png`, fullPage: true });
  });
}

test("a new owner opens an account and adds test money", async ({ browser }) => {
  const owner = await openOwner(browser);
  expect(new Set(savedPasskeySites(owner))).toEqual(new Set([new URL(owner.url()).hostname]));
  await addTestMoney(owner);
  await expect(owner.getByTestId("balance")).toHaveText(/^1\.00 /);
});

test("the owner chooses their own times, or the demo's", async ({ browser }) => {
  const owner = await openOwner(browser);
  await owner.getByLabel("A lawyer must confirm").check();
  const times = [[/How often will you check in/, "365"], [/to stop a claim/, "7"], [/lawyer never answers/, "90"]] as const;
  for (const [label, days] of times) await owner.getByLabel(label).selectOption(days);
  await owner.reload();
  for (const [label, days] of times) await expect(owner.getByLabel(label)).toHaveValue(days);
  await owner.getByLabel(/Demo timing/).check();
  await expect(owner.getByText("untick demo timing")).toBeVisible();
  await expect(owner.getByRole("combobox")).toHaveCount(0);
  await owner.getByLabel(/Demo timing/).uncheck();
  for (const [label, days] of times) await expect(owner.getByLabel(label)).toHaveValue(days);
});

test("a mistyped lock date is refused", async ({ browser }) => {
  const owner = await openOwner(browser);
  const date = owner.getByLabel(/Lock until a date/);
  await date.fill("2999-01-01");
  await expect(owner.getByText("Check the year.")).toBeVisible();
  await date.fill("2001-01-01");
  await expect(owner.getByText("Choose a date after today")).toBeVisible();
  await date.fill("");
  await expect(owner.getByText("Choose a date after today")).toHaveCount(0);
});

test("a passkey with no plans, and a link for another account, say so", async ({ browser }) => {
  const owner = await openOwner(browser);
  await owner.goto("/find");
  await button(owner, "Use a passkey I already have").click();
  await expect(owner.getByText("No plan uses this passkey.")).toBeVisible();
  await owner.goto("/plan#CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM");
  await expect(owner.getByText("is for a different account")).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
});

test("a used invite gives a second person nothing", async ({ browser }) => {
  const owner = await openOwner(browser);
  await owner.getByLabel("Your beneficiary’s name").fill("Ada");
  await button(owner, "Make an invite link").click();
  const link = await owner.getByLabel("Send this link to Ada").inputValue();

  const thief = await person(browser);
  await thief.goto(link);
  await press(thief, "Accept with a passkey", thief.getByTestId("code"));

  const ada = await person(browser);
  await ada.goto(link);
  await expect(ada.getByRole("heading", { name: "This invite has been used" })).toBeVisible();

  await button(owner, "They’re different").click();
  await expect(button(owner, "Start the plan")).toBeDisabled();
  await expect(button(owner, "Make an invite link")).toBeVisible();
});

test("the relay won't spend its own money", async ({ request }) => {
  const { Address, Operation, nativeToScVal, Asset, Networks } = await import("@stellar/stellar-sdk");
  const relayer = "GDORROGTWSVH66NGDMJHNXS5IXKWATD4PWOK6X6SBPM4REW6NHUM2FNL";
  const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
  const answers: unknown[] = [];
  for (const asset of [Asset.native(), usdc]) {
    const op = Operation.invokeContractFunction({
      contract: asset.contractId(Networks.TESTNET), function: "transfer",
      args: [new Address(relayer).toScVal(),
        new Address("CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM").toScVal(),
        nativeToScVal(1n, { type: "i128" })],
    });
    if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
    const response = await request.post("/api/relay", {
      data: { func: op.body.invokeHostFunctionOp.hostFunction.toXdr("base64"), auth: [] },
    });
    expect(response.status()).toBe(400);
    answers.push(await response.json());
  }
  // The site's own token gets as far as the signature check. The other one isn't paid for at all.
  expect(answers).toContainEqual({ error: "This call is missing a signature." });
  expect(answers).toContainEqual({ error: "This call can't be sponsored." });
});

test("broken links explain themselves", async ({ page }) => {
  await page.goto("/invite#wrong");
  await expect(page.getByText("This invite link isn't valid.")).toBeVisible();
  await page.goto("/heir/nonsense/1");
  await expect(page.getByRole("heading", { name: "This address is incomplete" })).toBeVisible();
  expect((await page.goto("/plan;"))?.status()).toBe(404);
  await page.getByRole("link", { name: "Go to my plan" }).click();
  await expect(page.getByRole("heading", { name: "Open your account" })).toBeVisible();
});
