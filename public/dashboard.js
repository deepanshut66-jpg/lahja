/* ============================================================
   Lahja — dashboard logic (reads the localStorage call log)
   ============================================================ */
(() => {
  "use strict";

  const CALLS_KEY = "lahja_calls";
  const LANG_LABEL = { en: "English", ar: "Arabic", hi: "Hindi", ur: "Urdu", tl: "Filipino", ml: "Malayalam", ru: "Russian", fr: "French" };
  const CONSULT_FEE = 250; // AED

  function load() {
    try { return JSON.parse(localStorage.getItem(CALLS_KEY) || "[]"); } catch (_) { return []; }
  }
  function seedIfEmpty() {
    if (load().length) return;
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

  function kpiCard(val, label, sub) {
    return `<div class="kpi"><div class="kpi-val">${val}</div><div class="kpi-label">${label}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</div>`;
  }

  function barRow(label, count, total, cls) {
    const pct = total ? Math.round((count / total) * 100) : 0;
    return `<div class="bar-row"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar-fill ${cls || ""}" style="width:${pct}%"></div></div><span class="bar-val">${count}</span></div>`;
  }

  function render() {
    const calls = load();
    const total = calls.length;
    const bookings = calls.filter((c) => c.booking).length;
    const escalated = calls.filter((c) => c.escalated).length;
    const bookRate = total ? Math.round((bookings / total) * 100) : 0;
    const escRate = total ? Math.round((escalated / total) * 100) : 0;
    const revenue = bookings * CONSULT_FEE;

    document.getElementById("kpis").innerHTML =
      kpiCard(total, "Calls handled", "answered automatically") +
      kpiCard(bookings, "Appointments booked", `${bookRate}% booking rate`) +
      kpiCard("AED " + revenue.toLocaleString(), "Revenue recovered", `${bookings} × AED ${CONSULT_FEE} consult`) +
      kpiCard(escalated, "Escalated to human", `${escRate}% of calls`);

    // language bars — show only languages that actually appear, most-used first
    const cycle = ["", "cyan", "sand"];
    const present = [...new Set(calls.map((c) => c.language))]
      .sort((a, b) => calls.filter((c) => c.language === b).length - calls.filter((c) => c.language === a).length);
    document.getElementById("langBars").innerHTML = present
      .map((l, i) => barRow(LANG_LABEL[l] || l, calls.filter((c) => c.language === l).length, total, cycle[i % cycle.length]))
      .join("") || `<div class="bar-val">No calls yet.</div>`;

    // sentiment bars
    const moods = ["calm", "concerned", "frustrated", "urgent"];
    const moodCls = { calm: "cyan", concerned: "sand", frustrated: "warm", urgent: "warm" };
    document.getElementById("moodBars").innerHTML = moods
      .map((m) => barRow(m, calls.filter((c) => (c.sentiment || "calm") === m).length, total, moodCls[m]))
      .join("");

    // recent calls table
    document.getElementById("callsBody").innerHTML = calls
      .map((c) => {
        const t = new Date(c.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        let outcome, cls;
        if (c.booking) { outcome = "Booked " + c.booking.time; cls = "booked"; }
        else if (c.escalated) { outcome = "Escalated"; cls = "escalated"; }
        else { outcome = "No booking"; cls = "none"; }
        return `<tr>
          <td>${t}</td>
          <td>${LANG_LABEL[c.language] || c.language}</td>
          <td><span class="pill ${cls}">${outcome}</span></td>
          <td>${c.booking && c.booking.doctor ? c.booking.doctor : "—"}</td>
          <td style="text-transform:capitalize">${c.sentiment || "calm"}</td>
          <td>${c.turns || 0}</td>
        </tr>`;
      })
      .join("") || `<tr><td colspan="6" style="text-align:center;padding:24px;">No calls yet.</td></tr>`;
  }

  // sticky nav bg
  const nav = document.getElementById("nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 20);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  document.getElementById("clearBtn").addEventListener("click", () => {
    localStorage.removeItem(CALLS_KEY);
    seedIfEmpty();
    render();
  });

  // Live refresh: re-render when the call log changes in another tab (a booking
  // in the demo), and whenever the user returns to this tab.
  window.addEventListener("storage", (e) => { if (!e.key || e.key === CALLS_KEY) render(); });
  window.addEventListener("focus", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });

  seedIfEmpty();
  render();
})();
