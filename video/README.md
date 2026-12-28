# The LegacyX film

1 minute 45, 1920x1080, 30 fps. Bimbo's story, told by a narrator over the real app. A web page, `film.html`, drawn one frame at a time.

| File | What it does |
|---|---|
| `record.cjs` | Films the live site with throwaway passkeys and testnet money, into `footage/` |
| `film.html`, `cards.js` | The film. The metal card is the site's own, from `apps/web/src/components/cards/scene.ts` |
| `say.mjs`, `voice/script.json` | The narration and the voice that reads it |
| `timing.cjs` | Decides when each line is spoken. Picture, music and voice all follow it |
| `voice.cjs` | Lays the voice over the music and puts it on the film |
| `audio.cjs`, `mix.cjs` | Make the soundtrack in code, then set its loudness |
| `stills.cjs`, `look.cjs` | Contact sheets of the film and of a recording |
| `render.cjs` | Makes the video |

```bash
npm install
node record.cjs                        # about 6 minutes
npm install --no-save kokoro-js && node say.mjs && node timing.cjs
node stills.cjs sheet.png 1 12 32 50   # also writes cues.json, which the sound needs
node audio.cjs && node mix.cjs
node render.cjs 0 105 4 film-music-only.mp4 30
node voice.cjs film-music-only.mp4 film.mp4
```

It uses Microsoft Edge. Recordings, sound and video files aren't kept in git.

## Not ours

- Voice: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), voice `af_heart`, Apache 2.0. It is a computer voice
- Fonts: Manrope, Marcellus and Caveat, SIL Open Font License
- three.js, MIT
- GSAP, under its [own licence](https://gsap.com/standard-license)
- ffmpeg, through `ffmpeg-static`, GPL. Used to make the video, and not included here
