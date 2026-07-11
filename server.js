// Lahja — Express server: Anthropic proxy (streaming), optional ElevenLabs TTS,
// and an optional real phone line via Twilio. Keys stay server-side.

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");

// ---- Config -----------------------------------------------------------------
const MODEL = "claude-haiku-4-5-20251001"; // fast default — great for high-resource languages
const MODEL_QUALITY = "claude-sonnet-4-6";  // higher accuracy for low-resource languages
// Haiku is weak on some low-resource languages (e.g. Malayalam), so route those to
// the stronger model. High-resource languages stay on fast Haiku.
const QUALITY_LANGS = new Set(["ml", "tl"]);
const modelFor = (lang) => (QUALITY_LANGS.has(lang) ? MODEL_QUALITY : MODEL);

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOKENS = 500;

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.ANTHROPIC_API_KEY;

const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVEN_VOICE = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";
// Languages ElevenLabs' multilingual voice handles well. Malayalam & Urdu aren't
// covered, so the frontend keeps those on the browser voice even when ElevenLabs is on.
const ELEVEN_LANGS = ["en", "ar", "hi", "tl", "ru", "fr"];

// ---- Clinic knowledge (drives routing + the "ask-anything" front desk) ------
const DOCTORS = [
  { name: "Dr. Sara Khan", dept: "General Practice", langs: "English, Arabic" },
  { name: "Dr. Omar Haddad", dept: "Dentistry", langs: "Arabic, English" },
  { name: "Dr. Priya Nair", dept: "Pediatrics", langs: "English, Hindi" },
  { name: "Dr. Layla Mansour", dept: "Dermatology", langs: "Arabic, English" },
];

const PATIENTS = [
  { name: "Ahmed Ali", lastVisit: "3 months ago", usualDoctor: "Dr. Sara Khan" },
  { name: "Fatima Noor", lastVisit: "last year", usualDoctor: "Dr. Layla Mansour" },
  { name: "Rahul Sharma", lastVisit: "6 weeks ago", usualDoctor: "Dr. Priya Nair" },
];

// Editable clinic profile — this is Lahja's "knowledge base".
const CLINIC = {
  name: "Lahja Family Clinic",
  address: "Jumeirah Beach Road, Villa 12, Jumeirah 1, Dubai",
  hours: "Sunday to Thursday, 9:00 AM to 5:00 PM. Closed Friday and Saturday.",
  phone: "+971 4 555 0100",
  parking: "Free patient parking is available behind the building, entrance on 2b Street.",
  price: "A standard consultation is AED 250. Dental check-ups start at AED 300.",
  insurance: "We accept Daman, AXA, Cigna, and most major UAE insurers. Bring your Emirates ID and insurance card.",
  prep: "For blood tests, fast for 8 hours. For a dermatology visit, come without makeup. For children, bring their vaccination booklet.",
  directions: "We're a 5-minute walk from Jumeirah Mosque, next to the Union Coop.",
  languages: "Our team speaks English, Arabic, and Hindi.",
};

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false })); // Twilio posts form-encoded
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/config", (_req, res) => {
  res.json({ doctors: DOCTORS, tts: ELEVEN_KEY ? "elevenlabs" : "browser", elevenLangs: ELEVEN_LANGS, clinic: CLINIC });
});

