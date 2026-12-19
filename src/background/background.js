/**
 * Anchor Background Orchestrator (MV3 Event Page / Service Worker).
 * Central source of truth for page classification, impulse loop memory,
 * hybrid local/AI coaching, productive swap launches, and daily stats.
 */

import { ext } from "../shared/ext-api.js";
import {
  loadAllState,
  initializeDefaultsIfMissing,
  saveProfile,
  savePillars,
  saveSites,
  saveSettings,
  saveAI,
  saveMemory,
  getTodayStats,
  updateStreakOnRedirect
} from "../shared/storage.js";
import { classifyPage } from "../shared/classifier.js";
import { buildLocalCoaching, rankSwaps, respondLocallyToUser } from "../shared/local-coach.js";
import {
  recordObservedActivity,
  bootstrapFromHistory,
  summarizeLearnedContext,
  muteLearnedDestination,
  togglePinLearnedDestination
} from "../shared/learner.js";
import { generateAICoaching, generateAIReflection, testAIConnection } from "./ai-client.js";

// Ephemeral per-tab tracking (in-memory during active browsing)
const tabStates = new Map(); // tabId -> { domain, status, siteLabel, lastVisitRecordedAt, activeSec }

async function runHistoryBootstrap(force = false) {
  try {
    const state = await loadAllState();
    if (state.settings.passiveLearningEnabled === false) {
      return { ok: true, skipped: true, learnedCount: 0, destinationsCount: 0 };
    }
    if (!force && state.memory.learned?.lastHistoryScanAt) {
      return { ok: true, skipped: true, learnedCount: 0, destinationsCount: Object.keys(state.memory.learned.destinations || {}).length };
    }
    const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const historyItems = await ext.history.search({
      text: "",
      startTime: fourteenDaysAgo,
      maxResults: 600
    });
    const stats = bootstrapFromHistory(state.memory, historyItems, state.pillars, state.sites);
    await saveMemory(state.memory);
    return { ok: true, ...stats, summary: summarizeLearnedContext(state.memory) };
  } catch (err) {
    console.warn("[Anchor] History bootstrap skipped:", err?.message || err);
    return { ok: false, error: err?.message || String(err) };
  }
}

ext.runtime.onInstalled?.addListener(async (details) => {
  await initializeDefaultsIfMissing();
  await runHistoryBootstrap(false);
  if (details.reason === "install") {
    const url = ext.runtime.getURL("src/dashboard/dashboard.html#welcome");
    ext.tabs.create({ url }).catch(() => {});
  }
});

// Ensure defaults exist and bootstrap once on cold startup too
initializeDefaultsIfMissing()
  .then(() => runHistoryBootstrap(false))
  .catch(() => {});

function setTabBadge(tabId, status) {
  if (!tabId || tabId < 0) return;
  try {
    if (status === "aligned") {
      ext.action.setBadgeText({ tabId, text: "✓" });
      ext.action.setBadgeBackgroundColor({ tabId, color: "#4e8d62" });
    } else if (status === "monitored") {
      ext.action.setBadgeText({ tabId, text: "•" });
      ext.action.setBadgeBackgroundColor({ tabId, color: "#c9853b" });
    } else if (status === "paused") {
      ext.action.setBadgeText({ tabId, text: "⏸" });
      ext.action.setBadgeBackgroundColor({ tabId, color: "#5c6270" });
    } else {
      ext.action.setBadgeText({ tabId, text: "" });
    }
  } catch {
    // Some browsers ignore badge updates on special tabs
  }
}

