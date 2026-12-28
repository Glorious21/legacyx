// node stills.cjs sheet.png 0.5 2 4 ...   contact sheet at those seconds; also writes cues.json for the sound
const { chromium } = require("playwright-core"), serve = require("./serve.cjs"), fs = require("fs"), { execFileSync } = require("child_process");
const [, , out, ...times] = process.argv;
(async () => {
  const server = await serve(), browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/film.html?clean`);
  await page.waitForFunction("window.READY", null, { timeout: 60000 });
  if (process.env.GPU) console.log(await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl"), e = g.getExtension("WEBGL_debug_renderer_info"); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  fs.rmSync("stills", { recursive: true, force: true }); fs.mkdirSync("stills");
  for (const [i, t] of times.entries()) { await page.evaluate((s) => seek(s), +t); await page.screenshot({ path: `stills/${String(i).padStart(3, "0")}.png` }); }
  fs.writeFileSync("cues.json", JSON.stringify(await page.evaluate(() => FILM)));
  await browser.close(); server.close();
  execFileSync(require("ffmpeg-static"), ["-y", "-loglevel", "error", "-i", "stills/%03d.png", "-vf", `scale=640:-1,tile=3x${Math.ceil(times.length / 3)}:padding=6:color=red`, "-frames:v", "1", out]);
})().catch((e) => { console.error(e); process.exit(1); });
