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

  const { profile, settings, memory } = currentState;
  const today = memory.days?.[todayKey()] || { redirects: 0, reclaimedMin: 0 };

  $("intention-input").value = profile.dailyIntention || "";
  $("stat-redirects").textContent = String(today.redirects || 0);
  $("stat-reclaimed").textContent = `${today.reclaimedMin || 0}m`;
  $("stat-streak").textContent = `${memory.streakDays || 0}d`;

  const isPaused = settings.pauseUntil && Date.now() < settings.pauseUntil;
  const pauseBtn = $("btn-pause");
  if (isPaused) {
    const minsLeft = Math.max(1, Math.ceil((settings.pauseUntil - Date.now()) / 60000));
    pauseBtn.textContent = `Resume (${minsLeft}m)`;
    pauseBtn.classList.add("paused-active");
  } else {
    pauseBtn.textContent = "Pause 15m";
    pauseBtn.classList.remove("paused-active");
  }

  const dot = $("tab-dot");
  const titleEl = $("tab-title");
  const detailEl = $("tab-detail");
  const nudgeBtn = $("btn-nudge-now");

  dot.className = "status-dot";
  nudgeBtn.style.display = "none";

  if (isPaused) {
    dot.classList.add("paused");
    titleEl.textContent = "Paused";
    detailEl.textContent = "Intentional break";
  } else if (currentTabStatus?.status === "aligned") {
    dot.classList.add("aligned");
    titleEl.textContent = currentTabStatus.pillarName || "Aligned";
    detailEl.textContent = "In flow";
  } else if (currentTabStatus?.status === "monitored") {
    dot.classList.add("monitored");
    const mins = Math.max(0, Math.round((currentTabStatus.activeSec || 0) / 60));
    titleEl.textContent = currentTabStatus.siteLabel || currentTabStatus.domain;
    detailEl.textContent = mins > 0 ? `${mins}m` : "Watching";
    nudgeBtn.style.display = "inline-block";
  } else {
    titleEl.textContent = "Quiet on this tab";
    detailEl.textContent = "Auto-learning";
  }

  const list = $("swaps-list");
  list.innerHTML = "";
  for (const swap of (res.topSwaps || []).slice(0, 3)) {
    const btn = document.createElement("button");
    btn.className = "swap-item";
    btn.innerHTML = `
      <span class="swap-icon">${swap.pillarIcon || "•"}</span>
      <span class="swap-text">
        <div class="swap-name"></div>
        <div class="swap-meta"></div>
      </span>
      <span class="swap-go">→</span>
    `;
    btn.querySelector(".swap-name").textContent = swap.label;
    btn.querySelector(".swap-meta").textContent = swap.learned
      ? (swap.learnedReason || swap.pillarName)
      : `${swap.pillarName} · ${swap.durationMin}m`;
    btn.addEventListener("click", async () => {
      const replaceCurrent = currentTabStatus?.status === "monitored";
      await ext.runtime.sendMessage({
        type: "ACCEPT_SWAP",
        action: swap,
        fromSite: replaceCurrent ? (currentTabStatus.siteLabel || "Distracting tab") : "Anchor",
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
  if (currentState && val === (currentState.profile.dailyIntention || "")) return;
  await ext.runtime.sendMessage({
    type: "UPDATE_PROFILE",
    patch: {
      dailyIntention: val,
      dailyIntentionDate: todayKey()
    }
  });
  if (currentState) currentState.profile.dailyIntention = val;
  const hint = $("intention-hint");
  hint.textContent = "✓";
  setTimeout(() => {
    hint.textContent = "";
  }, 1800);
}

$("intention-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    saveIntention();
    e.target.blur();
  }
});
$("intention-input").addEventListener("blur", saveIntention);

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
