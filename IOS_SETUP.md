# Anchor on iOS (iPhone Companion Guide)

Because Apple requires a Mac running Xcode to compile and sideload Safari Web Extensions for iOS, Anchor supports two practical paths:

---

## Path 1: Instant iPhone Companion via Apple Shortcuts (No Mac Needed — 3 Minutes)

This catches you the moment you open **X, Instagram, TikTok, YouTube, Reddit** (or Safari) on iPhone, gives you an honest-friend pause, and offers 1-tap jumps straight into **Lichess**, **Books/Kindle**, **Notes**, or a **mindful 2-minute timer**.

### Step-by-step on iPhone
1. Open Apple's built-in **Shortcuts** app.
2. Tap the **Automation** tab at the bottom → tap **+** (top right).
3. Tap **App**.
4. Tap **Choose** and select your brainrot apps (e.g., *X, Instagram, TikTok, YouTube, Reddit*).
5. Select **Is Opened**, choose **Run Immediately**, and toggle **Notify When Run** off. Tap **Next**.
6. Tap **New Blank Automation** → tap **Add Action**.
7. Search for **Choose from Menu** and add it.
8. Set the **Prompt** to something warm and real, e.g.:
   > `Quick check — are you here for something specific, or on autopilot?`
9. Set the 4 menu options:
   - `♟️ 5 Lichess puzzles`
   - `📖 Read 10 pages`
   - `⚡ Jot an AI build / study idea`
   - `⏱️ Quick intentional peek (2m)`
10. Drag actions underneath each menu branch:
    - Under **♟️ 5 Lichess puzzles**: add **Open URLs** → `https://lichess.org/training` (or **Open App** → *Lichess*).
    - Under **📖 Read 10 pages**: add **Open App** → *Books* (or *Kindle*).
    - Under **⚡ Jot an AI build / study idea**: add **Open App** → *Notes* (or *Obsidian* / *Claude*).
    - Under **⏱️ Quick intentional peek (2m)**: add **Start Timer** → `2 minutes` (so iOS gently nudges you when your brief visit is up instead of letting 30 minutes evaporate).
11. Tap **Done**.

**Pro Tip:** Pair this with **iOS Screen Time → App Limits** (e.g. 15 min/day for social apps) or **One Sec** for breathing friction on top of your custom Shortcuts menu.

---

## Path 2: Native Safari iOS Web Extension (If You Ever Have Access to a Mac)

Anchor's entire codebase uses standard WebExtension APIs and includes a Safari-ready `manifest.safari.json`.

On any Mac with Xcode installed:
```bash
git clone https://github.com/SamuelReeder/anchor-focus-companion.git
cd anchor-focus-companion
cp manifest.safari.json manifest.json
xcrun safari-web-extension-converter . --project-location ../AnchorSafari --app-name Anchor --ios-only
```
1. Open `../AnchorSafari/Anchor/Anchor.xcodeproj` in Xcode.
2. Select your Apple ID under **Signing & Capabilities** for both the iOS app target and the Safari Web Extension target.
3. Plug in your iPhone and click **Run (⌘R)**.
4. On iPhone: **Settings → Safari → Extensions → Anchor** → enable & allow websites.
