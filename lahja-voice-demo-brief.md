# Build Brief — Lahja Live Voice-AI Front Desk Demo

**Hand this whole file to Claude Code.** Save it in an empty project folder, open Claude Code in that folder, and say:
> "Read lahja-voice-demo-brief.md and build the app exactly as specified. Then tell me how to run it."

---

## 1. What we're building

A polished, **locally-run web app** (opens in Chrome) that demos *Lahja* — a multilingual AI voice receptionist for a medical clinic. On stage, a person speaks to it, it answers out loud in the caller's language, books an appointment, and a clinic calendar on screen visibly fills the slot. It must look real because it **is** real — live microphone, live AI, live speech.

## 2. Must-have features

1. **Voice in:** capture the microphone using the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). Show the live transcript on screen as the person speaks.
2. **AI brain:** send the transcript to the Anthropic Messages API. The model acts as a clinic front-desk agent: greets the caller, understands intent, books / reschedules / cancels an appointment, answers basic FAQs (hours, location, price, insurance), and confirms.
3. **Voice out:** speak the AI's reply aloud using the browser `SpeechSynthesis` API, in the **same language** the caller used.
4. **Live calendar:** a visible day-view of appointment slots (e.g. 9:00–17:00). When the agent books a slot, that slot fills on screen in real time with the patient's name.
5. **Language control:** a toggle for **English / Gulf Arabic / Hindi** that sets the speech-recognition and speech-synthesis language. (We rely on the toggle rather than betting on flawless mid-sentence code-switching.)
6. **Typed fallback:** a text input box so the conversation can continue by typing if the mic misbehaves on stage.
7. **Conversation panel:** show the running dialogue (caller + agent) as chat bubbles.

## 3. Architecture (keep the API key safe)

- **Frontend:** single-page app (plain HTML/CSS/JS is fine; or Vite if you prefer). No API key in the browser.
- **Backend:** a minimal **Node + Express** server that holds the Anthropic API key in an environment variable (`ANTHROPIC_API_KEY`) and proxies requests to `https://api.anthropic.com/v1/messages`. The frontend calls this local backend, never Anthropic directly (avoids exposing the key and CORS issues).

## 4. Anthropic API details

- Endpoint: `POST https://api.anthropic.com/v1/messages`
- Headers: `x-api-key: <key>`, `anthropic-version: 2023-06-01`, `content-type: application/json`
- Model: use `claude-sonnet-4-6` for quality, or `claude-haiku-4-5-20251001` for lower latency (better for snappy voice). Make the model a single config constant so it's easy to switch.
- Send the full conversation history each turn (the API is stateless).

## 5. Agent behaviour (system prompt for the model)

Instruct the model to:
- Act as the friendly front-desk agent for **"Lahja Family Clinic, Dubai."**
- **Always reply in the same language the caller is using** (English, Gulf Arabic, or Hindi). Keep replies short and natural — this is spoken aloud.
- Collect what's needed to book: patient name, reason, and preferred time; offer available slots from the calendar.
- When an appointment is confirmed, **emit a structured action** so the frontend can update the calendar. Convention: end the reply with a hidden JSON line on its own, e.g.
  `\n[[ACTION]]{"type":"book","name":"Ahmed","time":"10:30","language":"ar"}`
  The frontend parses and strips this `[[ACTION]]` line before speaking the reply, and uses it to fill the calendar slot. (Or implement this via Anthropic tool use if you prefer — either is fine.)
- Never invent a slot that's already taken; read the current calendar state passed in each request.

## 6. Calendar state

- Maintain the day's slots in frontend state (e.g. 30-min slots, 09:00–17:00), some pre-filled to look realistic.
- Pass the current free/taken slots to the backend each turn so the agent only offers real openings.
- On a `book` action, mark the slot taken and animate it filling in.

## 7. Visual design (stage presence)

- Clean, calm clinic aesthetic: white space, one accent colour (teal), large readable type — it'll be on a projector.
- Layout: left = live conversation + mic button + language toggle + typed input; right = the clinic day calendar.
- Big, obvious **"Tap to talk"** mic button with a listening animation. Clear "Lahja" branding header.

## 8. Stage-reliability requirements (build these in)

- A visible **connection/status indicator** (listening / thinking / speaking).
- Graceful fallback: if speech recognition errors, show a message and keep the typed input working.
- Keep responses short to minimise latency.
- Add a **"Reset demo"** button that clears the conversation and restores the starting calendar.

## 9. Deliverables

- `server.js` (Express proxy), `public/` (frontend), `package.json`, and a short `README.md` with run steps.
- Use `.env` for `ANTHROPIC_API_KEY`; never hardcode it.

## 10. Run instructions (you'll follow these on the day)

1. `npm install`
2. Put your key in `.env`: `ANTHROPIC_API_KEY=sk-ant-...`
3. `npm start`, then open the printed `localhost` URL **in Chrome**.
4. Allow microphone access when prompted. Use Chrome — it has the best Web Speech support.

---

### Before you present
- Test the whole flow on the **actual presentation laptop**, in Chrome, on the room's wifi.
- **Record a 60-second backup video** of a successful run. If the live demo hiccups, play the video — it saves the pitch.
- Have the **typed fallback** ready as plan B.
