/**
 * Anchor Content Tracker (Classic Content Script).
 * Lightweight active-time, scroll velocity, YouTube Shorts swipe counter,
 * SPA navigation detector, and escalating companion controller.
 * Dormant with zero overhead on non-monitored pages.
 */

(() => {
  if (window.__ANCHOR_CONTENT_INITIALIZED__) return;
  window.__ANCHOR_CONTENT_INITIALIZED__ = true;

  const runtime = typeof globalThis.browser !== "undefined" ? globalThis.browser.runtime : globalThis.chrome.runtime;

  function sendMsg(msg) {
    try {
      const res = runtime.sendMessage(msg);
      if (res && typeof res.then === "function") return res;
      return new Promise((resolve) => {
        runtime.sendMessage(msg, (reply) => resolve(reply));
      });
    } catch {
      return Promise.resolve(null);
    }
  }

  const state = {
    url: location.href,
    title: document.title,
    classification: null,
    activeSec: 0,
    heartbeatBufferSec: 0,
    passiveDwellSec: 0,
    passivePingSentForUrl: false,
    lastActivityAt: Date.now(),
    scrollDistancePx: 0,
    scrollBursts: 0,
    seenShorts: new Set(),
    currentStageShown: 0,
    stage2ShownCount: 0,
    snoozeCount: 0,
    snoozeUntil: 0,
    declaredIntent: "",
    intentUntil: 0,
    fetchingCoach: false
  };

  let tickTimer = null;
  let scrollAttached = false;
  let lastScrollY = window.scrollY;

  function extractYouTubeChannel() {
    if (!location.hostname.includes("youtube.com")) return "";
    const el =
      document.querySelector("ytd-channel-name a") ||
      document.querySelector("#owner #channel-name a") ||
      document.querySelector('meta[itemprop="author"]');
    return (el?.textContent || el?.getAttribute?.("content") || "").trim();
  }

  function recordActivity() {
    state.lastActivityAt = Date.now();
  }

  function handleScroll() {
    recordActivity();
    const dy = Math.abs(window.scrollY - lastScrollY);
    lastScrollY = window.scrollY;
    if (dy > 0 && dy < 4000) {
      state.scrollDistancePx += dy;
      if (state.scrollDistancePx >= 750) {
        state.scrollBursts += Math.floor(state.scrollDistancePx / 750);
        state.scrollDistancePx %= 750;
      }
    }
  }

  function attachActivityListeners() {
    if (scrollAttached) return;
    scrollAttached = true;
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", () => {
      recordActivity();
      // Shorts / Reels often scroll inside inner containers without changing window.scrollY
      if (state.classification?.category === "short_form") {
        state.scrollBursts += 0.25;
      }
    }, { passive: true });
    window.addEventListener("pointerdown", recordActivity, { passive: true });
    window.addEventListener("keydown", recordActivity, { passive: true });
  }

  function trackShortUrlIfNeeded() {
    const path = location.pathname.toLowerCase();
    if (path.startsWith("/shorts/") || path.startsWith("/reel/") || path.startsWith("/reels/")) {
      state.seenShorts.add(location.pathname);
    }
  }

  function buildContextSnapshot(extra = {}) {
    const c = state.classification || {};
    return {
      domain: c.domain || location.hostname,
      siteLabel: c.siteLabel || location.hostname,
      category: c.category || "feed",
      activeSec: state.activeSec,
      scrollBursts: Math.floor(state.scrollBursts),
      shortsCount: state.seenShorts.size,
      impulseCount: c.impulseCount || 0,
      domainImpulseCount: c.domainImpulseCount || 0,
      isImpulseLoop: Boolean(c.isImpulseLoop),
      declaredIntent: state.declaredIntent,
      snoozeCount: state.snoozeCount,
      ...extra
    };
  }

  async function triggerStage(stage, extraContext = {}) {
    if (state.fetchingCoach) return;
    state.fetchingCoach = true;
    try {
      const context = buildContextSnapshot(extraContext);
      const data = await sendMsg({ type: "REQUEST_COACH", stage, context });
      if (!data || !data.message) return;

      state.currentStageShown = stage;
      if (stage === 2) state.stage2ShownCount += 1;

      const handlers = {
        onDismiss: () => {
          state.snoozeUntil = Date.now() + 90 * 1000;
        },
        onSetIntent: (reason, mins) => {
          state.declaredIntent = reason;
          state.intentUntil = Date.now() + mins * 60 * 1000;
          state.snoozeUntil = 0;
        },
        onSnooze: (mins) => {
          state.snoozeCount += 1;
          state.snoozeUntil = Date.now() + mins * 60 * 1000;
        },
        onRequestFullCard: () => {
          triggerStage(2);
        },
        onAcceptSwap: (action) => {
          window.__ANCHOR_OVERLAY__?.clear();
          sendMsg({
            type: "ACCEPT_SWAP",
            action,
            fromSite: state.classification?.siteLabel || location.hostname,
            replaceTab: true
          });
        },
        onMuteLearned: async (swap) => {
          await sendMsg({
            type: "MUTE_LEARNED",
            key: swap.learnedKey,
            domain: swap.domain,
            muteEntireDomain: false
          });
        },
        onReflect: (text) =>
          sendMsg({
            type: "USER_REFLECTION",
            text,
            context: buildContextSnapshot()
          }),
        onOpenDashboard: () => {
          sendMsg({ type: "OPEN_DASHBOARD", hash: "goals" });
        }
      };

      if (stage === 1) window.__ANCHOR_OVERLAY__?.showStage1(data, handlers);
      else if (stage === 2) window.__ANCHOR_OVERLAY__?.showStage2(data, handlers);
      else window.__ANCHOR_OVERLAY__?.showStage3(data, handlers);
    } finally {
      state.fetchingCoach = false;
    }
  }

  function tick() {
    const c = state.classification;
    if (!c) return;
    if (document.visibilityState !== "visible") return;

    const idleMs = Date.now() - state.lastActivityAt;
    // Count active time if interacting recently (or watching a video on YouTube)
    const isWatchingVideo = c.domain === "youtube.com" && location.pathname.startsWith("/watch");
    if (idleMs > 45000 && !isWatchingVideo) return;

    // Passive organic learning on non-monitored / aligned pages (every 45s of genuine dwell!)
    if ((c.status === "neutral" || c.status === "aligned") && c.settings?.passiveLearningEnabled !== false) {
      state.passiveDwellSec += 1;
      if (state.passiveDwellSec >= 45) {
        const dur = state.passiveDwellSec;
        state.passiveDwellSec = 0;
        const isFirstPing = !state.passivePingSentForUrl;
        state.passivePingSentForUrl = true;
        sendMsg({
          type: "OBSERVE_ACTIVITY",
          url: location.href,
          title: document.title,
          channel: extractYouTubeChannel(),
          durationSec: dur,
          isFirstPing,
          isAlignedYouTube: c.status === "aligned" && c.domain === "youtube.com"
        });
      }
    }

    if (c.status !== "monitored" && c.status !== "aligned") return;

    state.activeSec += 1;
    state.heartbeatBufferSec += 1;

    if (state.heartbeatBufferSec >= 15) {
      const deltaSec = state.heartbeatBufferSec;
      state.heartbeatBufferSec = 0;
      sendMsg({
        type: "HEARTBEAT",
        deltaSec,
        status: c.status,
        domain: c.domain,
        pillarId: c.pillarId || null
      });
    }

    if (c.status !== "monitored") return;

    const now = Date.now();

    // Respect active declared intent window; check back in once it expires!
    if (state.intentUntil > 0) {
      if (now < state.intentUntil) return;
      state.intentUntil = 0;
      triggerStage(2, { intentExpired: true });
      return;
    }

    // Respect snooze window; escalate gently when snooze finishes
    if (state.snoozeUntil > 0) {
      if (now < state.snoozeUntil) return;
      state.snoozeUntil = 0;
      const nextStage = state.snoozeCount >= 2 ? 3 : 2;
      triggerStage(nextStage);
      return;
    }

    const t = c.timings || { graceSec: 120, nudgeSec: 240, pauseSec: 420 };
    const shortsThreshold = c.settings?.shortsSwipeThreshold || 4;
    const scrollThreshold = c.settings?.scrollBurstThreshold || 14;

    // Stage 3: Soft breathing reset
    if (state.currentStageShown < 3 && (state.activeSec >= t.pauseSec || state.seenShorts.size >= shortsThreshold + 4)) {
      triggerStage(3);
      return;
    }

    // Stage 2: Companion Card (triggered by time, Shorts binge, or heavy doomscroll velocity)
    const hitShortsBinge = c.category === "short_form" && state.seenShorts.size >= shortsThreshold;
    const hitScrollBurst = state.activeSec >= Math.round(t.graceSec * 0.85) && state.scrollBursts >= scrollThreshold;
    if (state.currentStageShown < 2 && (state.activeSec >= t.nudgeSec || hitShortsBinge || hitScrollBurst)) {
      triggerStage(2);
      return;
    }

    // Stage 1: Subtle Ambient Pill
    const hitEarlyShorts = c.category === "short_form" && state.seenShorts.size >= 2 && state.activeSec >= 25;
    if (state.currentStageShown < 1 && (state.activeSec >= t.graceSec || hitEarlyShorts)) {
      triggerStage(1);
    }
  }

  function ensureTicker() {
    if (tickTimer) return;
    tickTimer = setInterval(tick, 1000);
  }

  function stopTicker() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  async function classifyCurrentPage(isNavigation = false) {
    const prevDomain = state.classification?.domain;
    const prevCategory = state.classification?.category;

    trackShortUrlIfNeeded();

    const res = await sendMsg({
      type: "CLASSIFY_PAGE",
      url: location.href,
      title: document.title,
      channel: extractYouTubeChannel()
    });

    if (!res) return;
    state.classification = res;

    if (res.status === "monitored") {
      attachActivityListeners();
      ensureTicker();
      // Reset stage counters only when switching to a genuinely different domain or switching from aligned -> monitored
      if (isNavigation && (prevDomain !== res.domain || (prevCategory !== "short_form" && res.category === "short_form"))) {
        state.activeSec = 0;
        state.scrollBursts = 0;
        state.currentStageShown = 0;
        state.snoozeUntil = 0;
        state.intentUntil = 0;
        window.__ANCHOR_OVERLAY__?.clear();
      }
    } else if (res.status === "aligned") {
      window.__ANCHOR_OVERLAY__?.clear();
      if (isNavigation) {
        state.passiveDwellSec = 0;
        state.passivePingSentForUrl = false;
      }
      attachActivityListeners();
      ensureTicker();
    } else if (res.status === "neutral" && res.settings?.passiveLearningEnabled !== false) {
      window.__ANCHOR_OVERLAY__?.clear();
      if (isNavigation) {
        state.passiveDwellSec = 0;
        state.passivePingSentForUrl = false;
      }
      // Minimal passive activity listener so Anchor can organically learn focused browsing
      window.addEventListener("pointerdown", recordActivity, { passive: true });
      window.addEventListener("keydown", recordActivity, { passive: true });
      ensureTicker();
    } else {
      window.__ANCHOR_OVERLAY__?.clear();
      stopTicker();
    }
  }

  // Watch SPA route & title changes (critical for YouTube, X/Twitter, Instagram, TikTok)
  let navDebounce = null;
  function onPossibleNavigation() {
    if (location.href === state.url && document.title === state.title) return;
    const urlChanged = location.href !== state.url;
    state.url = location.href;
    state.title = document.title;
    if (urlChanged) trackShortUrlIfNeeded();

    clearTimeout(navDebounce);
    // Slight delay so YouTube/X updates document.title & channel DOM before classifying
    navDebounce = setTimeout(() => classifyCurrentPage(urlChanged), 650);
  }

  // Lightweight URL/title check every 1.2s + YouTube native event + popstate
  window.addEventListener("popstate", onPossibleNavigation);
  window.addEventListener("yt-navigate-finish", onPossibleNavigation);
  setInterval(onPossibleNavigation, 1200);

  // Listen for commands from popup / background
  runtime.onMessage.addListener((msg) => {
    if (msg?.type === "PAUSE_CHANGED") {
      if (msg.pauseUntil && Date.now() < msg.pauseUntil) {
        window.__ANCHOR_OVERLAY__?.clear();
        stopTicker();
      } else {
        classifyCurrentPage(false);
      }
    } else if (msg?.type === "RECLASSIFY") {
      classifyCurrentPage(false);
    } else if (msg?.type === "SHOW_NUDGE_NOW") {
      triggerStage(2);
    }
  });

  // Initial check
  classifyCurrentPage(false);
})();
