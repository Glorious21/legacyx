import { expect, test } from "@playwright/test";
import {
  addTestMoney, button, done, invite, openMyPage, openOwner, openPot, person, picture, potButton, press, stage, startDemoPlan, startQuickPlan,
} from "./people";

test("with a lawyer: the heir receives the money without paying a fee", async ({ browser }) => {
  const owner = await openOwner(browser);
  await addTestMoney(owner);
  await expect(owner.getByTestId("balance")).toHaveText(/^1\.00 /);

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

  await button(heir, /^Receive 1\.00/).click();
  await expect(heir.getByRole("heading", { name: /You received 1\.00/ })).toBeInViewport();
  await done(heir, "The money is in your account.");
  await picture(heir, "heir-received");

  // The money is really theirs: they can send it on from the same page.
  await heir.getByText("Send money", { exact: true }).click();
  await heir.getByLabel("Send to").fill(new URL(heir.url()).pathname.split("/")[2]!);
  await heir.getByLabel("Amount").fill("0.25");
  await button(heir, "Send").click();
  await done(heir, "Sent 0.25");
  await expect(heir.getByTestId("balance")).toHaveText(/^0\.75 /);

  // Someone who lost their link needs only the passkey, and nothing saved in the browser.
  await lawyer.evaluate(() => localStorage.clear());
  await lawyer.goto("/find");
  await button(lawyer, "Use a passkey I already have").click();
  await lawyer.getByRole("link", { name: /You’re the lawyer/ }).click();
  await expect(lawyer.getByRole("heading", { name: "You’ve confirmed" })).toBeVisible();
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
  await addTestMoney(owner);
  const heir = await invite(browser, owner, "heir", "Ngozi");
  await startDemoPlan(owner);
  await openMyPage(heir);

  const heirAccount = await heir.evaluate(() =>
    (JSON.parse(localStorage.getItem("legacyx.heir")!) as { account: string }).account);
  await owner.getByText("Send money", { exact: true }).click();
  await owner.getByLabel("Send to").fill(heirAccount);
  await owner.getByLabel("Amount").fill("0.25");
  await button(owner, "Send").click();
  await done(owner, "Sent 0.25");
  await expect(owner.getByTestId("balance")).toHaveText(/^0\.75 /);
  // The card in the wallet agrees, without waiting for its regular refresh.
  await expect(potButton(owner, "Main fund")).toContainText("0.75", { timeout: 12_000 });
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

test("each pot has its own money, heir and claim", async ({ browser }) => {
  const owner = await openOwner(browser);
  await addTestMoney(owner);
  await expect(owner.getByTestId("balance")).toHaveText(/^1\.00 /);
  const spouse = await invite(browser, owner, "heir", "Ada");
  await startDemoPlan(owner);
  await openMyPage(spouse);

  await owner.getByLabel("Name this fund").fill("School fees");
  await button(owner, "Make this fund").click();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
  await expect(owner.getByTestId("balance")).toHaveText(/^0\.00 /);
  const child = await invite(browser, owner, "heir", "Tobi");

  // Move part of the main pot across, then start the new pot's plan.
  await openPot(owner, "Main fund");
  await owner.getByText("Send money", { exact: true }).click();
  await button(owner, "To School fees").click();
  await owner.getByLabel("Amount").fill("0.4");
  await button(owner, "Send").click();
  await done(owner, "Sent 0.40");
  await openPot(owner, "School fees");
  await expect(owner.getByTestId("balance")).toHaveText(/^0\.40 /);
  await startQuickPlan(owner, "School fees");
  await openMyPage(child);

  await button(child, "Start the claim").click();
  await done(child, "The claim has started.");
  await expect(potButton(owner, "School fees")).toContainText("Someone started a claim");
  await picture(owner, "pots");
  // The link in a claim email opens the pot being claimed, not the main one.
  const claimed = new URL(child.url()).pathname.split("/")[2]!;
  await owner.goto("/");
  await owner.goto(`/plan#${claimed}`);
  await expect(potButton(owner, "School fees")).toHaveAttribute("aria-current", "true");
  await stage(owner, "waiting");
  await button(child, /^Receive 0\.40/).click();
  await done(child, "The money is in your account.");
  await openPot(owner, "Main fund");
  await expect(owner.getByTestId("balance")).toHaveText(/^0\.60 /);

  // Tobi's passkey is no use on the other pot.
  await child.goto(spouse.url());
  await expect(child.getByText("isn’t the one in this plan")).toBeVisible();
  await expect(button(child, /Receive/)).toHaveCount(0);

  // A new device finds every pot from the passkey alone.
  await button(owner, "Sign out on this device").click();
  await button(owner, "Use a passkey I already have").click();
  await expect(potButton(owner, "Main fund")).toBeVisible();
  await expect(potButton(owner, "School fees")).toBeVisible();
});

test("the letter opens for the heir once the money has moved", async ({ browser }) => {
  const owner = await openOwner(browser);
  await addTestMoney(owner);
  const heir = await invite(browser, owner, "heir", "Ada");
  await startQuickPlan(owner);

  const letter = owner.getByRole("textbox", { name: "Your letter" });
  const available = await letter.waitFor({ timeout: 15_000 }).then(() => true, () => false);
  test.skip(!available, "this server has no letter storage");
  const words = "Dear Ada,\nThe house papers are with Mr Bello.";
  await letter.fill("A first try");
  await button(owner, "Save my letter").click();
  await expect(owner.getByText("Your letter is saved.")).toBeVisible();
  await expect(letter).toHaveCount(0);
  await button(owner, "Read or change my letter").click();
  await expect(letter).toHaveValue("A first try");
  await letter.fill(words);
  await button(owner, "Save my letter").click();
  await expect(letter).toHaveCount(0);

  await openMyPage(heir);
  await button(heir, "Start the claim").click();
  await done(heir, "The claim has started.");
  await expect(button(heir, /^Receive 1\.00/)).toBeVisible({ timeout: 100_000 });
  await expect(heir.getByText("There’s a letter for you")).toHaveCount(0);
  await button(heir, /^Receive 1\.00/).click();
  await done(heir, "The money is in your account.");
  await button(heir, "Open the letter").click();
  await expect(heir.getByTestId("letter")).toHaveText(words, { useInnerText: true });
  await picture(heir, "letter");

  // It's still there after a reload, with nothing left to receive and no record in this browser.
  await heir.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("legacyx.claim.")) localStorage.removeItem(key);
  });
  await heir.reload();
  await button(heir, "Open the letter").click();
  await expect(heir.getByTestId("letter")).toContainText("Mr Bello");

  // Stopping the plan deletes the letter, which also tidies up after this test.
  await button(owner, "Stop the plan").click();
  await button(owner, "Yes, stop the plan").click();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
});

