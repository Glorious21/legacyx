// node mix.cjs   raw.wav to mix.wav at about -14 LUFS, true peak -1.5 dB (two passes)
const { spawnSync } = require("child_process"), FF = require("ffmpeg-static"), GOAL = "loudnorm=I=-14:TP=-1.5:LRA=9";
const run = (...args) => { const r = spawnSync(FF, ["-hide_banner", "-nostats", ...args], { encoding: "utf8" }); if (r.status) throw Error(r.stderr); return r.stderr; };
const log = run("-i", "raw.wav", "-af", GOAL + ":print_format=json", "-f", "null", "-"), m = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1));
run("-y", "-i", "raw.wav", "-af", `${GOAL}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`, "-ar", "48000", "mix.wav");
console.log(run("-i", "mix.wav", "-af", "ebur128=peak=true", "-f", "null", "-").split("Summary:")[1]);
