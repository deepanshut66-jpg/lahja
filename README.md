# Lahja — Live Voice-AI Front Desk Demo

A locally-run web app that demos **Lahja**, a multilingual AI voice receptionist for a
medical clinic. A patient speaks (or types), an AI receptionist answers **out loud in
the same language**, routes them to the right doctor, and the clinic calendar fills the
slot live. Live mic, live AI, live speech — plus a scripted offline demo mode.

## Pages

- **`/` — the landing page** (`public/index.html`): a dark, marketing site for Lahja
  with a "Launch demo" button.
- **`/app.html` — the live demo** (`public/app.html`): the working voice receptionist.
- **`/dashboard.html` — the analytics dashboard** (`public/dashboard.html`): calls
  handled, bookings, revenue recovered, languages, sentiment, and recent-call summaries
  (reads the local call log; seeded with sample data for the pitch).

## What's inside

- `server.js` — Express server. Holds your API keys and (1) streams the Anthropic
  Messages API to the browser, (2) optionally proxies ElevenLabs text-to-speech. Keys
  never reach the browser.
- `public/index.html` + `landing.css` + `landing.js` — the landing page.
- `public/app.html` + `styles.css` + `app.js` — the live demo app.
- `.env.example` — copy to `.env` and add your key(s).

## Features

- **Streaming replies** — the agent's answer appears word-by-word (feels instant).
- **Voice in / out** — Web Speech API (`webkitSpeechRecognition` + `SpeechSynthesis`),
  best in Chrome. Optional natural voice via ElevenLabs.
- **Hands-free mode** — the mic auto-restarts after the agent speaks, and *barge-in*
  lets you cut it off by talking.
- **Smart receptionist** — knows 4 doctors/departments, routes by symptom, suggests the
  next open slot, recognises returning patients, and reads back a confirmation.
- **Live calendar** — 30-min slots 09:00–16:30; booked slots show patient + doctor and
  animate in with a mint flush.
- **Eight languages** — English, Arabic, Hindi, Urdu, Filipino (Tagalog), Malayalam,
  Russian, and French, with matching fonts and RTL for Arabic & Urdu. Add more by
  extending the `LANGS` map in `public/app.js` and the toggle in `public/app.html`.
- **Pitch polish** — stats bar (bookings · turns · avg reply), projector-sized captions,
  and a booking confirmation card.
- **Demo mode** — a scripted booking conversation that runs **with no API and no
  credits** (your safe stage fallback).
- **Ask-anything clinic brain** — answers real questions about the clinic (hours,
  parking, prep, insurance, directions) from an editable profile in `server.js` (`CLINIC`).
- **Emotion-aware + human handoff** — reads the caller's mood (calm → urgent, shown as a
  chip) and, when someone's frustrated or it's an emergency, offers to connect them to a
  team member with a visible escalation banner.
- **Post-call summary + dashboard** — "End call & summary" writes a structured visit note
  and logs the call; `/dashboard.html` turns the log into KPIs and charts.
- **Real phone line (optional)** — a Twilio webhook (`POST /voice`) lets people actually
  phone Lahja. See setup below.

## Run it

1. **Install dependencies**

   ```
   npm install
   ```

2. **Add your API key** — copy `.env.example` to `.env` and paste your key:

   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```

   > The API is pay-as-you-go and **needs credits** (separate from any Claude.ai plan).
   > Add a few dollars at https://console.anthropic.com/settings/billing. Without
   > credits, the live agent can't reply — but **Demo mode still works**.

   Optional natural voice: paste a key into the `ELEVENLABS_API_KEY=` line in `.env`
   (get one at elevenlabs.io → Profile → API Keys) and restart. It gives a natural human
   voice for English, Arabic, Hindi, Filipino, Russian, and French; Malayalam & Urdu stay
   on the browser voice automatically (ElevenLabs doesn't cover them). Leave the line
   blank and all languages use the browser voice.

3. **Start the server**

   ```
   npm start
   ```

4. Open the printed URL (`http://localhost:3000`) **in Chrome**. Allow microphone
   access when prompted.

## Deploy to a live URL (GitHub + Render)

This app has a Node backend, so it needs a host that runs the server (GitHub Pages
won't work — it's static only). Render's free tier is the easiest.

**A. Push the code to GitHub**

```
git init
git add .
git commit -m "Lahja: initial commit"
git branch -M main
git remote add origin https://github.com/<your-username>/lahja.git
git push -u origin main
```

`.env` and `node_modules/` are git-ignored, so your API key is never uploaded.

**B. Deploy on Render**