async function handleClassifyPage(msg, sender) {
  const state = await loadAllState();
  const tabId = sender?.tab?.id;
  const result = classifyPage({
    url: msg.url,
    title: msg.title,
    channel: msg.channel,
    sites: state.sites,
    pillars: state.pillars,
    settings: state.settings,
    memory: state.memory
  });

  const prev = tabId != null ? tabStates.get(tabId) : null;
  const now = Date.now();

  // Record a new distracting visit for impulse-loop tracking (debounced: 90s cooldown per same tab+domain)
  if (result.status === "monitored") {
    const isSameRecentTabDomain =
      prev &&
      prev.domain === result.domain &&
      prev.lastVisitRecordedAt &&
      now - prev.lastVisitRecordedAt < 90 * 1000;

    if (!isSameRecentTabDomain) {
      state.memory.recentVisits = state.memory.recentVisits || [];
      state.memory.recentVisits.push({
        domain: result.domain,
        siteLabel: result.siteLabel,
        category: result.category,
        at: now
      });
      await saveMemory(state.memory);
    }

    if (tabId != null) {
      tabStates.set(tabId, {
        domain: result.domain,
        status: result.status,
        siteLabel: result.siteLabel,
        category: result.category,
        lastVisitRecordedAt: isSameRecentTabDomain ? prev.lastVisitRecordedAt : now,
        activeSec: isSameRecentTabDomain ? (prev.activeSec || 0) : 0
      });
    }
  } else {
    if (result.status === "aligned" && result.pillarId) {
      state.memory.pillarLastTouched = state.memory.pillarLastTouched || {};
      state.memory.pillarLastTouched[result.pillarId] = now;
      await saveMemory(state.memory);
    }
    if (tabId != null) {
      tabStates.set(tabId, {
        domain: result.domain,
        status: result.status,
        siteLabel: result.siteLabel,
        reason: result.reason || "",
        pillarName: result.pillarName || "",
        lastVisitRecordedAt: 0,
        activeSec: 0
      });
    }
  }

  if (state.settings.showBadge !== false && tabId != null) {
    setTabBadge(tabId, result.status);
  }

  return {
    ...result,
    settings: {
      shortsSwipeThreshold: state.settings.shortsSwipeThreshold,
      scrollBurstThreshold: state.settings.scrollBurstThreshold,
      lateNightHour: state.settings.lateNightHour,
      passiveLearningEnabled: state.settings.passiveLearningEnabled !== false
    }
  };
}

async function handleHeartbeat(msg, sender) {
  const deltaSec = Math.min(60, Math.max(0, Number(msg.deltaSec) || 0));
  if (deltaSec <= 0) return { ok: true };

  const state = await loadAllState();
  const today = getTodayStats(state.memory);

  if (msg.status === "monitored") {
    today.brainrotSec = (today.brainrotSec || 0) + deltaSec;
    if (msg.domain) {
      today.domainSec = today.domainSec || {};
      today.domainSec[msg.domain] = (today.domainSec[msg.domain] || 0) + deltaSec;
    }
  } else if (msg.status === "aligned") {
    today.alignedSec = (today.alignedSec || 0) + deltaSec;
    if (msg.pillarId) {
      state.memory.pillarLastTouched = state.memory.pillarLastTouched || {};
      state.memory.pillarLastTouched[msg.pillarId] = Date.now();
    }
  }

  const tabId = sender?.tab?.id;
  if (tabId != null && tabStates.has(tabId)) {
    const t = tabStates.get(tabId);
    t.activeSec = (t.activeSec || 0) + deltaSec;
  }

  await saveMemory(state.memory);
  return { ok: true };
}

