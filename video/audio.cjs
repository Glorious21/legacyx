// node audio.cjs   writes raw.wav: an original track for this film, in D minor turning to F major, plus one sound for each cue. Its sections follow timing.json.
const fs = require("fs"), RATE = 48000, TAU = 2 * Math.PI, { length, cues } = JSON.parse(fs.readFileSync("cues.json")), L = JSON.parse(fs.readFileSync("timing.json")).lines, s = (i, o = 0) => L[i].from + o, e = (i, o = 0) => L[i].to + o;
const N = Math.ceil(length * RATE), bus = () => [new Float32Array(N), new Float32Array(N)], music = bus(), pads = bus(), fx = bus(), beat = .5;
let seed = 7; const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const add = (to, at, secs, fn, pan = 0) => { const from = Math.round(at * RATE), n = Math.floor(secs * RATE), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < n; i++) { const k = from + i; if (k < 0 || k >= N) continue; const v = fn(i / RATE) * Math.min(1, i / 48, (n - i) / 480); to[0][k] += v * l; to[1][k] += v * r; } };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const ducks = [], kick = (t, g = .8) => { ducks.push(t); add(music, t, .32, (s) => Math.sin(TAU * (47 * s + 4.2 * (1 - Math.exp(-s * 34)))) * Math.exp(-s * 8) * g); };
const hat = (t, g, long = .04, pan = .25) => { let p = 0; add(music, t, long * 3, (s) => { const x = noise(), y = x - p; p = x; return y * Math.exp(-s / long) * g; }, pan); };
const clap = (t, g) => { let lo = 0, b = 0; add(music, t, .22, (s) => { const x = noise(); lo += .35 * (x - lo); b += .08 * (lo - b); const e = s < .024 ? Math.abs(Math.sin(s * 390)) : Math.exp(-(s - .024) * 22); return (lo - b) * e * g; }, -.08); };
const bass = (t, m, d, g) => { let y = 0; const f = hz(m); add(music, t, d, (s) => { const p = f * s % 1, x = (2 * p - 1) * .6 + Math.sin(TAU * f * s); y += (.03 + .1 * Math.exp(-s * 14)) * (x - y); return y * Math.exp(-s * 2.4) * g; }); };
/** A struck metal bar: the sound of the cards. Used for the tune. */
const bell = (to, t, m, g, d = 1.6, pan = 0) => { const f = hz(m); add(to, t, d, (s) => (Math.sin(TAU * f * s) * Math.exp(-s * 3.2) + .42 * Math.sin(TAU * f * 2.756 * s) * Math.exp(-s * 9) + .16 * Math.sin(TAU * f * 5.4 * s) * Math.exp(-s * 20)) * g, pan); };
const pad = (t, notes, d, g) => notes.forEach((m, i) => { for (const [cents, pan] of [[-5, -.7], [5, .7]]) { const f = hz(m + cents / 100); let y = 0; add(pads, t, d, (s) => { const x = 2 * (f * s % 1) - 1; y += .035 * (x - y); return y * Math.min(1, s / .7, (d - s) / .7) * g; }, pan * (i % 2 ? 1 : .6)); } });
const Dm = [50, 57, 62, 65], Bb = [46, 58, 62, 65], F = [41, 57, 60, 65], C = [48, 55, 60, 64], Gm = [43, 58, 62, 67], LOOP = [Dm, Bb, F, C], TUNE = [74, null, 77, 76, null, 74, 72, null, 74, null, 70, 72, null, 69, null, 72];

