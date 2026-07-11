/* ============================================================
   Lahja — launch film engine + generative cinematic score
   (all audio synthesized in-browser → copyright-free, LinkedIn-safe)
   ============================================================ */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const stage = $("#stage");
  const scenesWrap = $("#scenes");
  const allScenes = [...document.querySelectorAll(".scene")];
  const startScreen = $("#startScreen");
  const hud = $("#hud");
  const endBar = $("#endBar");
  const progressFill = $("#progressFill");
  const langCycle = $("#langCycle");

  const sceneClass = (el) => [...el.classList].find((c) => c.startsWith("s-"));

  let idx = -1, sceneStart = 0, elapsedBefore = 0, timer = null, rafId = null, playing = false, langTimer = null;
  let lengthMode = "full";
  let playlist = [];
  let total = 0;

  // ---- Animated hero wave ---------------------------------------------------
  const wlines = [
    { el: document.querySelector(".f1"), amp: 40, freq: 2.0, speed: 1.4 },
    { el: document.querySelector(".f2"), amp: 56, freq: 1.5, speed: -1.0 },
    { el: document.querySelector(".f3"), amp: 30, freq: 2.8, speed: 1.9 },
  ].filter((l) => l.el);
  const WV = 600, MID = 100;
  function wavePath(t, amp, freq, speed) {
    let d = "";
    for (let x = 0; x <= WV; x += 12) {
      const p = (x / WV) * Math.PI * 2 * freq + t * speed;
      const taper = Math.sin((x / WV) * Math.PI);
      d += (x === 0 ? "M" : "L") + x.toFixed(1) + " " + (MID + Math.sin(p) * amp * taper).toFixed(1) + " ";
    }
    return d;
  }
  (function animateWave(ts) {
    const t = (ts || 0) / 1000;
    for (const l of wlines) l.el.setAttribute("d", wavePath(t, l.amp, l.freq, l.speed));
    requestAnimationFrame(animateWave);
  })();

  // ---- Language cycle -------------------------------------------------------
  const GREETINGS = ["Hello", "مرحبا", "नमस्ते", "ہیلو", "Kumusta", "നമസ്കാരം", "Здравствуйте", "Bonjour"];
  function startLangCycle() {
    let i = 0;
    langCycle.textContent = GREETINGS[0];
    langTimer = setInterval(() => {
      i = (i + 1) % GREETINGS.length;
      langCycle.textContent = GREETINGS[i];
      langCycle.classList.remove("swap"); void langCycle.offsetWidth; langCycle.classList.add("swap");
    }, 480);
  }
  function stopLangCycle() { clearInterval(langTimer); langTimer = null; }

  // ========================================================================
  //  Generative cinematic score
  // ========================================================================
  const Music = (() => {
    let ac = null, master = null, verb = null, comp = null, muted = false;
    let padGain = null, padOscs = [], bassOsc = null, bassGain = null;
    const BPM = 84, STEP = 60 / BPM / 4;
    let step = 0, nextTime = 0, schedTimer = null;
    let state = { chord: "Am", intensity: 0.25, arp: false, pulse: false };

    const CHORDS = {
      Am: { root: 110.0, pad: [220.0, 261.63, 329.63] },
      F:  { root: 87.31, pad: [174.61, 220.0, 261.63] },
      C:  { root: 130.81, pad: [261.63, 329.63, 392.0] },
      G:  { root: 98.0, pad: [196.0, 246.94, 293.66] },
    };

    const BY_CLASS = {
      "s-hook":       { chord: "Am", intensity: 0.3,  arp: false, pulse: false, fx: "hook" },
      "s-open":       { chord: "Am", intensity: 0.3,  arp: false, pulse: false },
      "s-problem":    { chord: "Am", intensity: 0.36, arp: false, pulse: false },
      "s-reveal":     { chord: "C",  intensity: 0.7,  arp: true,  pulse: false, fx: "reveal" },
      "s-lang":       { chord: "G",  intensity: 0.72, arp: true,  pulse: true },
      "s-understand": { chord: "Am", intensity: 0.74, arp: true,  pulse: true },
      "s-book":       { chord: "F",  intensity: 0.82, arp: true,  pulse: true, fx: "bell" },
      "s-always":     { chord: "C",  intensity: 1.0,  arp: true,  pulse: true, fx: "peak" },
      "s-close":      { chord: "C",  intensity: 0.5,  arp: false, pulse: false, fx: "close" },
    };

    function makeReverb() {
      const len = ac.sampleRate * 2.4;
      const buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
      const cv = ac.createConvolver(); cv.buffer = buf; return cv;
    }
    function init() {
      if (ac) return;
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0;
      comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
      verb = makeReverb();
      const verbGain = ac.createGain(); verbGain.gain.value = 0.32;
      verb.connect(verbGain); verbGain.connect(comp);
      comp.connect(master); master.connect(ac.destination);
      padGain = ac.createGain(); padGain.gain.value = 0.0;
      const padLP = ac.createBiquadFilter(); padLP.type = "lowpass"; padLP.frequency.value = 1200;
      padGain.connect(padLP); padLP.connect(comp); padLP.connect(verb);
      CHORDS[state.chord].pad.forEach((f, i) => {
        const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = (i - 1) * 6;
        const g = ac.createGain(); g.gain.value = 0.05; o.connect(g); g.connect(padGain); o.start();
        padOscs.push({ o, g, base: f });
      });
      bassGain = ac.createGain(); bassGain.gain.value = 0.0;
      const bassLP = ac.createBiquadFilter(); bassLP.type = "lowpass"; bassLP.frequency.value = 400;
      bassGain.connect(bassLP); bassLP.connect(comp);
      bassOsc = ac.createOscillator(); bassOsc.type = "sine"; bassOsc.frequency.value = CHORDS[state.chord].root;
      bassOsc.connect(bassGain); bassOsc.start();
    }
    function note(freq, t, dur, peak, type, wet) {
      const o = ac.createOscillator(); o.type = type || "triangle"; o.frequency.value = freq;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(comp); if (wet) g.connect(verb);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function riser() {
      const n = ac.createBufferSource();
      const len = ac.sampleRate * 2.6; const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = buf;
      const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(300, ac.currentTime); bp.frequency.exponentialRampToValueAtTime(5000, ac.currentTime + 2.4);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0, ac.currentTime);
      g.gain.linearRampToValueAtTime(0.12, ac.currentTime + 2.2); g.gain.linearRampToValueAtTime(0.0, ac.currentTime + 2.6);
      n.connect(bp); bp.connect(g); g.connect(verb); g.connect(comp); n.start(); n.stop(ac.currentTime + 2.7);
    }
    function boom() {
      const o = ac.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(120, ac.currentTime); o.frequency.exponentialRampToValueAtTime(45, ac.currentTime + 0.9);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0, ac.currentTime);
      g.gain.linearRampToValueAtTime(0.5, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.6);
      o.connect(g); g.connect(comp); o.start(); o.stop(ac.currentTime + 1.7);
    }
    function hookHit() {
      const o = ac.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(70, ac.currentTime); o.frequency.exponentialRampToValueAtTime(40, ac.currentTime + 1.2);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0, ac.currentTime);
      g.gain.linearRampToValueAtTime(0.32, ac.currentTime + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.5);
      o.connect(g); g.connect(comp); g.connect(verb); o.start(); o.stop(ac.currentTime + 1.6);
    }
    function bell(mult) {
      const f = CHORDS[state.chord].root * (mult || 4);
      note(f, ac.currentTime + 0.01, 2.2, 0.14, "sine", true);
      note(f * 1.5, ac.currentTime + 0.02, 1.8, 0.07, "sine", true);
    }
    function shimmer() {
      CHORDS[state.chord].pad.map((f) => f * 2).forEach((f, i) => note(f, ac.currentTime + 0.05 + i * 0.14, 2.4, 0.09, "sine", true));
    }
    function setChord(name) {
      state.chord = name; const ch = CHORDS[name]; if (!ch || !ac) return;
      const t = ac.currentTime;
      padOscs.forEach((p, i) => p.o.frequency.setTargetAtTime(ch.pad[i], t, 0.4));
      if (bassOsc) bassOsc.frequency.setTargetAtTime(ch.root, t, 0.3);
    }
    function applyLevels() {
      if (!ac) return; const t = ac.currentTime;
      padGain.gain.setTargetAtTime(0.16 * (0.5 + state.intensity * 0.6), t, 0.6);
      bassGain.gain.setTargetAtTime(0.22 * state.intensity, t, 0.4);
    }
    function scheduler() {
      while (nextTime < ac.currentTime + 0.12) {
        const beat = step % 4, sixteenth = step % 16;
        if (state.arp && sixteenth % 2 === 0) {
          const pool = CHORDS[state.chord].pad;
          const arp = [pool[0], pool[1], pool[2], pool[2] * 1.5, pool[1], pool[0]];
          note(arp[(step / 2 | 0) % arp.length] * 2, nextTime, 0.5, 0.05 * state.intensity, "triangle", true);
        }
        if (state.pulse && beat === 0) {
          const o = ac.createOscillator(); o.type = "sine";
          o.frequency.setValueAtTime(140, nextTime); o.frequency.exponentialRampToValueAtTime(55, nextTime + 0.14);
          const g = ac.createGain(); g.gain.setValueAtTime(0.18 * state.intensity, nextTime);
          g.gain.exponentialRampToValueAtTime(0.0001, nextTime + 0.2);
          o.connect(g); g.connect(comp); o.start(nextTime); o.stop(nextTime + 0.25);
        }
        nextTime += STEP; step++;
      }
      schedTimer = setTimeout(scheduler, 25);
    }
    return {
      start() {
        init(); if (ac.state === "suspended") ac.resume();
        step = 0; nextTime = ac.currentTime + 0.05; clearTimeout(schedTimer); scheduler();
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.linearRampToValueAtTime(muted ? 0 : 0.85, ac.currentTime + 2.2);
      },
      setScene(cls) {
        const m = BY_CLASS[cls]; if (!m || !ac) return;
        state.intensity = m.intensity; state.arp = m.arp; state.pulse = m.pulse;
        setChord(m.chord); applyLevels();
        if (m.fx === "hook") hookHit();
        else if (m.fx === "reveal") { riser(); setTimeout(boom, 1900); setTimeout(() => bell(4), 2100); }
        else if (m.fx === "bell") bell(4);
        else if (m.fx === "peak") { bell(4); setTimeout(() => bell(6), 300); }
        else if (m.fx === "close") shimmer();
      },
      toggle() {
        muted = !muted; $("#soundBtn").textContent = muted ? "🔈" : "🔊";
        if (master && ac) master.gain.linearRampToValueAtTime(muted ? 0 : 0.85, ac.currentTime + 0.4);
      },
      stop() { if (master && ac) master.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2); clearTimeout(schedTimer); },
    };
  })();

  // ---- Playlist (full film or 15s cut) --------------------------------------
  const SHORT = [
    { sel: ".s-hook", dur: 3000 },
    { sel: ".s-reveal", dur: 4600 },
    { sel: ".s-lang", dur: 4000 },
    { sel: ".s-understand", dur: 3000 },
    { sel: ".s-book", dur: 4400 },
    { sel: ".s-always", dur: 3200 },
    { sel: ".s-close", dur: 4800 },
  ]; // ≈ 27s
  function buildPlaylist() {
    if (lengthMode === "short") {
      playlist = SHORT.map((s) => ({ el: document.querySelector(s.sel), dur: s.dur })).filter((p) => p.el);
    } else {
      playlist = allScenes.map((el) => ({ el, dur: parseInt(el.dataset.dur, 10) || 4000 }));
    }
    total = playlist.reduce((a, p) => a + p.dur, 0);
  }

  // ---- Timeline -------------------------------------------------------------
  function showScene(i) {
    const el = playlist[i].el;
    allScenes.forEach((s) => s.classList.toggle("is-active", s === el));
    stopLangCycle();
    if (el.classList.contains("s-lang")) startLangCycle();
    Music.setScene(sceneClass(el));
  }
  function next() {
    idx++;
    if (idx >= playlist.length) return endFilm();
    elapsedBefore = playlist.slice(0, idx).reduce((a, p) => a + p.dur, 0);
    sceneStart = performance.now();
    showScene(idx);
    clearTimeout(timer);
    timer = setTimeout(next, playlist[idx].dur);
  }
  function progress() {
    if (playing) progressFill.style.width = Math.min(100, ((elapsedBefore + (performance.now() - sceneStart)) / total) * 100) + "%";
    rafId = requestAnimationFrame(progress);
  }
  function play() {
    buildPlaylist();
    startScreen.classList.add("hide");
    scenesWrap.hidden = false; hud.hidden = false;
    endBar.hidden = true; endBar.classList.remove("show");
    Music.start();
    playing = true; idx = -1; next();
    if (!rafId) progress();
  }
  function skip() { if (!playing) return; clearTimeout(timer); next(); }
  function endFilm() {
    playing = false; clearTimeout(timer);
    progressFill.style.width = "100%";
    playlist[playlist.length - 1].el.classList.add("is-active");
    Music.stop();
    endBar.hidden = false; requestAnimationFrame(() => endBar.classList.add("show"));
  }
  function replay() { endBar.classList.remove("show"); endBar.hidden = true; play(); }

  // ---- Controls -------------------------------------------------------------
  $("#playBtn").addEventListener("click", play);
  $("#skipBtn").addEventListener("click", skip);
  $("#replayBtn").addEventListener("click", replay);
  $("#soundBtn").addEventListener("click", () => Music.toggle());
  $("#formatPick").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-format]"); if (!b) return;
    stage.dataset.format = b.dataset.format;
    $("#formatPick").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  });
  $("#lengthPick").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]"); if (!b) return;
    lengthMode = b.dataset.mode;
    $("#lengthPick").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "f" || e.key === "F") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen().catch(() => {});
    } else if (e.key === "ArrowRight") skip();
    else if (e.key === " " && !playing && !startScreen.classList.contains("hide")) { e.preventDefault(); play(); }
  });
})();
