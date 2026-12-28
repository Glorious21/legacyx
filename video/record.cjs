// node record.cjs   films the live site with throwaway passkeys and testnet money, into footage/<shot>/
const { chromium } = require("playwright-core"), fs = require("fs"), path = require("path");
const SITE = process.env.SITE || "https://legacyx.lifestyle", OUT = path.join(__dirname, "footage");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One person: a separate browser with its own virtual passkey device. */
async function person(width, height, scale) {
  // Screencasts ignore an emulated scale, so the browser itself runs at it. Its window is a little larger than the page.
  const browser = await chromium.launch({ channel: "msedge", headless: true, args: [`--force-device-scale-factor=${scale}`, `--window-size=${width + 24},${height + 92}`, "--hide-scrollbars"] });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  page.setDefaultTimeout(150_000);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  ({ width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))); console.log("page", width, height);
  let shot = null;
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    if (!shot) return;
    const file = `${String(shot.frames.length).padStart(5, "0")}.jpg`;
    shot.frames.push([metadata.timestamp, file]);
    fs.writeFileSync(path.join(shot.dir, file), Buffer.from(data, "base64"));
  });
  const note = async (name, target) => {
    const box = target && await target.boundingBox();
    shot?.events.push({ t: Date.now() / 1000, name, box, scroll: await page.evaluate(() => scrollY) });
  };
  return {
    page, note, close: () => browser.close(),
    async start(name) {
      const dir = path.join(OUT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      shot = { dir, frames: [], events: [], width, height, scale };
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * scale, maxHeight: height * scale, everyNthFrame: 1 });
      await sleep(500);
    },
    async stop() {
      await sleep(900); await cdp.send("Page.stopScreencast");
      const { dir, ...log } = shot; shot = null;
      fs.writeFileSync(path.join(dir, "log.json"), JSON.stringify(log)); console.log(path.basename(dir), log.frames.length, "frames", log.events.map((e) => e.name).join(", "));
    },
    async press(target, name) { await target.scrollIntoViewIfNeeded(); await note(name, target); await target.click(); },
  };
}