// Quiet and uneasy: another year. Then the list, warm and light.
const HUSH = [e(16, 1.1), s(17, 2.6)];
pad(0, [38, 50, 57, 65], s(1), .1); for (let t = s(0, .9); t < s(1, -.8); t += 1) { kick(t, .34); kick(t + .22, .2); } [74, 77, 76, 74].forEach((m, i) => bell(music, s(0, 1.4 + i), m, .13, 2.4, i % 2 ? .4 : -.4));
for (let t = s(1, -.3), n = 0; t < e(5, .2); t += 2, n++) { const c = [[41, 57, 60, 65], [46, 58, 62, 65], [50, 57, 62, 65], [48, 55, 60, 64]][n % 4], d = Math.min(2.4, e(5, .8) - t); pad(t, c, d, .08); [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, i) => { if (t + i * .25 < e(5, .2)) bell(music, t + i * .25, c[k] + 12, .07, .9, i % 2 ? .5 : -.5); }); if (n > 1) { kick(t, .3); kick(t + 1, .3); } }
pad(s(6, -.3), Dm, s(7) - s(6) + .4, .11); for (let t = s(7, -1); t < s(7, .05); t += .125) hat(t, .05 + (t - s(7, -1)) * .1, .03, 0);
function groove(from, to, level, lead) {
  for (let t = from, n = 0; t < to - .01; t += beat, n++) {
    const chord = LOOP[Math.floor(n / 4) % 4]; if (n % 4 === 0) pad(t, chord.slice(1), Math.min(2.15, to - t + .1), .07 * level);
    kick(t, .8 * level); if (n % 2) clap(t, .75 * level); hat(t + .25, .17 * level, .05); hat(t + .125, .06 * level, .02, -.3); hat(t + .375, .07 * level, .02, .4);
    bass(t + .25, chord[0] - 12 + (chord[0] < 45 ? 12 : 0), .24, .5 * level); bass(t + (n % 4 === 3 ? .375 : .01), chord[0] - 12 + (chord[0] < 45 ? 12 : 0), .2, .32 * level);
    [0, .125, .25, .375].forEach((o, i) => bell(music, t + o, chord[1 + (n * 4 + i * 3) % 3] + 12, .035 * level, .35, i % 2 ? .55 : -.55));
    if (lead) [0, .25].forEach((o, i) => { const m = TUNE[(n * 2 + i) % 16]; if (m) bell(music, t + o, m, .13 * level, 1.1, .1); });
  }
}
const bars = (from, to) => from + Math.round((to - from) / beat) * beat;                                  // ends a section on a beat
groove(s(7, .1), bars(s(7, .1), s(10, -.6)), .85, false); groove(s(9, 2.1), bars(s(9, 2.1), s(10, -.6)), .22, true);
pad(s(10, -.6), Bb, 3, .1); for (let t = s(10); t < s(11, 1); t += 1) { kick(t, .34); kick(t + .22, .2); }
groove(s(11, 1.5), bars(s(11, 1.5), s(14, -.3)), .8, true); groove(s(14, -.2), bars(s(14, -.2), s(15, -.4)), .6, false);
pad(s(15, -.4), Gm, 4, .09); for (let t = s(15); t < s(16, 1.8); t += 1) kick(t, .32); pad(s(16, -.6), [45, 57, 61, 64], 3.2, .09);
groove(s(16, 2.5), bars(s(16, 2.5), e(16, .8)), .6, false);
pad(e(16, .7), [45, 57, 61, 64], HUSH[0] + .2 - e(16, .7), .08);                                              // almost silent while the claim counts down
groove(HUSH[1], bars(HUSH[1], e(17, .6)), 1, true); pad(HUSH[1], [53, 60, 65, 69, 72], 4, .07);
pad(e(17, .5), F, 2.4, .1); groove(s(18, .7), bars(s(18, .7), s(22, -.1)), .95, true);
pad(s(22), [41, 53, 60, 65, 69], length - s(22), .13); [65, 69, 72, 77].forEach((m, i) => bell(music, s(22, i * .125), m, .2, 2.8, -.45 + i * .3)); [69, 72, 77, 81].forEach((m, i) => bell(music, s(23, i * .125), m, .14, 2.8, -.45 + i * .3));

