// node voice.cjs <film.mp4> <out.mp4>   lays voice/*.wav over mix.wav, lowers the music under each line, and puts the result on the film
const { spawnSync } = require("child_process"), fs = require("fs"), FF = require("ffmpeg-static"), [, , film, out] = process.argv, GOAL = "loudnorm=I=-14:TP=-1.5:LRA=9";
const run = (...args) => { const r = spawnSync(FF, ["-hide_banner", "-nostats", ...args], { encoding: "utf8" }); if (r.status) throw Error(r.stderr.slice(-1500)); return r.stderr; };
const { length, lines } = JSON.parse(fs.readFileSync("timing.json")), n = lines.length;
const trim = "silenceremove=start_periods=1:start_threshold=-45dB,aresample=48000";
const parts = lines.map(({ from }, i) => `[${i + 1}:a]${trim},highpass=f=75,acompressor=threshold=-21dB:ratio=3:attack=6:release=120:makeup=2,adelay=${Math.round(from * 1000)}:all=1[v${i}]`).join(";");
const graph = `${parts};${lines.map((_, i) => `[v${i}]`).join("")}amix=inputs=${n}:normalize=0:duration=longest,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-2:LRA=7,aresample=48000,apad=whole_dur=${length},atrim=0:${length},asplit[say][key];` +
  `[0:a]volume=-3dB[bed];[bed][key]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=380:makeup=1[low];[low][say]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[a]`;
run("-y", "-i", "mix.wav", ...lines.flatMap((_, i) => ["-i", `voice/${i}.wav`]), "-filter_complex", graph, "-map", "[a]", "-ar", "48000", "voiced-raw.wav");
const log = run("-i", "voiced-raw.wav", "-af", GOAL + ":print_format=json", "-f", "null", "-"), m = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1));
run("-y", "-i", "voiced-raw.wav", "-af", `${GOAL}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`, "-ar", "48000", "voiced.wav");
console.log(run("-i", "voiced.wav", "-af", "ebur128=peak=true", "-f", "null", "-").split("Summary:")[1]);
if (film) run("-y", "-i", film, "-i", "voiced.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out);