test("a backup passkey opens every pot without the first device", async ({ browser }) => {
  test.setTimeout(480_000);
  const owner = await openOwner(browser);
  await addTestMoney(owner);
  await expect(owner.getByTestId("balance")).toHaveText(/^1\.00 /);
  const heir = await invite(browser, owner, "heir", "Ada");
  await startDemoPlan(owner);
  await openMyPage(heir);
  await owner.getByLabel("Name this fund").fill("School fees");
  await button(owner, "Make this fund").click();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
  await expect(potButton(owner, "School fees")).toBeVisible();

  await button(owner, "Add a backup passkey").click();
  const link = await owner.getByLabel("Open this link on your other device").inputValue();
  const backup = await person(browser);
  await backup.goto(link);
  await press(backup, "Save a passkey here", backup.getByTestId("backup-code"));
  const code = await backup.getByTestId("backup-code").innerText();
  await expect(owner.getByTestId("backup-code")).toHaveText(code);
  await picture(owner, "backup-code");
  await button(owner, "It’s my device and the codes match").click();
  await done(owner, "Your backup passkey is ready.");
  await expect(owner.getByText("Backup 1")).toBeVisible();

  // From here the first device plays no part.
  await backup.getByRole("link", { name: "Open my account" }).click();
  await button(backup, "Use a passkey I already have").click();
  await expect(potButton(backup, "Main fund")).toBeVisible();
  await expect(potButton(backup, "Fund 2")).toBeVisible();
  await button(backup, "I’m still here").click();
  await done(backup, "Checked in.");
  await backup.getByText("Send money", { exact: true }).click();
  await button(backup, "To Fund 2").click();
  await backup.getByLabel("Amount").fill("0.25");
  await button(backup, "Send").click();
  await done(backup, "Sent 0.25");
  await openPot(backup, "Fund 2");
  await expect(backup.getByTestId("balance")).toHaveText(/^0\.25 /);
  await picture(backup, "backup-device");
  await openPot(backup, "Main fund");

  // The first passkey still works alone, and can take the backup away.
  await openPot(owner, "Main fund");
  await button(owner, "I’m still here").click();
  await done(owner, "Checked in.");
  await button(owner, "Remove this backup").click();
  await button(owner, "Yes, remove this backup").click();
  await expect(owner.getByText("That backup passkey no longer works.")).toBeVisible();
  await button(backup, "I’m still here").click();
  await expect(backup.getByText("This backup passkey doesn't open this fund, or it was removed.")).toBeVisible();

  // The heir's claim is unaffected by any of it.
  await button(heir, "Start the claim").click({ timeout: 100_000 });
  await done(heir, "The claim has started.");
  await button(heir, /^Receive 0\.75/).click({ timeout: 100_000 });
  await done(heir, "The money is in your account.");
});