async function handleRequestCoach(msg) {
  const state = await loadAllState();
  const stage = msg.stage || 2;
  const context = msg.context || {};

  // Build local coaching immediately (gives us ranked swaps, trigger chip, and rock-solid fallback)
  const localResult = buildLocalCoaching({
    stage,
    context,
    profile: state.profile,
    pillars: state.pillars,
    settings: state.settings,
    memory: state.memory
  });

  let finalResult = localResult;

  // Upgrade with live AI if enabled and configured (skip AI on Stage 1 pill if Ollama? No, allow all stages with fast fallback!)
  const aiReady =
    state.ai.enabled &&
    (state.ai.provider === "ollama" || Boolean((state.ai.apiKey || "").trim()));

  if (aiReady) {
    try {
      const aiCopy = await generateAICoaching({
        aiConfig: state.ai,
        stage,
        context,
        profile: state.profile,
        pillars: state.pillars,
        memory: state.memory,
        swaps: localResult.swaps
      });

      // Re-order swaps if AI specifically suggested a pillar
      let orderedSwaps = [...localResult.swaps];
      if (aiCopy.preferredPillarId) {
        orderedSwaps.sort((a, b) => {
          const aMatch = a.pillarId === aiCopy.preferredPillarId ? 1 : 0;
          const bMatch = b.pillarId === aiCopy.preferredPillarId ? 1 : 0;
          return bMatch - aMatch;
        });
      }

      finalResult = {
        ...localResult,
        source: "ai",
        provider: state.ai.provider,
        headline: aiCopy.headline,
        message: aiCopy.message,
        swaps: orderedSwaps
      };
    } catch (err) {
      console.warn("[Anchor] AI coaching fallback to local:", err?.message || err);
    }
  }

  // Record impression stats + anti-repeat message memory + hourly trigger heatmap
  const today = getTodayStats(state.memory);
  const hourKey = String(new Date().getHours());
  today.hourTriggers = today.hourTriggers || {};
  today.hourTriggers[hourKey] = (today.hourTriggers[hourKey] || 0) + 1;

  state.memory.actionStats = state.memory.actionStats || {};
  for (const s of finalResult.swaps || []) {
    const stat = state.memory.actionStats[s.id] || { shown: 0, accepted: 0, lastAcceptedAt: 0 };
    stat.shown += 1;
    state.memory.actionStats[s.id] = stat;
  }

  if (finalResult.messageId) {
    state.memory.recentMessageIds = state.memory.recentMessageIds || [];
    state.memory.recentMessageIds.push(finalResult.messageId);
  }

  await saveMemory(state.memory);
  return finalResult;
}

async function handleUserReflection(msg) {
  const state = await loadAllState();
  const userText = (msg.text || "").trim();
  const context = msg.context || {};
  if (!userText) return { reply: "Tell me what's on your mind — even a few words helps." };

  // Store personal note in memory so Anchor learns user's patterns over time
  state.memory.personalNotes = state.memory.personalNotes || [];
  state.memory.personalNotes.push({
    at: Date.now(),
    text: userText.slice(0, 180),
    site: context.siteLabel || ""
  });
  await saveMemory(state.memory);

  const swaps = rankSwaps(state.pillars, state.memory, context);
  const aiReady =
    state.ai.enabled &&
    (state.ai.provider === "ollama" || Boolean((state.ai.apiKey || "").trim()));

  if (aiReady) {
    try {
      const aiRes = await generateAIReflection({
        aiConfig: state.ai,
        userReply: userText,
        context,
        profile: state.profile,
        pillars: state.pillars,
        memory: state.memory,
        swaps
      });
      return {
        source: "ai",
        reply: aiRes.reply,
        allowQuickMinutes: aiRes.allowQuickMinutes || 0,
        recommendedSwaps: swaps
      };
    } catch (err) {
      console.warn("[Anchor] AI reflection fallback:", err?.message || err);
    }
  }

  const local = respondLocallyToUser(userText, context, state.profile, state.pillars, state.memory);
  return { source: "local", ...local };
}

