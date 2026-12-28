// node timing.cjs   reads voice/*.wav and decides when each line is spoken. The film, the music and the voice all follow timing.json.
const fs = require("fs"), { LINES } = JSON.parse(fs.readFileSync("voice/script.json"));
const START = .5, TAIL = 2.6, GAP = .45, PAUSE = { 0: 1, 1: .7, 3: .6, 5: .9, 6: 1.3, 7: .5, 9: 2, 11: .8, 13: .7, 14: .8, 15: .6, 16: 2.6, 17: 1.6, 18: .35, 20: .8, 21: 1, 22: .5 };   // seconds of quiet after a line
let t = START; const lines = LINES.map((text, i) => {
  const b = fs.readFileSync(`voice/${i}.wav`), at = b.indexOf("data") + 8, float = b.readUInt16LE(20) === 3, rate = b.readUInt32LE(24), w = float ? 4 : 2, n = Math.floor((b.length - at) / w), v = (k) => Math.abs(float ? b.readFloatLE(at + k * w) : b.readInt16LE(at + k * w) / 32768);
  let a = 0, z = n - 1; while (a < z && v(a) < .006) a++; while (z > a && v(z) < .006) z--;
  const from = Math.ceil(t * 4) / 4, to = from + (z - a) / rate; t = to + (PAUSE[i] ?? GAP); return { from, to: +to.toFixed(3), skip: +(a / rate).toFixed(3), text };
});
const length = Math.ceil((lines.at(-1).to + TAIL) * 2) / 2; fs.writeFileSync("timing.json", JSON.stringify({ length, lines }, null, 1)); lines.forEach((l, i) => console.log(i, l.from.toFixed(2), l.to.toFixed(2), l.text)); console.log("length", length);
