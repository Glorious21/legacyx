// node say.mjs   reads voice/script.json aloud into voice/0.wav, 1.wav ... on this computer
import { KokoroTTS } from "kokoro-js"; import fs from "fs";
const { LINES } = JSON.parse(fs.readFileSync("voice/script.json")), tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "fp32", device: "cpu" });
const SPOKEN = { 13: ["They get their own pass key, linked to her arrangement.", .9], 22: ["Legacy X... Build it... Own it... Pass it on.", .8], 23: ["Legacy X, dot, lifestyle.", .92] };   // spelled or paced so it is said right
for (const [i, text] of LINES.entries()) { const [say, speed] = SPOKEN[i] || [text, .92]; await (await tts.generate(say, { voice: "af_heart", speed })).save(`voice/${i}.wav`); console.log(i, text); }