async function handleAcceptSwap(msg, sender) {
  const state = await loadAllState();
  const action = msg.action;
  const fromSite = msg.fromSite || "";
  if (!action) return { ok: false };

  const now = Date.now();
  const today = getTodayStats(state.memory);

  today.redirects = (today.redirects || 0) + 1;
  // Estimate ~12 minutes saved per stopped doomscroll redirect (conservative & motivating)
  today.reclaimedMin = (today.reclaimedMin || 0) + Math.max(8, Math.min(20, action.durationMin || 12));
  today.wins = today.wins || [];
  today.wins.unshift({
    at: now,
    pillarId: action.pillarId,
    pillarIcon: action.pillarIcon || "✨",
    actionLabel: action.label,
    fromSite
  });
  today.wins = today.wins.slice(0, 40);

  state.memory.actionStats = state.memory.actionStats || {};
  const stat = state.memory.actionStats[action.id] || { shown: 1, accepted: 0, lastAcceptedAt: 0 };
  stat.accepted += 1;
  stat.lastAcceptedAt = now;
  state.memory.actionStats[action.id] = stat;

  state.memory.pillarLastTouched = state.memory.pillarLastTouched || {};
  state.memory.pillarLastTouched[action.pillarId] = now;

  updateStreakOnRedirect(state.memory);
  await saveMemory(state.memory);

  // Build destination URL (external productive site OR Anchor's built-in Focus Sanctuary)
  let targetUrl;
  if (action.type === "url" && action.url) {
    targetUrl = action.url;
  } else {
    const params = new URLSearchParams({
      pillar: action.pillarId || "",
      action: action.id || "",
      label: action.label || "Focus Sprint",
      mins: String(action.durationMin || 15),
      prompt: action.prompt || "",
      from: fromSite
    });
    targetUrl = ext.runtime.getURL(`src/dashboard/dashboard.html?${params.toString()}#focus`);
  }

  const tabId = msg.tabId ?? sender?.tab?.id;
  if (tabId != null && msg.replaceTab !== false) {
    await ext.tabs.update(tabId, { url: targetUrl });
  } else {
    await ext.tabs.create({ url: targetUrl });
  }

  return { ok: true, targetUrl };
}

async function handleLogFocusWin(msg) {
  const state = await loadAllState();
  const today = getTodayStats(state.memory);
  const mins = Math.max(1, Math.round(Number(msg.minutes) || 5));

  today.focusMin = (today.focusMin || 0) + mins;
  today.wins = today.wins || [];
  today.wins.unshift({
    at: Date.now(),
    pillarId: msg.pillarId || "studying",
    pillarIcon: msg.pillarIcon || "✨",
    actionLabel: `${msg.label || "Focus session"} (${mins}m)`,
    note: (msg.note || "").slice(0, 240),
    fromSite: "Focus Sanctuary"
  });
  today.wins = today.wins.slice(0, 40);

  if (msg.pillarId) {
    state.memory.pillarLastTouched = state.memory.pillarLastTouched || {};
    state.memory.pillarLastTouched[msg.pillarId] = Date.now();
  }
  updateStreakOnRedirect(state.memory);
  await saveMemory(state.memory);
  return { ok: true };
}

async function broadcastToTabs(payload) {
  try {
    const tabs = await ext.tabs.query({});
    for (const tab of tabs) {
      if (tab.id != null) {
        ext.tabs.sendMessage(tab.id, payload).catch(() => {});
      }
    }
  } catch {
    // Ignore tab broadcast errors
  }
}