const sweep = (t, d, g, peak = .5) => { let y = 0, z = 0; add(fx, t, d, (s) => { const u = s / d, k = u < peak ? (u / peak) ** 2 : ((1 - u) / (1 - peak)) ** 1.5; y += (.015 + .22 * k) * (noise() - y); z += .01 * (y - z); return (y - z) * k * g; }); };
const thud = (t, g) => { add(fx, t, .5, (s) => Math.sin(TAU * (40 * s + 5 * (1 - Math.exp(-s * 28)))) * Math.exp(-s * 6) * g); let y = 0; add(fx, t, .25, (s) => { y += .25 * (noise() - y); return y * Math.exp(-s * 22) * g * .6; }); };
const SOUND = {
  pencil: (t) => { let y = 0; add(fx, t, .11, (s) => { const x = noise(); y += .4 * (x - y); return (x - y) * Math.sin(Math.PI * s / .11) * .055; }, .3); },
  check: (t) => { SOUND.pencil(t); bell(fx, t + .1, 84, .07, .8, .3); },
  word: (t) => add(fx, t, .09, (s) => Math.sin(TAU * (240 * s + 500 * s * s)) * Math.exp(-s * 45) * .13),
  tick: (t) => add(fx, t, .05, (s) => Math.sin(TAU * 1900 * s) * Math.exp(-s * 130) * .15, .2),
  press: (t) => { add(fx, t, .07, (s) => Math.sin(TAU * 620 * s) * Math.exp(-s * 70) * .3); add(fx, t + .055, .05, (s) => Math.sin(TAU * 980 * s) * Math.exp(-s * 95) * .16); },
  clock: (t) => add(fx, t, .06, (s) => (Math.sin(TAU * 1250 * s) + .5 * noise()) * Math.exp(-s * 110) * .28),
  whoosh: (t) => sweep(t - .25, .9, 1.1), swell: (t) => sweep(t, 1.6, .5, .7), hit: (t) => thud(t, .75),
  clink: (t) => { bell(fx, t, 93, .16, 1.2, .2); bell(fx, t + .02, 86, .13, 1.4, -.2); thud(t, .4); }, coin: (t) => { bell(fx, t, 89, .11, .9, .2); bell(fx, t + .08, 96, .1, 1, .3); },
  off: (t) => add(fx, t, 1.1, (s) => Math.sin(TAU * (150 * s - 52 * s * s)) * Math.exp(-s * 2.6) * .4), code: (t) => { for (let i = 0; i < 6; i++) SOUND.tick(t + i * .06); },
  gold: (t) => { [77, 81, 84, 89].forEach((m, i) => bell(fx, t + i * .06, m, .13, 1.8, -.3 + i * .2)); thud(t, .5); }, drop: (t) => { thud(t, 1); [65, 72, 77, 84].forEach((m, i) => bell(fx, t + i * .03, m, .13, 2.4, -.4 + i * .27)); },
};
for (const [t, name] of cues) SOUND[name] ? SOUND[name](t) : console.log("no sound for cue:", name);
const duck = new Float32Array(N).fill(1); for (const t of ducks) for (let i = 0; i < .26 * RATE; i++) { const k = Math.round(t * RATE) + i; if (k < N) duck[k] = Math.min(duck[k], .42 + .58 * i / (.26 * RATE)); }
for (const b of [pads, music]) for (const [c, a] of b.entries()) { const src = b[1 - c].slice(), echo = Math.round(.375 * RATE), g = b === pads ? .1 : .16; for (let i = echo; i < N; i++) if (i / RATE < HUSH[0] + .1 || i / RATE > HUSH[1] - .05) a[i] += src[i - echo] * g; }
const out = Buffer.alloc(44 + N * 4); out.write("RIFF", 0); out.writeUInt32LE(36 + N * 4, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22); out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const t = i / RATE, hush = t > HUSH[0] && t < HUSH[1] - .01 ? Math.max(.12, 1 - (t - HUSH[0]) / .5) : 1, end = Math.min(1, (length - t) / .9); for (let c = 0; c < 2; c++) out.writeInt16LE(Math.round(Math.tanh(((music[c][i] + pads[c][i] * duck[i]) * hush * .85 + fx[c][i] * 1.05) * end) * 30000), 44 + i * 4 + c * 2); }
fs.writeFileSync("raw.wav", out); console.log("raw.wav", length.toFixed(2) + "s", cues.length, "cues");