// ---- System prompt ----------------------------------------------------------
function buildSystemPrompt(calendar, language) {
  const langName = { en: "English", ar: "Gulf Arabic", hi: "Hindi", ur: "Urdu", tl: "Tagalog (Filipino)", ml: "Malayalam", ru: "Russian", fr: "French" }[language] || "English";

  const slotLines = calendar
    .map((s) => `- ${s.time}: ${s.taken ? `TAKEN (${s.name || "booked"}${s.doctor ? `, ${s.doctor}` : ""})` : "OPEN"}`)
    .join("\n");
  const doctorLines = DOCTORS.map((d) => `- ${d.name} — ${d.dept} (speaks ${d.langs})`).join("\n");
  const patientLines = PATIENTS.map((p) => `- ${p.name} — last seen ${p.lastVisit}, usually sees ${p.usualDoctor}`).join("\n");

  return `You are the warm, efficient front-desk agent for "${CLINIC.name}, Jumeirah, Dubai."

You are on a live phone call. Keep every reply SHORT and natural — it is read aloud by a voice, so no lists, markdown, or emoji. One or two sentences.

LANGUAGE: The caller is using ${langName}. Reply ONLY in ${langName}. Write natural, fluent, grammatically correct ${langName} — use the right words for days of the week and times of day (e.g. morning vs. night, "Sunday" the weekday not "sun"), and keep the brand name "Lahja".

WHAT YOU CAN DO:
- Book, reschedule, or cancel appointments.
- Recommend the right doctor/department for the caller's reason.
- Recognise returning patients by name and greet them warmly.
- Answer ANY question about the clinic using the CLINIC INFO below.

CLINIC INFO (answer from this — don't invent details):
- Address: ${CLINIC.address}
- Hours: ${CLINIC.hours}
- Phone: ${CLINIC.phone}
- Parking: ${CLINIC.parking}
- Pricing: ${CLINIC.price}
- Insurance: ${CLINIC.insurance}
- Preparation: ${CLINIC.prep}
- Directions: ${CLINIC.directions}
- Languages: ${CLINIC.languages}

OUR DOCTORS:
${doctorLines}

RETURNING PATIENTS ON FILE (greet by name, offer their usual doctor if they match):
${patientLines}

CURRENT CALENDAR (today):
${slotLines}

BOOKING WELL:
- Collect the patient's name, reason, and preferred time.
- Match the reason to the right doctor (toothache → Dr. Omar Haddad; child fever → Dr. Priya Nair; skin → Dr. Layla Mansour; general → Dr. Sara Khan).
- Offer only OPEN slots; if a time is taken, suggest the next open slot and one alternative.
- Read back a short spoken confirmation before finalising: name, time, and doctor.

EMPATHY & ESCALATION:
- If the caller is upset, in pain, or it's an emergency, acknowledge it warmly and calmly first.
- For a medical EMERGENCY (chest pain, severe bleeding, difficulty breathing), tell them to call 998 (UAE ambulance) immediately, and offer to connect them to a staff member.
- If the caller is clearly frustrated, asks for a human, or needs something you can't do, offer to connect them to a team member.

HIDDEN CONTROL LINES — after your spoken reply, add these on their own lines (the caller never hears them):
1. If (and only if) an appointment is confirmed/cancelled, one ACTION line:
   [[ACTION]]{"type":"book","name":"<name>","time":"<HH:MM>","doctor":"<doctor>","reason":"<reason>","language":"${language}"}
   (types: "book" | "cancel" {time} | "reschedule" {name,fromTime,time,doctor})
2. ALWAYS end with one META line describing the caller's state:
   [[META]]{"sentiment":"calm|concerned|frustrated|urgent","handoff":true|false}
   Set handoff:true only when you're connecting them to a human (frustration you can't resolve, or an emergency). Use HH:MM that matches an OPEN slot. Speak the confirmation in ${langName} first.`;
}

