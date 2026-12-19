import { ext } from "../shared/ext-api.js";
import { todayKey } from "../shared/defaults.js";

let currentState = null;
let currentTabStatus = null;

function $(id) {
  return document.getElementById(id);
}

async function loadPopup() {
  const res = await ext.runtime.sendMessage({ type: "GET_STATE" });
  if (!res?.state) return;

  currentState = res.state;
  currentTabStatus = res.activeTabStatus;

  const { profile, settings, ai, memory } = currentState;
  const key = todayKey();
  const today = memory.days?.[key] || { redirects: 0, reclaimedMin: 0 };

  // Daily intention
  $("intention-input").value = profile.dailyIntention || "";

  // Stats
  $("stat-redirects").textContent = String(today.redirects || 0);
  $("stat-reclaimed").textContent = `${today.reclaimedMin || 0}m`;
  $("stat-streak").textContent = `${memory.streakDays || 0}d`;

  // AI badge
  const aiActive = ai.enabled && (ai.provider === "ollama" || Boolean(ai.apiKey));
  $("ai-mode-badge").textContent = aiActive ? `Live AI · ${ai.provider}` : "Local Coach";

  // Pause state
  const isPaused = settings.pauseUntil && Date.now() < settings.pauseUntil;
  const pauseBtn = $("btn-pause");
  if (isPaused) {
    const minsLeft = Math.max(1, Math.ceil((settings.pauseUntil - Date.now()) / 60000));
    pauseBtn.textContent = `Resume (${minsLeft}m)`;
    pauseBtn.classList.add("paused-active");
    $("status-sub").textContent = `Paused for ${minsLeft}m`;
  } else {
    pauseBtn.textContent = "Pause 15m";
    pauseBtn.classList.remove("paused-active");
    $("status-sub").textContent = profile.name ? `Rooting for you, ${profile.name}` : "Working toward your goals";
  }

  // Current tab status
  const dot = $("tab-dot");
  const titleEl = $("tab-title");
  const detailEl = $("tab-detail");
  const nudgeBtn = $("btn-nudge-now");

  dot.className = "status-dot";
  nudgeBtn.style.display = "none";

  if (isPaused) {
    dot.classList.add("paused");
    titleEl.textContent = "Anchor is paused";
    detailEl.textContent = "Enjoy your intentional break";
  } else if (currentTabStatus?.status === "aligned") {
    dot.classList.add("aligned");
    titleEl.textContent = `Aligned · ${currentTabStatus.pillarName || "Productive"}`;
    detailEl.textContent = currentTabStatus.reason || "Staying out of your way — keep going";
  } else if (currentTabStatus?.status === "monitored") {
    dot.classList.add("monitored");
    const mins = Math.max(0, Math.round((currentTabStatus.activeSec || 0) / 60));
    titleEl.textContent = `Watching ${currentTabStatus.siteLabel || currentTabStatus.domain}`;
    detailEl.textContent = mins > 0 ? `${mins}m active here · gentle nudges armed` : "Brief visit is fine · watching for drift";
    nudgeBtn.style.display = "inline-block";
  } else {
    titleEl.textContent = "Quiet on this tab";
    detailEl.textContent = "Active on X, Shorts, Instagram, Reddit & more";
  }

  // Render quick swaps
  const list = $("swaps-list");
  list.innerHTML = "";
  for (const swap of (res.topSwaps || []).slice(0, 3)) {
    const btn = document.createElement("button");
    btn.className = "swap-item";
    btn.innerHTML = `
      <span class="swap-icon">${swap.pillarIcon || "✨"}</span>
      <span class="swap-text">
        <div class="swap-name"></div>
        <div class="swap-meta"></div>
      </span>
      <span class="swap-go">→</span>
    `;
    btn.querySelector(".swap-name").textContent = swap.label;
    btn.querySelector(".swap-meta").textContent = swap.learned
      ? `Learned · ${swap.learnedReason || swap.pillarName}`
      : `${swap.pillarName} · ~${swap.durationMin}m`;
    btn.addEventListener("click", async () => {
      const replaceCurrent = currentTabStatus?.status === "monitored";
      await ext.runtime.sendMessage({
        type: "ACCEPT_SWAP",
        action: swap,
        fromSite: replaceCurrent ? (currentTabStatus.siteLabel || "Distracting tab") : "Anchor Popup",
        tabId: replaceCurrent ? currentTabStatus.tabId : undefined,
        replaceTab: replaceCurrent
      });
      window.close();
    });
    list.appendChild(btn);
  }
}

async function saveIntention() {
  const val = $("intention-input").value.trim();
  await ext.runtime.sendMessage({
    type: "UPDATE_PROFILE",
    patch: {
      dailyIntention: val,
      dailyIntentionDate: todayKey()
    }
  });
  const hint = $("intention-hint");
  hint.textContent = val ? "Saved — Anchor will weave this into today's nudges." : "Cleared today's intention.";
  setTimeout(() => {
    hint.textContent = "";
  }, 2600);
}

$("btn-save-intention").addEventListener("click", saveIntention);
$("intention-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveIntention();
});

$("btn-pause").addEventListener("click", async () => {
  const isPaused = currentState?.settings?.pauseUntil && Date.now() < currentState.settings.pauseUntil;
  await ext.runtime.sendMessage({ type: "SET_PAUSE", minutes: isPaused ? 0 : 15 });
  await loadPopup();
});

$("btn-nudge-now").addEventListener("click", async () => {
  await ext.runtime.sendMessage({ type: "TRIGGER_MANUAL_NUDGE" });
  window.close();
});

$("btn-open-hub").addEventListener("click", async () => {
  await ext.runtime.sendMessage({ type: "OPEN_DASHBOARD", hash: "today" });
  window.close();
});

$("btn-sanctuary").addEventListener("click", async () => {
  await ext.runtime.sendMessage({ type: "OPEN_DASHBOARD", hash: "focus" });
  window.close();
});

$("btn-settings").addEventListener("click", async () => {
  await ext.runtime.sendMessage({ type: "OPEN_DASHBOARD", hash: "brain" });
  window.close();
});

loadPopup();