1. Sign up at [render.com](https://render.com) and connect your GitHub account.
2. **New +  →  Blueprint**, pick the `lahja` repo. Render reads `render.yaml`,
   runs `npm install`, then `npm start`.
3. When prompted, set the secret env vars:
   - `ANTHROPIC_API_KEY` = your key (required)
   - `ELEVENLABS_API_KEY` = optional (leave blank for the browser voice)
4. Deploy. Render gives you a public URL like `https://lahja.onrender.com`.

That URL serves everything: `/` (landing), `/app.html` (demo), `/dashboard.html`,
`/film.html`. Every `git push` auto-redeploys.

**Notes**
- Free tier sleeps after ~15 min idle (first hit takes ~30s to wake). Upgrade to a
  paid instance for always-on.
- Phone line: point your Twilio number's Voice webhook at `https://<your-url>/voice`.
- Custom domain (e.g. lahja.ai): add it under the service's **Settings → Custom Domains**.

## Using the demo

- **Tap to talk** — speak; the transcript appears live and the agent replies aloud.
- **Type a message → Send** — same conversation by text; your backup if the mic fails.
- **EN / عربي / हिन्दी** — set the language *before* you speak or type.
- **Hands-free** — toggle continuous, tap-free conversation.
- **▶ Play demo** — runs the scripted booking (no API needed).
- **Reset** — clears the chat and restores the starting calendar.

---

## 🎤 How to demo on stage (cheat-sheet)

**The 30 seconds before you present**
1. On the presentation laptop, in Chrome, go to **localhost:3000** (start the server
   first with `npm start`). That's the Lahja landing page — click **Launch demo**, or
   go straight to **localhost:3000/app.html** for the demo.
2. Click **🎤 Tap to talk** once and **Allow** the microphone. Do this early so the
   permission prompt never appears mid-demo.
3. Pick your opening **language** (EN / عربي / हिन्दी).
4. Have the room's wifi tested and a phone/mic that the laptop can actually hear.

**The live script (with credits + mic)**
Say, clearly: *"Hi, my name is Ahmed. I have a bad toothache."*
- The agent greets you, routes the toothache to **Dentistry / Dr. Omar Haddad**, and
  offers an open time.
Then: *"Yes, that time works."*
- It confirms out loud and the **calendar fills the slot live** with a mint flush and a
  confirmation card. That's the money shot — pause on it.
Optional flourish: switch to **عربي**, tap the mic, and repeat in Arabic to show
multilingual + RTL.

**If anything goes wrong — the safety nets (in order)**
1. **Mic misbehaves** → just **type** the same lines into the box and press Send. Same
   result.
2. **API/credits/wifi fails** → click **▶ Play demo**. It plays a full booking
   conversation with **no internet and no API** — nobody can tell.
3. **Total laptop failure** → play your **pre-recorded 60-second backup video** (record
   one the night before — see below).

**Record the backup video (do this the night before)**
- With everything working, do one clean run start-to-finish and screen-record it
  (Windows: **Win + Alt + R**). Keep it ~60 seconds. If the live demo hiccups, play it.

**Do / Don't**
- ✅ Speak short, clear sentences — the agent is tuned for brief spoken replies.
- ✅ Keep the laptop volume up so the room hears the agent talk.
- ❌ Don't switch language mid-sentence — set it *before* you speak.
- ❌ Don't rely on room wifi alone — have Demo mode ready as plan B.

---

## Real phone line (Twilio) — optional

Let people actually **call** Lahja. The server exposes a turn-based voice webhook at
`POST /voice` (Twilio does the speech-to-text with `<Gather>`, Lahja replies with
`<Say>`). It uses the same `ANTHROPIC_API_KEY` — **no extra keys needed.**

Setup (about 10 minutes):

1. **Make the server reachable from the internet.** For a quick test, run a tunnel to
   your local server, e.g. `npx cloudflared tunnel --url http://localhost:3000` (or
   ngrok). Copy the public `https://…` URL it prints. For production, deploy the app to
   any Node host.
2. **Get a Twilio number.** Sign up at twilio.com, buy a voice-capable phone number.
3. **Point the number at Lahja.** In the Twilio console → your number → *Voice
   Configuration* → "A call comes in" → **Webhook**, set it to
   `https://<your-public-url>/voice` (HTTP **POST**). For Arabic or Hindi as the default,
   use `…/voice?lang=ar` or `…/voice?lang=hi`.
4. **Call the number.** Lahja greets the caller, books over the phone, and the same clinic
   logic applies. Emergencies/frustration trigger a spoken handoff message.

Notes: this is a turn-based IVR (simple and reliable), not sub-second streaming audio —
great for a working prototype. Phone replies use Amazon Polly voices via Twilio; wiring
ElevenLabs audio over the phone is a future upgrade. Per-call state is kept in memory, so
it resets if the server restarts.

## Configuration

The model is a single constant at the top of `server.js`:

```js
const MODEL = "claude-haiku-4-5-20251001";          // snappy, low-latency — good for voice
const MODEL_QUALITY_FALLBACK = "claude-sonnet-4-6"; // swap MODEL to this for richer answers
```

Both IDs are current and valid. Haiku 4.5 is the default for responsiveness on stage.

Doctors, departments, and the returning-patient list live in `server.js` (`DOCTORS`,
`PATIENTS`) — edit them to fit your pitch.

## How booking works

The agent ends a confirmed booking with a hidden action line, e.g.:

```
[[ACTION]]{"type":"book","name":"Ahmed","time":"10:00","doctor":"Dr. Omar Haddad","reason":"toothache","language":"en"}
```

The frontend strips this line before speaking, then fills the calendar slot (with the
doctor) and shows the confirmation card. Supported actions: `book`, `cancel`,
`reschedule`. Malformed JSON is ignored gracefully — the reply is still spoken.

## Notes

- Arabic targets `ar-SA` for recognition and synthesis (browsers don't expose a true
  Gulf-dialect voice; `ar-SA` is the closest widely available option).
- The orb reacts to your real mic amplitude via the Web Audio API (`AnalyserNode`) and
  falls back to a soft pulse if the audio context can't start.
- The two-column layout (doctors + calendar on the right, stats in the header) shows in a
  full-width Chrome window.
