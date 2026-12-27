import { expect, type Browser, type Page } from "@playwright/test";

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

export async function openOwner(browser: Browser): Promise<Page> {
  const owner = await person(browser);
  await owner.goto("/plan");
  await button(owner, "Create my account").click();
  await expect(owner.getByRole("heading", { name: "Make your plan" })).toBeVisible();
  return owner;
}

/** The owner makes a link, the other person accepts, and both compare the code. */
export async function invite(browser: Browser, owner: Page, role: "heir" | "lawyer", name: string): Promise<Page> {
  await owner.getByLabel(`Your ${role}’s name`).fill(name);
  await button(owner, "Make an invite link").click();
  const link = await owner.getByLabel(`Send this link to ${name}`).inputValue();
  expect(new URL(link).origin).toBe(new URL(owner.url()).origin);
  const guest = await person(browser);
  await guest.goto(link);
  await button(guest, "Accept with a passkey").click();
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

/** Shorter than the page offers, so tests that must wait out the timers stay quick. */
export async function startQuickPlan(owner: Page): Promise<void> {
  await owner.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem("legacyx.draft")!) as object;
    const day = 86_400;
    localStorage.setItem("legacyx.draft", JSON.stringify({
      ...draft, silenceDays: 30 / day, challengeDays: 20 / day, fallbackDays: 300 / day,
    }));
  });
  await owner.reload();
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
