/* ============================================================
   Lahja — landing page interactions
   ============================================================ */
(() => {
  "use strict";

  // ---- Sticky nav background on scroll --------------------------------------
  const nav = document.getElementById("nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 20);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // ---- Mobile menu toggle ---------------------------------------------------
  const toggle = document.getElementById("navToggle");
  toggle.addEventListener("click", () => nav.classList.toggle("open"));
  document.querySelectorAll(".nav-links a").forEach((a) =>
    a.addEventListener("click", () => nav.classList.remove("open"))
  );

  // ---- Reveal on scroll -----------------------------------------------------
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  // ---- Animated voice waves (hero) ------------------------------------------
  const W = 600, H = 220, MID = H / 2;
  const lines = [
    { el: document.querySelector(".w1"), amp: 46, freq: 2.1, speed: 1.4 },
    { el: document.querySelector(".w2"), amp: 62, freq: 1.5, speed: -1.0 },
    { el: document.querySelector(".w3"), amp: 34, freq: 3.0, speed: 1.9 },
  ].filter((l) => l.el);

  function buildPath(t, amp, freq, speed) {
    let d = "";
    const step = 12;
    for (let x = 0; x <= W; x += step) {
      const p = (x / W) * Math.PI * 2 * freq + t * speed;
      // taper amplitude toward the edges for a natural ribbon look
      const taper = Math.sin((x / W) * Math.PI);
      const y = MID + Math.sin(p) * amp * taper;
      d += (x === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1) + " ";
    }
    return d;
  }

  let raf = null;
  function animateWaves(ts) {
    const t = ts / 1000;
    for (const l of lines) l.el.setAttribute("d", buildPath(t, l.amp, l.freq, l.speed));
    raf = requestAnimationFrame(animateWaves);
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (lines.length) {
    if (reduce) {
      for (const l of lines) l.el.setAttribute("d", buildPath(0, l.amp, l.freq, l.speed));
    } else {
      raf = requestAnimationFrame(animateWaves);
    }
  }

  // ---- Rotating typed caption ----------------------------------------------
  const typeline = document.getElementById("typeline");
  if (typeline && !reduce) {
    const phrases = [
      '"Good morning — how can I help you today?"',
      '"صباح الخير، كيف أقدر أساعدك؟"',
      '"नमस्ते, मैं आपकी क्या मदद कर सकती हूँ?"',
      '"You\'re booked with Dr. Khan at 10:30 — see you soon!"',
    ];
    let pi = 0, ci = 0, deleting = false;
    function tick() {
      const full = phrases[pi];
      ci += deleting ? -1 : 1;
      typeline.textContent = full.slice(0, ci);
      let delay = deleting ? 30 : 55;
      if (!deleting && ci === full.length) { delay = 2200; deleting = true; }
      else if (deleting && ci === 0) { deleting = false; pi = (pi + 1) % phrases.length; delay = 400; }
      setTimeout(tick, delay);
    }
    setTimeout(tick, 800);
  }
})();