async function handleMessage(msg, sender) {
  switch (msg?.type) {
    case "CLASSIFY_PAGE":
      return handleClassifyPage(msg, sender);

    case "HEARTBEAT":
      return handleHeartbeat(msg, sender);

    case "OBSERVE_ACTIVITY": {
      const state = await loadAllState();
      if (state.settings.passiveLearningEnabled === false) return { ok: true, learned: false };
      const added = recordObservedActivity(
        state.memory,
        {
          url: msg.url,
          title: msg.title,
          channel: msg.channel,
          durationSec: Math.min(180, Math.max(15, Number(msg.durationSec) || 45)),
          visitWeight: msg.isFirstPing ? 1 : 0,
          isAlignedYouTube: Boolean(msg.isAlignedYouTube)
        },
        state.pillars,
        state.sites
      );
      if (added) await saveMemory(state.memory);
      return { ok: true, learned: added };
    }

    case "RESCAN_HISTORY":
      return runHistoryBootstrap(true);

    case "MUTE_LEARNED": {
      const state = await loadAllState();
      muteLearnedDestination(state.memory, {
        key: msg.key,
        domain: msg.domain,
        muteEntireDomain: Boolean(msg.muteEntireDomain)
      });
      await saveMemory(state.memory);
      return { ok: true, summary: summarizeLearnedContext(state.memory) };
    }

    case "TOGGLE_PIN_LEARNED": {
      const state = await loadAllState();
      const pinned = togglePinLearnedDestination(state.memory, msg.key);
      await saveMemory(state.memory);
      return { ok: true, pinned, summary: summarizeLearnedContext(state.memory) };
    }

    case "REQUEST_COACH":
      return handleRequestCoach(msg);

    case "USER_REFLECTION":
      return handleUserReflection(msg);

    case "ACCEPT_SWAP":
      return handleAcceptSwap(msg, sender);

    case "LOG_FOCUS_WIN":
      return handleLogFocusWin(msg);

    case "GET_STATE": {
      const state = await loadAllState();
      const topSwaps = rankSwaps(state.pillars, state.memory, { lateNightHour: state.settings.lateNightHour });
      let activeTabStatus = null;
      try {
        const [activeTab] = await ext.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id != null) {
          activeTabStatus = tabStates.get(activeTab.id) || {
            status: "neutral",
            siteLabel: activeTab.title || "",
            domain: ""
          };
          activeTabStatus.tabId = activeTab.id;
        }
      } catch {
        // Ignore
      }
      return { state, topSwaps, activeTabStatus, learnedSummary: summarizeLearnedContext(state.memory) };
    }

    case "UPDATE_PROFILE": {
      const state = await loadAllState();
      const next = { ...state.profile, ...msg.patch };
      await saveProfile(next);
      return { ok: true, profile: next };
    }

    case "UPDATE_PILLARS": {
      await savePillars(msg.pillars);
      return { ok: true };
    }

    case "UPDATE_SITES": {
      await saveSites(msg.sites);
      await broadcastToTabs({ type: "RECLASSIFY" });
      return { ok: true };
    }

    case "UPDATE_SETTINGS": {
      const state = await loadAllState();
      const next = { ...state.settings, ...msg.patch };
      await saveSettings(next);
      await broadcastToTabs({ type: "RECLASSIFY" });
      return { ok: true, settings: next };
    }

    case "UPDATE_AI": {
      const state = await loadAllState();
      const next = { ...state.ai, ...msg.patch };
      await saveAI(next);
      return { ok: true, ai: next };
    }

    case "TEST_AI": {
      const state = await loadAllState();
      const cfg = msg.aiConfig ? { ...state.ai, ...msg.aiConfig } : state.ai;
      return testAIConnection(cfg, state.profile);
    }

    case "SET_PAUSE": {
      const state = await loadAllState();
      const mins = Number(msg.minutes) || 0;
      state.settings.pauseUntil = mins > 0 ? Date.now() + mins * 60 * 1000 : 0;
      await saveSettings(state.settings);
      await broadcastToTabs({ type: "PAUSE_CHANGED", pauseUntil: state.settings.pauseUntil });
      return { ok: true, pauseUntil: state.settings.pauseUntil };
    }

    case "TRIGGER_MANUAL_NUDGE": {
      const [activeTab] = await ext.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id != null) {
        await ext.tabs.sendMessage(activeTab.id, { type: "SHOW_NUDGE_NOW" }).catch(() => {});
      }
      return { ok: true };
    }

    case "OPEN_DASHBOARD": {
      const hash = msg.hash ? `#${msg.hash}` : "";
      const url = ext.runtime.getURL(`src/dashboard/dashboard.html${hash}`);
      await ext.tabs.create({ url });
      return { ok: true };
    }

    default:
      return { ok: false, error: "Unknown message type" };
  }
}

// Universal MV3 message listener (works in Zen/Firefox, Safari, Chrome)
const runtime = typeof globalThis.browser !== "undefined" ? globalThis.browser.runtime : globalThis.chrome.runtime;
runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleMessage(msg, sender)
    .then((res) => sendResponse(res))
    .catch((err) => {
      console.error("[Anchor] Message error:", msg?.type, err);
      sendResponse({ ok: false, error: err?.message || String(err) });
    });
  return true;
});

// Clean up closed tab tracking
const tabsApi = typeof globalThis.browser !== "undefined" ? globalThis.browser.tabs : globalThis.chrome.tabs;
tabsApi?.onRemoved?.addListener((tabId) => {
  tabStates.delete(tabId);
});