test("an owner splits an income between funds before making any plan", async ({ browser }) => {
  const owner = await person(browser);
  await owner.goto("/money");
  const planner = owner.getByTestId("budget");
  await press(owner, "Create my account", planner);
  await addTestMoney(owner);
  await expect(planner.getByText("which has 1.00")).toBeVisible({ timeout: 12_000 });

  // Choosing a fund only drafts it. A second tap takes it back.
  const quick = (name: string) => planner.getByRole("group", { name: "Quick funds" }).getByRole("button", { name });
  for (const name of ["Rent", "Food", "Savings"]) await quick(name).click();
  await quick("Savings").click();
  await expect(quick("Savings")).toHaveAttribute("aria-pressed", "false");
  await expect(planner.getByText("Not made yet")).toHaveCount(2);

  await planner.getByLabel("Your salary or income").fill("1");
  const share = planner.getByLabel("Rent: percent of your income");
  await share.fill("140");
  await expect(planner.getByText("Use whole percentages from 0 to 100.")).toBeVisible();
  await expect(button(owner, "Make these 2 funds")).toBeDisabled();
  await share.fill("35");
  await button(owner, "More for Rent").click();
  await button(owner, "More for Food").click();
  await expect(planner.getByText(/55% · 0\.55/)).toBeVisible();
  await expect(button(owner, /^Move /)).toHaveCount(0);
  await picture(owner, "money-draft");

  await press(owner, "Make these 2 funds", planner.getByText("Your funds are ready."));
  await expect(planner.getByText("Not made yet")).toHaveCount(0);
  await button(owner, /^Move 0\.40/).click();
  await done(owner, /Moved 0\.40 .* into Rent/);
  await expect(planner.getByText(/^Has 0\.40/)).toBeVisible();
  await picture(owner, "budget");
  await owner.setViewportSize({ width: 1280, height: 900 });
  await picture(owner, "budget-wide");

  // A reload remembers the move, so the same income can't be moved twice by mistake.
  await owner.reload();
  await expect(planner.getByText(/^Moved 0\.40/)).toBeVisible();
  await expect(button(owner, /^Move 0\.40/)).toHaveCount(0);
  await button(owner, "Plan your next income").click();
  await expect(share).toHaveValue("40");
  await expect(planner.getByLabel("Your salary or income")).toHaveValue("");

  // The new fund's link opens it, ready for a beneficiary.
  await owner.getByRole("link", { name: "Choose who receives Rent" }).click();
  await expect(potButton(owner, "Rent")).toHaveAttribute("aria-current", "true");
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
});