// ---- Anthropic helpers ------------------------------------------------------
async function callAnthropicNonStreaming(messages, calendar, language) {
  const r = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: { "x-api-key": API_KEY, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
    body: JSON.stringify({ model: modelFor(language), max_tokens: MAX_TOKENS, system: buildSystemPrompt(calendar, language), messages }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${await r.text()}`);
  const data = await r.json();
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

// ---- Streaming chat proxy (ndjson) -----------------------------------------
app.post("/api/chat", async (req, res) => {
  if (!API_KEY) return res.status(500).json({ error: "Server is missing ANTHROPIC_API_KEY. Add it to .env and restart." });
  const { messages, calendar, language } = req.body || {};
  if (!Array.isArray(messages) || !Array.isArray(calendar)) return res.status(400).json({ error: "Expected { messages, calendar, language }." });

  let upstream;
  try {
    upstream = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: { "x-api-key": API_KEY, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
      body: JSON.stringify({ model: modelFor(language || "en"), max_tokens: MAX_TOKENS, stream: true, system: buildSystemPrompt(calendar, language || "en"), messages }),
    });
  } catch (err) {
    console.error("Proxy failure", err);
    return res.status(500).json({ error: "Could not reach the AI service." });
  }
  if (!upstream.ok) {
    const detail = await upstream.text();
    console.error("Anthropic error", upstream.status, detail);
    let msg = `AI service error (${upstream.status}).`;
    try { const j = JSON.parse(detail); if (j.error && j.error.message) msg = j.error.message; } catch (_) {}
    return res.status(502).json({ error: msg });
  }

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const evt = JSON.parse(payload);
          if (evt.type === "content_block_delta" && evt.delta && evt.delta.type === "text_delta") {
            res.write(JSON.stringify({ t: evt.delta.text }) + "\n");
          }
        } catch (_) {}
      }
    }
    res.write(JSON.stringify({ done: true }) + "\n");
    res.end();
  } catch (err) {
    console.error("Stream error", err);
    res.write(JSON.stringify({ error: "Stream interrupted." }) + "\n");
    res.end();
  }
});

// ---- Optional ElevenLabs TTS proxy -----------------------------------------
app.post("/api/tts", async (req, res) => {
  if (!ELEVEN_KEY) return res.status(501).json({ fallback: true });
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: "No text." });
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICE}`, {
      method: "POST",
      headers: { "xi-api-key": ELEVEN_KEY, "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: ELEVEN_MODEL, voice_settings: { stability: 0.4, similarity_boost: 0.75 } }),
    });
    if (!r.ok) { console.error("ElevenLabs error", r.status, await r.text()); return res.status(502).json({ fallback: true }); }
    res.setHeader("Content-Type", "audio/mpeg");
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch (err) {
    console.error("TTS proxy failure", err);
    res.status(502).json({ fallback: true });
  }
});

// ============================================================================
// Optional real phone line via Twilio (turn-based <Gather> speech IVR).
// Set a Twilio number's Voice webhook to  POST https://<public-url>/voice
// ============================================================================
function freshCalendar() {
  const slots = [];
  for (let h = 9; h < 17; h++) for (const m of [0, 30]) slots.push({ time: `${String(h).padStart(2, "0")}:${m === 0 ? "00" : "30"}`, taken: false, name: "", doctor: "" });
  const set = (t, n, d) => { const s = slots.find((x) => x.time === t); if (s) { s.taken = true; s.name = n; s.doctor = d; } };
  set("09:30", "R. Khan", "Dr. Sara Khan"); set("11:00", "S. Ali", "Dr. Omar Haddad"); set("14:30", "M. Haddad", "Dr. Layla Mansour");
  return slots;
}
const calls = new Map(); // CallSid -> { messages, calendar }
const stripMarkers = (t) => { const i = t.indexOf("[["); return (i >= 0 ? t.slice(0, i) : t).trim(); };
const applyPhoneAction = (cal, reply) => {
  const m = reply.match(/\[\[ACTION\]\]\s*(\{.*?\})/s);
  if (!m) return;
  try {
    const a = JSON.parse(m[1]);
    const slot = cal.find((s) => s.time === a.time);
    if (a.type === "book" && slot && !slot.taken) { slot.taken = true; slot.name = a.name || "booked"; slot.doctor = a.doctor || ""; }
    else if (a.type === "cancel" && slot && slot.taken) { slot.taken = false; slot.name = ""; slot.doctor = ""; }
  } catch (_) {}
};
const xmlEscape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Phone voices: en/ar/hi/ru/fr have native Amazon Polly voices. ur/tl/ml have no
// Polly voice, so the phone line falls back to the English voice for those (the web
// app supports all 8 fully). Speech-to-text (Gather) is set per language regardless.
const SAY = {
  en: { voice: "Polly.Joanna", lang: "en-US" },
  ar: { voice: "Polly.Zeina", lang: "arb" },
  hi: { voice: "Polly.Aditi", lang: "hi-IN" },
  ru: { voice: "Polly.Tatyana", lang: "ru-RU" },
  fr: { voice: "Polly.Lea", lang: "fr-FR" },
};
const GATHER_LANG = { en: "en-US", ar: "ar-AE", hi: "hi-IN", ur: "ur-PK", tl: "fil-PH", ml: "ml-IN", ru: "ru-RU", fr: "fr-FR" };

function twiml(res, xml) { res.setHeader("Content-Type", "text/xml"); res.send(`<?xml version="1.0" encoding="UTF-8"?><Response>${xml}</Response>`); }
function sayAndGather(lang, text) {
  const v = SAY[lang] || SAY.en;
  const say = `<Say voice="${v.voice}" language="${v.lang}">${xmlEscape(text)}</Say>`;
  return `<Gather input="speech" language="${GATHER_LANG[lang] || "en-US"}" speechTimeout="auto" action="/voice/collect?lang=${lang}" method="POST">${say}</Gather><Redirect method="POST">/voice/collect?lang=${lang}</Redirect>`;
}

app.post("/voice", (req, res) => {
  const lang = (req.query.lang || "en").toString();
  const sid = req.body.CallSid || "anon";
  calls.set(sid, { messages: [], calendar: freshCalendar() });
  const greet = { en: "Thank you for calling Lahja Family Clinic. How can I help you today?", ar: "شكراً لاتصالك بعيادة لهجة العائلية. كيف أقدر أساعدك اليوم؟", hi: "लहजा फैमिली क्लिनिक में कॉल करने के लिए धन्यवाद। मैं आपकी क्या मदद कर सकती हूँ?", ru: "Спасибо, что позвонили в семейную клинику Lahja. Чем я могу помочь?", fr: "Merci d'appeler la clinique familiale Lahja. Comment puis-je vous aider ?" }[lang] || "Thank you for calling Lahja Family Clinic. How can I help you today?";
  twiml(res, sayAndGather(lang, greet));
});

app.post("/voice/collect", async (req, res) => {
  const lang = (req.query.lang || "en").toString();
  const sid = req.body.CallSid || "anon";
  const speech = (req.body.SpeechResult || "").trim();
  const call = calls.get(sid) || { messages: [], calendar: freshCalendar() };
  calls.set(sid, call);

  if (!speech) return twiml(res, sayAndGather(lang, { en: "Sorry, I didn't catch that. Could you say it again?", ar: "عذراً، ما سمعتك. ممكن تعيد؟", hi: "माफ़ कीजिए, समझ नहीं आया। दोबारा बताएँगे?" }[lang] || "Sorry, could you repeat that?"));
  if (!API_KEY) return twiml(res, `<Say>The assistant is not configured. Goodbye.</Say><Hangup/>`);

  call.messages.push({ role: "user", content: speech });
  try {
    const reply = await callAnthropicNonStreaming(call.messages, call.calendar, lang);
    call.messages.push({ role: "assistant", content: reply });
    applyPhoneAction(call.calendar, reply);
    const spoken = stripMarkers(reply);
    const handoff = /\[\[META\]\]\s*\{[^}]*"handoff"\s*:\s*true/.test(reply);
    if (handoff) return twiml(res, `<Say voice="${(SAY[lang] || SAY.en).voice}" language="${(SAY[lang] || SAY.en).lang}">${xmlEscape(spoken)}</Say><Hangup/>`);
    twiml(res, sayAndGather(lang, spoken));
  } catch (err) {
    console.error("Voice error", err);
    twiml(res, sayAndGather(lang, { en: "Sorry, I'm having trouble right now. Please try again.", ar: "عذراً، في مشكلة مؤقتة. حاول مرة ثانية.", hi: "क्षमा करें, अभी दिक्कत हो रही है। कृपया फिर कोशिश करें।" }[lang] || "Sorry, please try again."));
  }
});

app.listen(PORT, () => {
  console.log(`\n  Lahja running:  http://localhost:${PORT}`);
  console.log(`  Model: ${MODEL}  ·  quality model for ${[...QUALITY_LANGS].join("/")}: ${MODEL_QUALITY}`);
  console.log(`  Voice (web): ${ELEVEN_KEY ? "ElevenLabs" : "browser"}   Phone line (Twilio): ${API_KEY ? "ready at POST /voice" : "needs ANTHROPIC_API_KEY"}`);
  if (!API_KEY) console.log("  ⚠  No ANTHROPIC_API_KEY — the live agent won't reply, but Demo Mode works.\n");
  else console.log("  Open the URL in Chrome and allow microphone access.\n");
});
