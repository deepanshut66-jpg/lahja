/* ============================================================
   Lahja — advanced live voice front-desk demo (frontend)
   ============================================================ */
(() => {
  "use strict";

  // ---- Language config ------------------------------------------------------
  const LANGS = {
    en: { speech: "en-US", dir: "ltr", typed: "Type a message…", mic: "Tap to talk", hint: "Tap the mic, or type below, to talk to Lahja." },
    ar: { speech: "ar-SA", dir: "rtl", typed: "اكتب رسالة…", mic: "اضغط للتحدث", hint: "اضغط على المايك أو اكتب للتحدث مع لهجة." },
    hi: { speech: "hi-IN", dir: "ltr", typed: "एक संदेश लिखें…", mic: "बात करने के लिए टैप करें", hint: "बात करने के लिए माइक टैप करें या नीचे लिखें।" },
    ur: { speech: "ur-PK", dir: "rtl", typed: "پیغام لکھیں…", mic: "بات کرنے کے لیے دبائیں", hint: "مائیک دبائیں یا نیچے لکھ کر لہجہ سے بات کریں۔" },
    tl: { speech: "fil-PH", dir: "ltr", typed: "Mag-type ng mensahe…", mic: "I-tap para magsalita", hint: "I-tap ang mic o mag-type sa ibaba para makausap si Lahja." },
    ml: { speech: "ml-IN", dir: "ltr", typed: "സന്ദേശം ടൈപ്പ് ചെയ്യുക…", mic: "സംസാരിക്കാൻ ടാപ്പ് ചെയ്യുക", hint: "മൈക്ക് ടാപ്പ് ചെയ്യുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്ത് ലഹ്ജയോട് സംസാരിക്കുക." },
    ru: { speech: "ru-RU", dir: "ltr", typed: "Введите сообщение…", mic: "Нажмите, чтобы говорить", hint: "Нажмите на микрофон или напишите ниже, чтобы поговорить с Lahja." },
    fr: { speech: "fr-FR", dir: "ltr", typed: "Écrivez un message…", mic: "Appuyez pour parler", hint: "Appuyez sur le micro ou écrivez ci-dessous pour parler à Lahja." },
  };

  const AVATAR_COLORS = ["#103d3a", "#c9a45c", "#2fb8a3", "#7a5cbf"];

  // ---- Calendar -------------------------------------------------------------
  function initialCalendar() {
    const slots = [];
    for (let h = 9; h < 17; h++) {
      for (const m of [0, 30]) {
        slots.push({
          time: `${String(h).padStart(2, "0")}:${m === 0 ? "00" : "30"}`,
          taken: false,
          name: "",
          doctor: "",
        });
      }
    }
    setTaken(slots, "09:30", "R. Khan", "Dr. Sara Khan");
    setTaken(slots, "11:00", "S. Ali", "Dr. Omar Haddad");
    setTaken(slots, "14:30", "M. Haddad", "Dr. Layla Mansour");
    return slots;
  }
  function setTaken(slots, time, name, doctor) {
    const s = slots.find((x) => x.time === time);
    if (s) { s.taken = true; s.name = name; s.doctor = doctor || ""; }
  }

  // ---- State ----------------------------------------------------------------
  const state = {
    lang: "en",
    messages: [],
    calendar: initialCalendar(),
    doctors: [],
    ttsMode: "browser", // or "elevenlabs"
    listening: false,
    busy: false,
    auto: false,
    demoRunning: false,
    latencies: [],
    turns: 0,
    bookings: 0,
  };

  // ---- DOM ------------------------------------------------------------------
  const el = {
    body: document.body,
    orb: document.getElementById("orb"),
    status: document.getElementById("status"),
    statusText: document.getElementById("statusText"),
    caption: document.getElementById("caption"),
    conversation: document.getElementById("conversation"),
    micBtn: document.getElementById("micBtn"),
    micLabel: document.getElementById("micLabel"),
    langToggle: document.getElementById("langToggle"),
    typedForm: document.getElementById("typedForm"),
    typedInput: document.getElementById("typedInput"),
    autoBtn: document.getElementById("autoBtn"),
    demoBtn: document.getElementById("demoBtn"),
    resetBtn: document.getElementById("resetBtn"),
    slots: document.getElementById("slots"),
    doctors: document.getElementById("doctors"),
    statBookings: document.getElementById("statBookings"),
    statTurns: document.getElementById("statTurns"),
    statLatency: document.getElementById("statLatency"),
    confirmCard: document.getElementById("confirmCard"),
    confirmTitle: document.getElementById("confirmTitle"),
    confirmDetail: document.getElementById("confirmDetail"),
    sentiment: document.getElementById("sentiment"),
    sentimentText: document.getElementById("sentimentText"),
    escalation: document.getElementById("escalation"),
    escalationText: document.getElementById("escalationText"),
    endCallBtn: document.getElementById("endCallBtn"),
    summaryOverlay: document.getElementById("summaryOverlay"),
    summaryBody: document.getElementById("summaryBody"),
    summaryClose: document.getElementById("summaryClose"),
    summaryDone: document.getElementById("summaryDone"),
  };

  // ---- Per-call tracking + call log (localStorage) --------------------------
  const CALLS_KEY = "lahja_calls";
  function newCall() {
    return { id: "c" + Date.now() + Math.random().toString(36).slice(2, 6), startedAt: Date.now(), language: state.lang, turns: 0, sentiment: "calm", escalated: false, booking: null };
  }
  function loadCalls() {
    try { return JSON.parse(localStorage.getItem(CALLS_KEY) || "[]"); } catch (_) { return []; }
  }
  // Write/update the current call in the log so the dashboard reflects it live
  // (as soon as a booking is confirmed), not only when the call is ended.
  function persistCurrentCall() {
    const c = state.currentCall;
    if (!c) return null;
    const rec = {
      id: c.id, startedAt: c.startedAt,
      durationSec: Math.max(1, Math.round((Date.now() - c.startedAt) / 1000)),
      language: c.language, turns: c.turns, sentiment: c.sentiment, escalated: c.escalated, booking: c.booking,
    };
    const all = loadCalls();
    const i = all.findIndex((r) => r.id === c.id);
    if (i >= 0) all[i] = rec; else all.unshift(rec);
    try { localStorage.setItem(CALLS_KEY, JSON.stringify(all.slice(0, 200))); } catch (_) {}
    return rec;
  }
  function seedSampleCalls() {
    if (loadCalls().length) return;
    const now = Date.now();
    const mins = (m) => now - m * 60000;
    const samples = [
      { startedAt: mins(14), language: "en", turns: 5, sentiment: "calm", escalated: false, booking: { name: "Ahmed Ali", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
      { startedAt: mins(31), language: "ml", turns: 5, sentiment: "calm", escalated: false, booking: { name: "Rahul Nair", time: "11:30", doctor: "Dr. Priya Nair", reason: "child check-up" } },
      { startedAt: mins(52), language: "ar", turns: 4, sentiment: "concerned", escalated: false, booking: { name: "Fatima Noor", time: "13:00", doctor: "Dr. Layla Mansour", reason: "skin rash" } },
      { startedAt: mins(74), language: "ur", turns: 4, sentiment: "calm", escalated: false, booking: { name: "Bilal Ahmed", time: "15:30", doctor: "Dr. Omar Haddad", reason: "toothache" } },
      { startedAt: mins(96), language: "tl", turns: 5, sentiment: "calm", escalated: false, booking: { name: "Maria Santos", time: "09:30", doctor: "Dr. Sara Khan", reason: "consultation" } },
      { startedAt: mins(118), language: "hi", turns: 6, sentiment: "calm", escalated: false, booking: { name: "Anjali Sharma", time: "14:00", doctor: "Dr. Priya Nair", reason: "fever" } },
      { startedAt: mins(140), language: "fr", turns: 3, sentiment: "frustrated", escalated: true, booking: null },
      { startedAt: mins(165), language: "ru", turns: 4, sentiment: "calm", escalated: false, booking: { name: "Elena V.", time: "16:00", doctor: "Dr. Layla Mansour", reason: "dermatology" } },
      { startedAt: mins(188), language: "en", turns: 2, sentiment: "calm", escalated: false, booking: null },
    ].map((r, i) => ({ id: "seed" + i, durationSec: r.turns * 22, ...r }));
    try { localStorage.setItem(CALLS_KEY, JSON.stringify(samples)); } catch (_) {}
  }

  // ---- Status / orb ---------------------------------------------------------
  function setState(s) {
    el.orb.setAttribute("data-state", s);
    el.status.setAttribute("data-state", s);
    el.statusText.textContent = s;
  }
  function setCaption(text) {
    el.caption.textContent = text || "";
  }

  // ---- Stats ----------------------------------------------------------------
  function updateStats() {
    el.statBookings.textContent = state.bookings;
    el.statTurns.textContent = state.turns;
    if (state.latencies.length) {
      const avg = state.latencies.reduce((a, b) => a + b, 0) / state.latencies.length;
      el.statLatency.textContent = (avg / 1000).toFixed(1) + "s";
    } else {
      el.statLatency.textContent = "—";
    }
  }

  // ---- Conversation ---------------------------------------------------------
  function addBubble(role, text, opts = {}) {
    const div = document.createElement("div");
    div.className = `bubble ${role === "user" ? "caller" : "agent"}`;
    if (opts.interim) div.classList.add("interim");
    if (opts.error) div.classList.add("error");
    div.textContent = text;
    el.conversation.appendChild(div);
    el.conversation.scrollTop = el.conversation.scrollHeight;
    return div;
  }

  // ---- Doctors panel --------------------------------------------------------
  function renderDoctors() {
    el.doctors.innerHTML = "";
    state.doctors.forEach((d, i) => {
      const li = document.createElement("li");
      li.className = "doctor";
      const initials = d.name.replace(/^Dr\.\s*/, "").split(" ").map((w) => w[0]).slice(0, 2).join("");
      const av = document.createElement("div");
      av.className = "doctor-avatar";
      av.style.background = AVATAR_COLORS[i % AVATAR_COLORS.length];
      av.textContent = initials;
      const info = document.createElement("div");
      info.className = "doctor-info";
      info.innerHTML = `<span class="doctor-name"></span><span class="doctor-dept"></span>`;
      info.querySelector(".doctor-name").textContent = d.name;
      info.querySelector(".doctor-dept").textContent = d.dept;
      li.append(av, info);
      el.doctors.appendChild(li);
    });
  }

  // ---- Calendar rendering ---------------------------------------------------
  function renderCalendar(bookingTime = null) {
    el.slots.innerHTML = "";
    for (const slot of state.calendar) {
      const li = document.createElement("li");
      li.className = `slot ${slot.taken ? "taken" : "open"}`;
      if (slot.time === bookingTime) li.classList.add("booking");

      const time = document.createElement("span");
      time.className = "slot-time";
      time.textContent = slot.time;
      const mark = document.createElement("span");
      mark.className = "slot-mark";
      mark.textContent = slot.taken ? "▣" : "▢";

      const body = document.createElement("span");
      body.className = "slot-body";
      const name = document.createElement("span");
      name.className = "slot-name";
      name.textContent = slot.taken ? slot.name || "booked" : "open";
      body.appendChild(name);
      if (slot.taken && slot.doctor) {
        const doc = document.createElement("span");
        doc.className = "slot-doctor";
        doc.textContent = slot.doctor;
        body.appendChild(doc);
      }
      li.append(time, mark, body);
      el.slots.appendChild(li);
    }
  }

  // ---- Action + meta protocol ----------------------------------------------
  const ACTION_RE = /\[\[ACTION\]\]\s*(\{.*?\})/s;
  const META_RE = /\[\[META\]\]\s*(\{.*?\})/s;
  function parseReply(reply) {
    // spoken text is everything before the first hidden marker
    const idx = reply.indexOf("[[");
    const spoken = (idx >= 0 ? reply.slice(0, idx) : reply).trim();
    let action = null, meta = null;
    const am = reply.match(ACTION_RE);
    if (am) { try { action = JSON.parse(am[1]); } catch (_) {} }
    const mm = reply.match(META_RE);
    if (mm) { try { meta = JSON.parse(mm[1]); } catch (_) {} }
    return { spoken, action, meta };
  }
  function displayText(partial) {
    // strip any (even partial) hidden marker while streaming
    const idx = partial.indexOf("[[");
    return (idx >= 0 ? partial.slice(0, idx) : partial).trim();
  }

  // ---- Sentiment + escalation ----------------------------------------------
  const MOODS = { calm: "calm", concerned: "concerned", frustrated: "frustrated", urgent: "urgent" };
  function applyMeta(meta) {
    if (!meta || typeof meta !== "object") return;
    const mood = MOODS[meta.sentiment] || "calm";
    el.sentiment.setAttribute("data-mood", mood);
    el.sentimentText.textContent = mood;
    if (state.currentCall) state.currentCall.sentiment = mood;
    if (meta.handoff) {
      state.currentCall && (state.currentCall.escalated = true);
      el.escalation.classList.add("show");
      clearTimeout(applyMeta._t);
      applyMeta._t = setTimeout(() => el.escalation.classList.remove("show"), 6000);
    }
  }

  function applyAction(action) {
    if (!action || typeof action !== "object") return;
    const find = (t) => state.calendar.find((s) => s.time === t);

    if (action.type === "book") {
      const slot = find(action.time);
      if (slot && !slot.taken) {
        slot.taken = true;
        slot.name = action.name || "booked";
        slot.doctor = action.doctor || "";
        flashBooking(action.time);
        state.bookings++;
        updateStats();
        showConfirm(action);
        if (state.currentCall) state.currentCall.booking = { name: action.name, time: action.time, doctor: action.doctor, reason: action.reason };
      }
    } else if (action.type === "cancel") {
      const slot = find(action.time);
      if (slot && slot.taken) { slot.taken = false; slot.name = ""; slot.doctor = ""; renderCalendar(); }
    } else if (action.type === "reschedule") {
      const from = find(action.fromTime);
      const to = find(action.time);
      if (from && from.taken && to && !to.taken) {
        to.taken = true;
        to.name = action.name || from.name;
        to.doctor = action.doctor || from.doctor;
        from.taken = false; from.name = ""; from.doctor = "";
        flashBooking(action.time);
        showConfirm(action);
      }
    }
  }

  function flashBooking(time) {
    renderCalendar(time);
    setTimeout(() => renderCalendar(), 450);
  }

  function showConfirm(action) {
    const title = action.type === "reschedule" ? "Appointment rescheduled" : "Appointment booked";
    const parts = [];
    if (action.name) parts.push(action.name);
    if (action.time) parts.push(action.time);
    if (action.doctor) parts.push(action.doctor);
    el.confirmTitle.textContent = title;
    el.confirmDetail.textContent = parts.join(" · ");
    el.confirmCard.classList.add("show");
    clearTimeout(showConfirm._t);
    showConfirm._t = setTimeout(() => el.confirmCard.classList.remove("show"), 4200);
  }

  // ---- Text-to-speech (ElevenLabs → browser fallback) ----------------------
  let currentAudio = null;

  function stopSpeaking() {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  }

  async function speak(text) {
    if (!text) { setState("idle"); return; }
    stopSpeaking();
    setState("speaking");

    // Use ElevenLabs when configured AND it covers this language; otherwise browser voice.
    if (state.ttsMode === "elevenlabs" && (state.elevenLangs || []).includes(state.lang)) {
      try {
        const r = await fetch("/api/tts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text, language: state.lang }),
        });
        if (r.ok) {
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          await new Promise((resolve) => {
            const audio = new Audio(url);
            currentAudio = audio;
            audio.onended = audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
            audio.play().catch(() => resolve());
          });
          currentAudio = null;
          setState("idle");
          return;
        }
      } catch (_) { /* fall through to browser voice */ }
    }

    // Browser voice fallback.
    if (!("speechSynthesis" in window)) { setState("idle"); return; }
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANGS[state.lang].speech;
      const v = pickVoice(u.lang);
      if (v) u.voice = v;
      u.onend = u.onerror = finish;
      // Watchdog: some browsers never fire onend (or have no voice engine).
      const est = Math.max(2500, Math.min(15000, text.length * 90 + 1500));
      setTimeout(finish, est);
      try { window.speechSynthesis.speak(u); } catch (_) { finish(); }
    });
    setState("idle");
  }

  function pickVoice(lang) {
    const voices = window.speechSynthesis.getVoices() || [];
    const base = lang.split("-")[0];
    return voices.find((v) => v.lang === lang) || voices.find((v) => v.lang && v.lang.startsWith(base)) || null;
  }
  if ("speechSynthesis" in window) window.speechSynthesis.onvoiceschanged = () => {};

  // ---- Streaming chat -------------------------------------------------------
  async function sendToAgent(userText) {
    if (state.busy) return;
    state.busy = true;
    if (!state.currentCall) state.currentCall = newCall();
    state.messages.push({ role: "user", content: userText });
    setState("thinking");
    setCaption("…");
    const t0 = performance.now();

    const bubble = addBubble("assistant", "");
    let full = "";

    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: state.messages,
          calendar: state.calendar,
          language: state.lang,
        }),
      });

      if (!resp.ok) {
        const e = await resp.json().catch(() => ({ error: "Request failed." }));
        throw new Error(e.error || "Request failed.");
      }

      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          let obj;
          try { obj = JSON.parse(line); } catch (_) { continue; }
          if (obj.t) {
            full += obj.t;
            const shown = displayText(full);
            bubble.textContent = shown;
            setCaption(shown);
            el.conversation.scrollTop = el.conversation.scrollHeight;
          } else if (obj.error) {
            throw new Error(obj.error);
          }
        }
      }

      state.messages.push({ role: "assistant", content: full });
      const { spoken, action, meta } = parseReply(full);
      bubble.textContent = spoken;
      setCaption(spoken);
      applyAction(action);
      applyMeta(meta);

      state.turns++;
      if (state.currentCall) state.currentCall.turns++;
      state.latencies.push(performance.now() - t0);
      updateStats();
      persistCurrentCall(); // keep the dashboard in sync as the call unfolds

      await speak(spoken);
    } catch (err) {
      console.error(err);
      bubble.remove();
      addBubble("assistant", `⚠ ${err.message} You can keep typing, or try Demo mode.`, { error: true });
      setCaption("");
      setState("idle");
    } finally {
      state.busy = false;
      maybeAutoListen();
    }
  }

  // ---- Speech recognition (voice in) ---------------------------------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let interimBubble = null;

  function buildRecognition() {
    if (!SR) return null;
    const r = new SR();
    r.continuous = false;
    r.interimResults = true;
    r.lang = LANGS[state.lang].speech;

    r.onstart = () => {
      state.listening = true;
      el.micBtn.classList.add("listening");
      el.micLabel.textContent = "Listening…";
      setState("listening");
      startAmplitude();
    };
    r.onresult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t; else interim += t;
      }
      if (interim) {
        if (!interimBubble) interimBubble = addBubble("user", interim, { interim: true });
        else interimBubble.textContent = interim;
      }
      if (final) {
        if (interimBubble) { interimBubble.textContent = final; interimBubble.classList.remove("interim"); interimBubble = null; }
        else addBubble("user", final);
        sendToAgent(final.trim());
      }
    };
    r.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") {
        addBubble("assistant", "⚠ Mic unavailable here — use the text box, or open localhost:3000 in Chrome.", { error: true });
      }
    };
    r.onend = () => {
      state.listening = false;
      el.micBtn.classList.remove("listening");
      el.micLabel.textContent = LANGS[state.lang].mic;
      stopAmplitude();
      if (interimBubble) { interimBubble.remove(); interimBubble = null; }
      if (el.orb.getAttribute("data-state") === "listening") setState("idle");
    };
    return r;
  }

  function startRecognition() {
    if (!SR) {
      addBubble("assistant", "⚠ This view has no speech recognition — use Chrome, or type below.", { error: true });
      return;
    }
    stopSpeaking(); // barge-in: cut off any current speech
    recognition = buildRecognition();
    try { recognition.start(); } catch (_) {}
  }

  function toggleMic() {
    if (state.listening) { recognition && recognition.stop(); return; }
    startRecognition();
  }

  function maybeAutoListen() {
    if (state.auto && SR && !state.busy && !state.demoRunning && !state.listening) {
      setTimeout(() => { if (state.auto && !state.busy && !state.listening) startRecognition(); }, 400);
    }
  }

  // ---- Live mic amplitude → orb --------------------------------------------
  let audioCtx = null, analyser = null, micStream = null, rafId = null;
  async function startAmplitude() {
    try {
      if (!navigator.mediaDevices || !window.AudioContext) throw new Error("no audio api");
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(micStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      el.orb.classList.remove("pulse-fallback");
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        const amp = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
        el.orb.style.setProperty("--amp", amp.toFixed(3));
        rafId = requestAnimationFrame(loop);
      };
      loop();
    } catch (_) {
      el.orb.classList.add("pulse-fallback");
    }
  }
  function stopAmplitude() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    el.orb.style.setProperty("--amp", "0");
    el.orb.classList.remove("pulse-fallback");
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    analyser = null;
  }

  // ---- Language toggle ------------------------------------------------------
  function setLang(lang) {
    if (!LANGS[lang]) return;
    state.lang = lang;
    el.body.setAttribute("data-lang", lang);
    el.body.dir = LANGS[lang].dir;
    el.typedInput.placeholder = LANGS[lang].typed;
    if (!state.listening) el.micLabel.textContent = LANGS[lang].mic;
    if (!state.messages.length) setCaption(LANGS[lang].hint);
    el.langToggle.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.lang === lang));
  }

  // ---- Hands-free toggle ----------------------------------------------------
  function toggleAuto() {
    state.auto = !state.auto;
    el.autoBtn.setAttribute("aria-pressed", String(state.auto));
    if (state.auto) maybeAutoListen();
  }

  // ---- Reset ----------------------------------------------------------------
  function resetDemo() {
    if (recognition && state.listening) recognition.stop();
    stopSpeaking();
    state.demoRunning = false;
    state.messages = [];
    state.calendar = initialCalendar();
    state.busy = false;
    state.latencies = [];
    state.turns = 0;
    state.bookings = 0;
    state.currentCall = null;
    el.conversation.innerHTML = "";
    el.confirmCard.classList.remove("show");
    el.escalation.classList.remove("show");
    resetSentiment();
    renderCalendar();
    updateStats();
    setCaption(LANGS[state.lang].hint);
    setState("idle");
  }

  function resetSentiment() {
    el.sentiment.setAttribute("data-mood", "calm");
    el.sentimentText.textContent = "calm";
  }

  // ---- End call + post-call summary ----------------------------------------
  const LANG_LABEL = { en: "English", ar: "Arabic", hi: "Hindi", ur: "Urdu", tl: "Filipino", ml: "Malayalam", ru: "Russian", fr: "French" };
  function startNewCall() {
    state.messages = [];
    state.currentCall = null;
    el.conversation.innerHTML = "";
    el.confirmCard.classList.remove("show");
    el.escalation.classList.remove("show");
    resetSentiment();
    setCaption(LANGS[state.lang].hint);
    setState("idle");
  }

  function endCall() {
    const c = state.currentCall;
    if (!c || (!c.turns && !c.booking)) { startNewCall(); return; }
    const rec = persistCurrentCall();
    showSummary(rec);
  }

  function showSummary(rec) {
    const outcome = rec.booking
      ? `Booked — ${rec.booking.name || "patient"} at ${rec.booking.time}${rec.booking.doctor ? " with " + rec.booking.doctor : ""}`
      : rec.escalated ? "Escalated to a team member" : "No booking made";
    const rows = [
      ["Outcome", outcome],
      ["Reason", rec.booking && rec.booking.reason ? rec.booking.reason : "—"],
      ["Language", LANG_LABEL[rec.language] || rec.language],
      ["Caller mood", rec.sentiment],
      ["Turns", String(rec.turns)],
      ["Duration", rec.durationSec + "s"],
    ];
    el.summaryBody.innerHTML = rows
      .map((r) => `<div class="summary-row"><span>${r[0]}</span><b></b></div>`)
      .join("");
    el.summaryBody.querySelectorAll(".summary-row b").forEach((b, i) => (b.textContent = rows[i][1]));
    el.summaryOverlay.classList.add("show");
  }
  function closeSummary() { el.summaryOverlay.classList.remove("show"); }

  // ---- Scripted Demo Mode (no API, works without credits) ------------------
  const DEMO = {
    en: [
      { who: "user", text: "Hi, my name is Ahmed. I have a bad toothache." },
      { who: "agent", text: "Hello Ahmed, so sorry to hear that. For a toothache I'd book you with Dr. Omar Haddad in Dentistry. He has 10:00 open today — shall I take it?" },
      { who: "user", text: "Yes, 10 o'clock works." },
      { who: "agent", text: "Done — you're booked with Dr. Omar Haddad at 10:00 today. See you soon, Ahmed!", action: { type: "book", name: "Ahmed", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    ar: [
      { who: "user", text: "هلا، اسمي أحمد. عندي وجع أسنان قوي." },
      { who: "agent", text: "هلا أحمد، سلامتك. لوجع الأسنان بحجز لك موعد مع الدكتور عمر حداد في قسم الأسنان. عندنا موعد فاضي الساعة 10:00 اليوم، أحجزه لك؟" },
      { who: "user", text: "إي، الساعة عشر مناسبة." },
      { who: "agent", text: "تمام — حجزت لك مع الدكتور عمر حداد الساعة 10:00 اليوم. نشوفك قريب يا أحمد!", action: { type: "book", name: "أحمد", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    hi: [
      { who: "user", text: "नमस्ते, मेरा नाम राहुल है। मेरे दाँत में बहुत दर्द है।" },
      { who: "agent", text: "नमस्ते राहुल, सुनकर दुख हुआ। दाँत के दर्द के लिए मैं आपको डेंटिस्ट्री में डॉ. ओमर हद्दाद के साथ बुक करती हूँ। आज 10:00 बजे खाली है — बुक कर दूँ?" },
      { who: "user", text: "हाँ, दस बजे ठीक है।" },
      { who: "agent", text: "हो गया — आज 10:00 बजे डॉ. ओमर हद्दाद के साथ आपकी अपॉइंटमेंट बुक है। जल्द मिलते हैं, राहुल!", action: { type: "book", name: "राहुल", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    ur: [
      { who: "user", text: "ہیلو، میرا نام احمد ہے۔ میرے دانت میں شدید درد ہے۔" },
      { who: "agent", text: "ہیلو احمد، سن کر افسوس ہوا۔ دانت کے درد کے لیے میں آپ کو ڈینٹسٹری میں ڈاکٹر عمر حداد کے ساتھ بُک کرتی ہوں۔ آج 10:00 بجے خالی ہے، بُک کر دوں؟" },
      { who: "user", text: "جی ہاں، دس بجے ٹھیک ہے۔" },
      { who: "agent", text: "ہو گیا — آج 10:00 بجے ڈاکٹر عمر حداد کے ساتھ آپ کی اپائنٹمنٹ بُک ہے۔ جلد ملتے ہیں، احمد!", action: { type: "book", name: "احمد", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    tl: [
      { who: "user", text: "Kumusta, ako si Ahmed. Sobrang sakit ng ngipin ko." },
      { who: "agent", text: "Kumusta Ahmed, ikinalulungkot ko. Para sa sakit ng ngipin, ipapa-book kita kay Dr. Omar Haddad sa Dentistry. May bakante siya ngayon sa 10:00 — gusto mo bang kunin ito?" },
      { who: "user", text: "Oo, okay ang alas-diyes." },
      { who: "agent", text: "Tapos na — naka-book ka na kay Dr. Omar Haddad ngayong 10:00. Kita tayo, Ahmed!", action: { type: "book", name: "Ahmed", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    ml: [
      { who: "user", text: "നമസ്കാരം, എന്റെ പേര് അഹമ്മദ്. എനിക്ക് പല്ലിന് കടുത്ത വേദനയുണ്ട്." },
      { who: "agent", text: "നമസ്കാരം അഹമ്മദ്, കേട്ടതില്‍ വിഷമമുണ്ട്. പല്ലുവേദനയ്ക്ക് ഞാന്‍ താങ്കളെ ഡെന്റിസ്ട്രിയില്‍ ഡോ. ഒമര്‍ ഹദ്ദാദിനൊപ്പം ബുക്ക് ചെയ്യാം. ഇന്ന് 10:00-ന് ഒഴിവുണ്ട് — ബുക്ക് ചെയ്യട്ടെ?" },
      { who: "user", text: "അതെ, പത്ത് മണി ശരിയാണ്." },
      { who: "agent", text: "കഴിഞ്ഞു — ഇന്ന് 10:00-ന് ഡോ. ഒമര്‍ ഹദ്ദാദിനൊപ്പം അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്തു. വീണ്ടും കാണാം, അഹമ്മദ്!", action: { type: "book", name: "അഹമ്മദ്", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    ru: [
      { who: "user", text: "Здравствуйте, меня зовут Ахмед. У меня сильно болит зуб." },
      { who: "agent", text: "Здравствуйте, Ахмед, сочувствую. При зубной боли я запишу вас к доктору Омару Хаддаду в стоматологию. Сегодня свободно в 10:00 — записать?" },
      { who: "user", text: "Да, десять часов подходит." },
      { who: "agent", text: "Готово — вы записаны к доктору Омару Хаддаду сегодня на 10:00. До встречи, Ахмед!", action: { type: "book", name: "Ахмед", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
    fr: [
      { who: "user", text: "Bonjour, je m'appelle Ahmed. J'ai une forte rage de dents." },
      { who: "agent", text: "Bonjour Ahmed, désolée de l'apprendre. Pour une rage de dents, je vous prends rendez-vous avec le Dr Omar Haddad en dentisterie. Il a 10h00 de libre aujourd'hui — je réserve ?" },
      { who: "user", text: "Oui, dix heures c'est parfait." },
      { who: "agent", text: "C'est fait — vous avez rendez-vous avec le Dr Omar Haddad aujourd'hui à 10h00. À bientôt, Ahmed !", action: { type: "book", name: "Ahmed", time: "10:00", doctor: "Dr. Omar Haddad", reason: "toothache" } },
    ],
  };

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function playDemo() {
    if (state.demoRunning) { state.demoRunning = false; return; }
    resetDemo();
    state.demoRunning = true;
    state.currentCall = newCall();
    el.demoBtn.textContent = "■ Stop demo";
    const script = DEMO[state.lang] || DEMO.en;

    for (const step of script) {
      if (!state.demoRunning) break;
      if (step.who === "user") {
        setState("listening");
        addBubble("user", step.text);
        await wait(1000);
      } else {
        setState("thinking");
        await wait(700);
        // type it out for a live feel
        const bubble = addBubble("assistant", "");
        for (let i = 0; i < step.text.length; i++) {
          if (!state.demoRunning) break;
          bubble.textContent = step.text.slice(0, i + 1);
          setCaption(bubble.textContent);
          el.conversation.scrollTop = el.conversation.scrollHeight;
          await wait(16);
        }
        if (step.action) applyAction(step.action);
        state.turns++;
        if (state.currentCall) state.currentCall.turns++;
        updateStats();
        persistCurrentCall();
        if (state.demoRunning) await speak(step.text);
        await wait(500);
      }
    }
    state.demoRunning = false;
    el.demoBtn.textContent = "▶ Play demo";
    setState("idle");
    if (state.currentCall && state.currentCall.booking) endCall();
  }

  // ---- Wiring ---------------------------------------------------------------
  el.micBtn.addEventListener("click", toggleMic);
  el.autoBtn.addEventListener("click", toggleAuto);
  el.demoBtn.addEventListener("click", playDemo);
  el.endCallBtn.addEventListener("click", endCall);
  el.resetBtn.addEventListener("click", resetDemo);
  el.summaryClose.addEventListener("click", closeSummary);
  el.summaryDone.addEventListener("click", () => { closeSummary(); startNewCall(); });
  el.langToggle.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-lang]");
    if (btn) setLang(btn.dataset.lang);
  });
  el.typedForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = el.typedInput.value.trim();
    if (!text) return;
    el.typedInput.value = "";
    addBubble("user", text);
    sendToAgent(text);
  });

  // ---- Boot -----------------------------------------------------------------
  async function boot() {
    state.currentCall = null;
    seedSampleCalls();
    setLang("en");
    renderCalendar();
    updateStats();
    setState("idle");
    try {
      const cfg = await (await fetch("/api/config")).json();
      state.doctors = cfg.doctors || [];
      state.ttsMode = cfg.tts || "browser";
      state.elevenLangs = cfg.elevenLangs || [];
    } catch (_) {
      state.doctors = [
        { name: "Dr. Sara Khan", dept: "General Practice" },
        { name: "Dr. Omar Haddad", dept: "Dentistry" },
        { name: "Dr. Priya Nair", dept: "Pediatrics" },
        { name: "Dr. Layla Mansour", dept: "Dermatology" },
      ];
    }
    renderDoctors();
  }
  boot();
})();
