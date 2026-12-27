import { expect, test } from "@playwright/test";
import { button, done, openOwner, person, savedPasskeySites } from "./people";

for (const width of [360, 768, 1280]) {
  test(`home fits a ${width}px screen and the example works`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByRole("slider").fill("100");
    await expect(page.getByText("20 days left to stop it")).toBeVisible();
    await button(page, "I’m still here").click();
    await expect(page.getByText("You checked in today")).toBeVisible();
    await page.screenshot({ path: `test-results/home-${width}.png`, fullPage: true });
  });
}

test("a new owner opens an account and adds test money", async ({ browser }) => {
  const owner = await openOwner(browser);
  expect(savedPasskeySites(owner)).toEqual([new URL(owner.url()).hostname]);
  await button(owner, /to try this out/).click();
  await done(owner, "Test money added.");
  await expect(owner.getByTestId("balance")).toHaveText(/^10\.00 /);
});

test("a used invite gives a second person nothing", async ({ browser }) => {
  const owner = await openOwner(browser);
  await owner.getByLabel("Your heir’s name").fill("Ada");
  await button(owner, "Make an invite link").click();
  const link = await owner.getByLabel("Send this link to Ada").inputValue();

  const thief = await person(browser);
  await thief.goto(link);
  await button(thief, "Accept with a passkey").click();
  await expect(thief.getByTestId("code")).toBeVisible();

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
  const op = Operation.invokeContractFunction({
    contract: Asset.native().contractId(Networks.TESTNET), function: "transfer",
    args: [new Address(relayer).toScVal(),
      new Address("CDGAW4FCPHE5JIAWONDARBW6WZC643U6FN3WOZODS5FOJUMVJX4VMREM").toScVal(),
      nativeToScVal(1n, { type: "i128" })],
  });
  if (op.body.type !== "invokeHostFunction") throw new Error("unexpected");
  const response = await request.post("/api/relay", {
    data: { func: op.body.invokeHostFunctionOp.hostFunction.toXdr("base64"), auth: [] },
  });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: "This call is missing a signature." });
});

test("broken links explain themselves", async ({ page }) => {
  await page.goto("/invite#wrong");
  await expect(page.getByText("This invite link isn't valid.")).toBeVisible();
  await page.goto("/heir/nonsense/1");
  await expect(page.getByRole("heading", { name: "This address is incomplete" })).toBeVisible();
});
