# Design Direction — Lahja Voice Demo

**Hand this to Claude Code together with the build brief.** Follow it exactly; derive every colour and type choice from it.

The look in one line: **calm clinical warmth meets Gulf-modern** — premium, spacious, trustworthy, with a single living element (the voice) as the star. Think boutique Dubai clinic crossed with a beautifully restrained voice interface. Clean, but not cold; confident, not flashy.

---

## Signature element (the one thing it's remembered by)

A **breathing voice orb** at the centre — a soft sphere with a radial gradient that is *alive*:
- **Idle:** slow, gentle pulse (breathing).
- **Listening:** the surface ripples in time with the caller's voice amplitude; a mint glow blooms.
- **Thinking:** a quiet sand-coloured shimmer rotates through it.
- **Speaking:** calm concentric rings emit outward as it talks.

This orb is the hero and the only bold move. Everything else stays quiet and disciplined around it.

---

## Colour (use these exact tokens)

| Token | Hex | Use |
|---|---|---|
| Mist | `#EFF4F2` | App background (clean, warm-cool clinical) |
| Card | `#FFFFFF` | Surfaces / panels |
| Pine | `#103D3A` | Primary brand + headings |
| Pine-Deep | `#0B2C2A` | Strongest text |
| Sand | `#C9A45C` | Warm Gulf accent (primary buttons, highlights) |
| Glow | `#57E3CE` | The *living voice* signal — orb/waveform active state ONLY |
| Slate | `#5C6B68` | Secondary text / captions |
| Taken | `#E7EEEC` | Filled calendar slots (pine tint) |

Deep pine + warm sand + a mint "voice glow" is the identity. The Glow colour is precious — use it **only** for the orb and live-voice moments, nowhere else.

> Avoid the three AI-default looks: no cream-serif-terracotta, no black-with-acid-green, no hairline broadsheet. This palette is the deliberate alternative.

---

## Typography

Use the **IBM Plex superfamily** — deliberately, because Lahja is a multilingual product, so it should wear a multilingual typeface. All free on Google Fonts:
- **IBM Plex Sans** (Latin), **IBM Plex Sans Arabic**, **IBM Plex Sans Devanagari** — switch the face to match the active language so Arabic and Hindi render beautifully, not as a fallback.
- **IBM Plex Mono** — utility face for times, status text, and the calendar grid (gives a precise, technical feel that contrasts the warm UI).

Type treatment:
- Wordmark / hero "Lahja": Plex Sans **600–700**, letter-spacing `-0.02em`, large.
- Headings: Plex Sans 600. Body: Plex Sans 400/500, 16px, generous line-height (1.6).
- Captions / times / status: Plex Mono, 13px, Slate, slight positive tracking.
- Type scale (approx): hero 44px · panel title 22px · body 16px · caption 13px.

---

## Layout

Two calm columns on a Mist background, with the orb anchoring the left.

```
┌──────────────────────────────────────────────────────────┐
│  Lahja  · Family Clinic, Dubai            [status: ●idle] │  ← slim header, mono status
├───────────────────────────────┬──────────────────────────┤
│                               │   Today · Tue              │
│           (  ORB  )           │   ┌────────────────────┐   │
│        breathing voice        │   │ 09:00  ▢ open       │   │
│                               │   │ 09:30  ▣ R. Khan    │   │  ← calendar card
│   ───────────────────────     │   │ 10:00  ▢ open       │   │     mono times
│   conversation bubbles        │   │ 10:30  ▣ booking…   │   │     slot fills live
│   (caller / agent)            │   │ ...                 │   │
│                               │   └────────────────────┘   │
│  [ 🎤 Tap to talk ]            │                            │
│  [ EN | عربي | हिन्दी ]  [type…]│                            │
└───────────────────────────────┴──────────────────────────┘
```

- Left pane: orb up top, conversation flowing beneath, controls pinned at the bottom (big mic button in Sand, language toggle as a clean segmented control, typed-input fallback).
- Right pane: a single white calendar card, mono times, soft slot states. A booked slot animates in with a gentle scale + a brief Glow flush, then settles to the Taken tint.

---

## Motion (restrained, orchestrated)

- The orb states above are the main show.
- Calendar slot fill: 350ms scale-up + fade, one brief Glow flush, settle. No bouncing.
- Message bubbles: subtle fade-up on arrival.
- Header status dot shifts colour with state (Slate idle → Glow listening → Sand thinking → Pine speaking).
- Respect `prefers-reduced-motion`: replace motion with simple opacity changes.

---

## Quality floor (non-negotiable)

- Looks crisp on a **projector**: high contrast, large type, light background (don't go dark — projectors wash it out).
- Soft shadows only (large blur, ~6–8% opacity), 18px card radius, generous padding (don't crowd anything).
- Visible keyboard focus; mic button has clear listening/disabled states.
- Spend the boldness on the orb; keep everything else quiet. Before finishing, remove one decorative thing that isn't earning its place.
