# Anchor — Personal Focus Companion

**Anchor** is a dynamic, personalized browser extension built for **Zen Browser** (and Firefox/Gecko, with a Safari-ready WebExtension codebase) that gently catches doomscrolling loops and redirects you toward things you actually care about: **chess, building with AI, studying, and reading**.

Instead of a robotic *"Your 5 minutes are up!"* blocker, Anchor pays attention to *how* and *why* you're browsing, speaks to you like an honest friend who wants what's best for you, and offers 1-click launchpads straight into something mentally stimulating.

---

## What Makes Anchor Different

- **Learns what you want to do automatically (zero manual setup)** — Anchor quietly observes the non-distracting things you actually spend focused time on (GitHub repos, Lichess training, AI Studio, articles, courses, docs — plus an optional local 14-day history bootstrap on install) and automatically builds personalized 1-click swaps, learns your time-of-day rhythms, discovers new interests (languages, music, writing, design, etc.), and expands your aligned YouTube keywords. Click **× ("Not a goal")** on any learned suggestion to refine it in one tap.
- **Brief intentional visits are fine** — Anchor uses an escalating companion rhythm instead of insta-blocking:
  1. **Grace window** — totally invisible while you take a quick check.
  2. **Stage 1 (Subtle corner pill)** — gentle check-in where you can declare a quick 3-minute reason (e.g. *"replying to 1 DM"*) or jump straight into a 1-click swap.
  3. **Stage 2 (Companion card + reflection)** — explains *why* it's tapping your shoulder (*"6 Shorts in 90s"*, *"4th time opening X this hour"*, *"11:15 PM scroll drift"*), suggests 3 smartly ranked productive swaps, and lets you talk back (*"I'm exhausted"* → suggests a low-energy 5-page read instead of heavy coding).
  4. **Stage 3 (6-second breathing reset)** — breaks the dopamine trance if you keep snoozing or bouncing back repeatedly.
- **Smart YouTube Awareness** — Immediately catches `youtube.com/shorts/*` loops while **automatically allowing** regular YouTube videos aligned with your goals (chess lectures, AI tutorials, lectures, documentaries) based on your customizable keywords.
- **Built-in Focus Sanctuary** — Not every productive swap is a website. Click *"Read 10 pages"* or *"15m AI build sprint"* to replace the distracting tab with a serene focus timer + session scratchpad that logs your win when you finish.
- **Hybrid Coaching Brain** — Works **100% locally & offline** out of the box with adaptive swap ranking and personal memory. Optionally plug in **Google Gemini**, **OpenAI**, **Anthropic Claude**, or **local Ollama** in Settings for live conversational coaching (your key stays strictly in local browser storage, with automatic fallback if offline).
- **Zero-build WebExtension** — Plain modular ES/JS, Shadow-DOM isolated overlay (never breaks site layouts), no telemetry, no accounts, no bundler required.

---

## Install in Zen Browser (Windows / macOS / Linux)

### Option A: Load immediately (30 seconds — best while customizing)
1. Open **Zen Browser** and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**
3. Select `manifest.json` inside this folder.
4. Pin **Anchor** to your toolbar and customize your name, today's intention, and goals in the Hub.

*(Temporary add-ons stay active until Zen restarts — great for testing and tweaking.)*

### Option B: Install permanently in Zen Browser
1. Run `python scripts/package_xpi.py` to generate `dist/anchor-zen-firefox.xpi`.
2. To install an unsigned personal `.xpi` directly in Zen (or Firefox Developer Edition/Nightly):
   - Open `about:config`, search `xpinstall.signatures.required`, and set it to `false` *(if supported by your Zen build)*, then drag `dist/anchor-zen-firefox.xpi` onto the browser window.
   - **Or** sign it for free as a private self-distributed add-on on [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/) (takes ~2 minutes, works permanently in every Zen/Firefox release with zero `about:config` changes).

---

## iOS / iPhone Companion

Apple requires a Mac with Xcode to compile Safari iOS extensions. See **[IOS_SETUP.md](./IOS_SETUP.md)** for:
1. A **3-minute iOS Shortcuts Automation** (works right now on iPhone with **no Mac**, catching X, Instagram, TikTok, YouTube, and Safari with honest-friend prompts & 1-tap jumps to Lichess, Books/Kindle, and Notes).
2. The exact 2-line `xcrun safari-web-extension-converter` command using `manifest.safari.json` if you ever build on a Mac later.

---

## Project Structure

```text
anchor-extension/
├── manifest.json                 # Zen / Firefox MV3 manifest
├── manifest.safari.json          # Safari / Chromium MV3 manifest
├── IOS_SETUP.md                  # iPhone Shortcuts + Safari conversion guide
├── icons/                        # SVG source + generated 16/32/48/128 PNG icons
├── scripts/
│   ├── generate_icons.py         # Pure-Python PNG icon generator
│   └── package_xpi.py            # Builds dist/anchor-zen-firefox.xpi
└── src/
    ├── shared/
    │   ├── ext-api.js            # Cross-browser browser/chrome Promise wrapper
    │   ├── defaults.js           # Default profile, 4 growth pillars, sites, timings
    │   ├── storage.js            # Persistent local storage, streaks, backup JSON
    │   ├── classifier.js         # URL + YouTube alignment + impulse-loop classifier
    │   └── local-coach.js        # Adaptive local coaching engine & swap ranker
    ├── background/
    │   ├── ai-client.js          # Direct Gemini / OpenAI / Claude / Ollama client
    │   └── background.js         # Session orchestrator, stats, message router
    ├── content/
    │   ├── overlay.js            # Shadow-DOM isolated Stage 1/2/3 companion UI
    │   └── content.js            # Active time, scroll velocity, Shorts & SPA tracker
    ├── popup/                    # Toolbar popup (tab status, daily intention, quick swaps)
    └── dashboard/                # Full Hub, Focus Sanctuary, Goals, Sites, AI Brain, iOS
```

---

## Privacy

Everything lives locally in your browser's extension storage (`storage.local`). No analytics, no tracking servers, no account required. If you choose to enable Live AI coaching, Anchor only sends compact session context directly from your browser to the AI provider you selected (or to your own local `localhost` Ollama instance).
