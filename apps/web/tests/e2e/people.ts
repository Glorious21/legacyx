import { expect, type Browser, type Locator, type Page } from "@playwright/test";

const passkeySites = new WeakMap<Page, string[]>();
/** The domains of the passkeys saved on this person's device. */
export const savedPasskeySites = (page: Page): string[] => passkeySites.get(page) ?? [];

/** A separate browser with its own passkey device, standing in for one person's phone. */
export async function person(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const sites: string[] = [];
  passkeySites.set(page, sites);
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) throw new Error(message.text());
  });
  cdp.on("WebAuthn.credentialAdded", ({ credential }) => sites.push(credential.rpId ?? ""));
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
      isUserVerified: true, automaticPresenceSimulation: true,
    },
  });
  return page;
}

export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
export const stage = (page: Page, name: string) =>
  expect(page.getByTestId("stage")).toHaveAttribute("data-stage", name, { timeout: 100_000 });

/**
 * Clicks, and if the site says there were too many requests, waits and tries again as it asks.
 * The whole suite comes from one address, so it can reach the site's per-minute limits.
 */
export async function press(page: Page, name: string | RegExp, result: Locator): Promise<void> {
  const limited = page.getByText("Too many requests.");
  for (let tries = 0; tries < 5; tries++) {
    await button(page, name).click();
    await expect(result.or(limited).first()).toBeVisible();
    if (await result.isVisible()) return;
    await page.waitForTimeout(20_000);
  }
  throw new Error("The site kept refusing with too many requests.");
}

export async function addTestMoney(owner: Page): Promise<void> {
  await press(owner, /to try this out/, owner.getByRole("status").filter({ hasText: "Test money added." }));
  await done(owner, "Test money added.");
}

export async function openOwner(browser: Browser): Promise<Page> {
  const owner = await person(browser);
  await owner.goto("/plan");
  await press(owner, "Create my account", owner.getByRole("heading", { name: "Make your plan" }));
  return owner;
}

/** The owner makes a link, the other person accepts, and both compare the code. */
export async function invite(browser: Browser, owner: Page, role: "heir" | "lawyer", name: string): Promise<Page> {
  await owner.getByLabel(`Your ${role === "heir" ? "beneficiary" : role}’s name`).fill(name);
  await button(owner, "Make an invite link").click();
  const link = await owner.getByLabel(`Send this link to ${name}`).inputValue();
  expect(new URL(link).origin).toBe(new URL(owner.url()).origin);
  const guest = await person(browser);
  await guest.goto(link);
  await press(guest, "Accept with a passkey", guest.getByTestId("code"));
  const code = await guest.getByTestId("code").innerText();
  await expect(owner.getByTestId("code")).toHaveText(code);
  await button(owner, "The codes match").click();
  await expect(owner.getByText(`${name} is confirmed.`)).toBeVisible();
  return guest;
}

/** Uses the demo timing a person would pick on screen. */
export async function startDemoPlan(owner: Page): Promise<void> {
  await owner.getByLabel(/Demo timing/).check();
  await button(owner, "Start the plan").click();
  await stage(owner, "active");
}

export const potButton = (owner: Page, name: string) =>
  owner.getByRole("navigation", { name: "Your funds" }).getByRole("button", { name });
export async function openPot(owner: Page, name: string): Promise<void> {
  // The front card covers most of the ones behind it, so press the strip that shows.
  await potButton(owner, name).click({ position: { x: 40, y: 24 } });
  await expect(potButton(owner, name)).toHaveAttribute("aria-current", "true");
}

/** Shorter than the page offers, so tests that must wait out the timers stay quick. */
export async function startQuickPlan(owner: Page, pot?: string): Promise<void> {
  await owner.evaluate(() => {
    const day = 86_400;
    for (const key of Object.keys(localStorage).filter((name) => name.startsWith("legacyx.draft"))) {
      const draft = JSON.parse(localStorage.getItem(key)!) as object;
      localStorage.setItem(key, JSON.stringify({
        ...draft, silenceDays: 30 / day, challengeDays: 20 / day, fallbackDays: 300 / day,
      }));
    }
  });
  await owner.reload();
  if (pot) await openPot(owner, pot);
  await button(owner, "Start the plan").click();
  await stage(owner, "active");
}

export async function openMyPage(guest: Page): Promise<void> {
  await guest.getByRole("link", { name: "Open my page" }).click();
  await expect(guest.getByTestId("stage")).toBeVisible();
}

/** Waits for a confirmed action and prints its transaction, so a run leaves evidence. */
export async function done(page: Page, text: string | RegExp): Promise<void> {
  const note = page.getByRole("status").filter({ hasText: text });
  await expect(note).toBeVisible();
  const href = await note.getByRole("link").getAttribute("href");
  console.log(`${String(text)} ${href?.split("/").pop()}`);
}

export const picture = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/${name}.png`, fullPage: true });
