// node render.cjs <from s> <to s> <workers> <out.mp4> [fps]   film.html + mix.wav to MP4, with motion blur
const { chromium } = require("playwright-core"), serve = require("./serve.cjs"), fs = require("fs"), { spawn, execFileSync } = require("child_process"), FF = require("ffmpeg-static");
const [from, to, workers, out, fps = 60] = process.argv.slice(2).map((v, i) => (i === 3 ? v : +v));
const SUB = 4, DIR = "parts", first = Math.round(from * fps), total = Math.round(to * fps) - first;   // 4 sub-frames are averaged into each frame
const FILTER = `tmix=frames=${SUB},select='eq(mod(n,${SUB}),${SUB - 1})',setpts=N/${fps}/TB,` +
  "scale=1920:1080:flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp:in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709";   // without this, colours shift
(async () => {
  const server = await serve(), url = `http://127.0.0.1:${server.address().port}/film.html?clean`, started = Date.now(); let done = 0;
  fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR);
  await Promise.all([...Array(workers)].map(async (_, w) => {
    const a = first + Math.floor(total * w / workers), z = first + Math.floor(total * (w + 1) / workers);
    const browser = await chromium.launch({ channel: process.env.BROWSER || "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
    await page.goto(url); await page.waitForFunction("window.READY", null, { timeout: 60000 });
    const cdp = await page.context().newCDPSession(page);
    const ff = spawn(FF, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps * SUB), "-i", "-", "-vf", FILTER, "-r", String(fps), "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", `${DIR}/${w}.mp4`], { stdio: ["pipe", "inherit", "inherit"] });
    const closed = new Promise((ok, fail) => ff.on("close", (c) => (c ? fail(Error("ffmpeg " + c)) : ok())));
    for (let i = a; i < z; i++) {
      for (let k = 0; k < SUB; k++) {
        await page.evaluate((t) => seek(t), (i + .5 * k / SUB) / fps);
        const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 94, optimizeForSpeed: true });
        if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
      }
      if (++done % 300 === 0) console.log(done, "/", total, ((Date.now() - started) / 1000).toFixed(0) + "s");
    }
    ff.stdin.end(); await closed; await browser.close();
  }));
  server.close();
  fs.writeFileSync(DIR + "/list.txt", [...Array(workers)].map((_, w) => `file ${w}.mp4`).join("\n"));
  execFileSync(FF, ["-y", "-loglevel", "error", "-f", "concat", "-i", DIR + "/list.txt", "-ss", String(from), "-t", String(total / fps), "-i", "mix.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", "-shortest", out]);
  console.log("done", total, "frames", ((Date.now() - started) / 1000).toFixed(0) + "s", out);
})().catch((e) => { console.error(e); process.exit(1); });
