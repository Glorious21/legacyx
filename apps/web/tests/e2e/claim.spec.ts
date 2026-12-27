import { expect, test } from "@playwright/test";
import {
  button, done, invite, openMyPage, openOwner, picture, stage, startDemoPlan, startQuickPlan,
} from "./people";

test("with a lawyer: the heir receives the money without paying a fee", async ({ browser }) => {
  const owner = await openOwner(browser);
  await button(owner, /to try this out/).click();
  await done(owner, "Test money added.");
  await expect(owner.getByTestId("balance")).toHaveText(/^10\.00 /);

  const heir = await invite(browser, owner, "heir", "Ada");
  await owner.getByLabel("A lawyer must confirm").check();
  const lawyer = await invite(browser, owner, "lawyer", "Mr Bello");
  await picture(owner, "setup");
  await startQuickPlan(owner);
  await done(owner, "Your plan has started.");

  await openMyPage(heir);
  await openMyPage(lawyer);
  await expect(button(heir, /Receive/)).toHaveCount(0);

  await stage(heir, "needs-lawyer");
  await expect(button(heir, "Start the claim")).toHaveCount(0);
  await lawyer.getByLabel(/good reason/).check();
  await picture(lawyer, "lawyer");
  await button(lawyer, "Confirm").click();
  await done(lawyer, "You confirmed.");

  await button(heir, "Start the claim").click();
  await done(heir, "The claim has started.");
  await stage(heir, "waiting");
  await expect(button(heir, /Receive/)).toHaveCount(0);
  await picture(heir, "heir-waiting");

  await button(heir, /^Receive 10\.00/).click();
  await expect(heir.getByRole("heading", { name: /You received 10\.00/ })).toBeVisible();
  await done(heir, "The money is in your account.");
  await picture(heir, "heir-received");
});

test("the owner cancels a claim by checking in", async ({ browser }) => {
  const owner = await openOwner(browser);
  const heir = await invite(browser, owner, "heir", "Tunde");
  await startQuickPlan(owner);
  await openMyPage(heir);

  await button(heir, "Start the claim").click();
  await done(heir, "The claim has started.");
  await stage(owner, "waiting");
  await button(owner, "I’m still here").click();
  await done(owner, "Checked in.");
  await stage(owner, "active");
  await stage(heir, "active");
});

test("the owner spends, signs in again, and stops the plan", async ({ browser }) => {
  const owner = await openOwner(browser);
  await button(owner, /to try this out/).click();
  await done(owner, "Test money added.");
  const heir = await invite(browser, owner, "heir", "Ngozi");
  await startDemoPlan(owner);
  await openMyPage(heir);

  const heirAccount = await heir.evaluate(() =>
    (JSON.parse(localStorage.getItem("legacyx.heir")!) as { account: string }).account);
  await owner.getByText("Send money", { exact: true }).click();
  await owner.getByLabel("Send to").fill(heirAccount);
  await owner.getByLabel("Amount").fill("2.5");
  await button(owner, "Send").click();
  await done(owner, "Sent 2.50");
  await expect(owner.getByTestId("balance")).toHaveText(/^7\.50 /);
  await picture(owner, "dashboard");
  await owner.setViewportSize({ width: 1280, height: 900 });
  await picture(owner, "dashboard-wide");

  // Signing in needs only the passkey: the account and plan are found from it.
  await button(owner, "Sign out on this device").click();
  await button(owner, "Use a passkey I already have").click();
  await expect(owner.getByTestId("stage")).toBeVisible();

  await button(owner, "Stop the plan").click();
  await button(owner, "Yes, stop the plan").click();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
  await expect(heir.getByText("This plan no longer exists")).toBeVisible();
});

test("the owner adds, replaces and removes a lawyer", async ({ browser }) => {
  const owner = await openOwner(browser);
  await invite(browser, owner, "heir", "Bisi");
  await startDemoPlan(owner);
  await expect(owner.getByRole("heading", { name: "No lawyer" })).toBeVisible();

  await button(owner, "Add a lawyer").click();
  const first = await invite(browser, owner, "lawyer", "Mrs Okafor");
  await button(owner, "Add this lawyer").click();
  await done(owner, "Your lawyer was added.");
  await expect(owner.getByRole("heading", { name: "Mrs Okafor" })).toBeVisible();
  await openMyPage(first);
  await expect(first.getByLabel(/good reason/)).toBeVisible();

  // Backing out must not lose the lawyer they already have.
  await button(owner, "Change lawyer").click();
  await button(owner, "Never mind").click();
  await expect(owner.getByRole("heading", { name: "Mrs Okafor" })).toBeVisible();

  await button(owner, "Change lawyer").click();
  const second = await invite(browser, owner, "lawyer", "Mr Danjuma");
  await button(owner, "Add this lawyer").click();
  await expect(owner.getByRole("heading", { name: "Mr Danjuma" })).toBeVisible();
  await openMyPage(second);
  await expect(second.getByLabel(/good reason/)).toBeVisible();
  await expect(first.getByText("isn’t the one in this plan")).toBeVisible();
  await expect(first.getByLabel(/good reason/)).toHaveCount(0);

  await button(owner, "Remove lawyer").click();
  await done(owner, "Your lawyer was removed.");
  await expect(owner.getByRole("heading", { name: "No lawyer" })).toBeVisible();
  await expect(second.getByText("This plan has no lawyer at the moment.")).toBeVisible();
});

test("the lock date holds after the waiting period ends", async ({ browser }) => {
  const owner = await openOwner(browser);
  const heir = await invite(browser, owner, "heir", "Kemi");
  const later = new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("en-CA");
  await owner.getByLabel(/Lock until a date/).fill(later);
  await startQuickPlan(owner);
  await openMyPage(heir);
  await expect(heir.getByText(/locked the money until/)).toBeVisible();

  await button(heir, "Start the claim").click();
  await done(heir, "The claim has started.");
  // The quick plan waits 20 seconds and the page runs 6 behind, so by now only the date is left.
  await heir.waitForTimeout(35_000);
  await stage(heir, "waiting");
  await expect(heir.getByText(/the money can move in \d+ days?/)).toBeVisible();
  await expect(button(heir, /Receive/)).toHaveCount(0);
});