(async () => {
  const owner = await person(1280, 860, 2), o = owner.page, b = (page, name) => page.getByRole("button", { name });
  await o.goto(SITE + "/money");
  await b(o, "Create my account").click();
  const planner = o.getByTestId("budget"); await planner.waitFor();
  await b(o, /to try this out/).click(); await o.getByText("Test money added.").waitFor();
  await planner.getByText(/which has 1\.00/).waitFor();
  await o.evaluate(() => scrollTo(0, 0)); await sleep(800);

  await owner.start("plan-money");
  const income = o.getByLabel("Your salary or income"); await owner.note("income", income); await income.click(); await income.pressSequentially("1", { delay: 120 }); await sleep(700);
  const quick = (name) => planner.getByRole("group", { name: "Quick funds" }).getByRole("button", { name });
  await o.mouse.wheel(0, 260); await sleep(600);
  await owner.press(quick("Rent"), "tile-rent"); await sleep(450);
  await owner.press(quick("Savings"), "tile-savings"); await sleep(450);
  const other = o.getByLabel("Something else");
  for (const name of ["Investments", "Ada"]) {
    await owner.note(`type-${name}`, other); await other.click(); await other.pressSequentially(name, { delay: name === "Ada" ? 130 : 70 });
    await owner.press(b(o, "Add it"), `add-${name}`); await sleep(600);
  }
  await o.mouse.wheel(0, 520); await sleep(700);
  for (const [name, taps] of [["Rent", 7], ["Savings", 5], ["Investments", 3], ["Ada", 4]]) for (let i = 0; i < taps; i++) { await owner.press(b(o, `More for ${name}`), `more-${name}`); await sleep(110); }
  await sleep(900);
  await owner.press(b(o, "Make these 4 funds"), "make"); await o.getByText("Your funds are ready.").waitFor(); await owner.note("made");
  await sleep(2500);
  for (const [name, value] of [["Rent", "0\\.35"], ["Savings", "0\\.25"], ["Investments", "0\\.15"], ["Ada", "0\\.20"]]) {
    await owner.press(b(o, new RegExp(`^Move ${value}`)), `move-${name}`);
    await o.getByText(new RegExp(`Moved ${value} .* into ${name}`)).waitFor(); await owner.note(`moved-${name}`); await sleep(900);
  }
  await owner.stop();

  await o.getByRole("link", { name: "Choose who receives Ada" }).click();
  const name = o.getByLabel("Your beneficiary’s name"); await name.waitFor(); await sleep(1500);
  await owner.start("name-ada");
  await owner.note("name", name); await name.click(); await name.pressSequentially("Ada", { delay: 140 }); await sleep(300);
  await owner.press(b(o, "Make an invite link"), "invite");
  const link = await o.getByLabel("Send this link to Ada").inputValue(); await sleep(900);
  const ada = await person(480, 900, 2), a = ada.page;
  await a.goto(link); await b(a, "Accept with a passkey").waitFor(); await sleep(800);
  await ada.start("ada-accepts");
  await ada.press(b(a, "Accept with a passkey"), "accept"); await a.getByTestId("code").waitFor(); await ada.note("code", a.getByTestId("code"));
  await o.getByTestId("code").waitFor(); await owner.note("code", o.getByTestId("code")); await sleep(1500);
  await ada.stop();
  await owner.press(b(o, "The codes match"), "match"); await o.getByText("Ada is confirmed.").waitFor(); await sleep(600);
  await o.getByLabel(/Demo timing/).check(); await sleep(400);
  await owner.press(b(o, "Start the plan"), "start"); await o.locator('[data-testid="stage"][data-stage="active"]').waitFor(); await owner.note("active");
  await o.evaluate(() => scrollTo({ top: 0, behavior: "smooth" })); await sleep(3500);
  await owner.stop();

  await a.getByRole("link", { name: "Open my page" }).click(); await a.getByTestId("stage").waitFor();
  await owner.start("check-in");
  await sleep(1500); await owner.press(b(o, "I’m still here"), "check-in"); await o.getByText("Checked in. The clock").waitFor(); await owner.note("checked-in"); await sleep(3500);
  await owner.stop();

  // First claim: the owner is still there, and cancels it.
  await a.evaluate(() => scrollTo(0, 0));
  const start = b(a, "Start the claim"); await start.waitFor();
  await ada.start("first-claim");
  await ada.note("can-start", start); await sleep(1200); await ada.press(start, "start-claim"); await a.getByText("The claim has started.").waitFor(); await ada.note("started");
  await a.evaluate(() => scrollTo({ top: 0, behavior: "smooth" })); await sleep(1500);
  await ada.stop();
  await o.evaluate(() => scrollTo(0, 0)); await o.locator('[data-testid="stage"][data-stage="waiting"]').waitFor();
  await owner.start("cancel");
  await sleep(1800); await owner.press(b(o, "I’m still here"), "cancel"); await o.locator('[data-testid="stage"][data-stage="active"]').waitFor(); await owner.note("cancelled"); await sleep(3500);
  await owner.stop();

  // Second claim: nobody stops it.
  await a.locator('[data-testid="stage"][data-stage="active"]').waitFor(); await a.evaluate(() => scrollTo(0, 0));
  await start.waitFor();
  await ada.start("ada-claims");
 await ada.note("can-start", start); await sleep(1200);
  await ada.press(start, "start-claim"); await a.getByText("The claim has started.").waitFor(); await ada.note("started");
  await a.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }));
  const receive = b(a, /^Receive 0\.20/); await receive.waitFor(); await ada.note("can-receive", receive); await sleep(1500);
  await ada.press(receive, "receive"); await a.getByText(/You received/).waitFor(); await ada.note("received"); await sleep(5000);
  const tx = await a.getByRole("status").getByRole("link").first().getAttribute("href");
  await ada.stop();
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ site: SITE, tx, when: new Date().toISOString() })); console.log(tx);
  await Promise.all([owner.close(), ada.close()]);
})().catch((e) => { console.error(e); process.exit(1); });
