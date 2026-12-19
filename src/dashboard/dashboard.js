import { ext } from "../shared/ext-api.js";
import { AI_PROVIDER_DEFAULTS, todayKey } from "../shared/defaults.js";
import { exportAllData, importAllData, saveMemory } from "../shared/storage.js";

let appState = null;
let learnedSummary = null;
let selectedVoice = "honest_friend";

// Focus Sanctuary timer state
let focusRemainingSec = 15 * 60;
let focusElapsedSec = 0;
let focusInterval = null;

function $(id) {
  return document.getElementById(id);
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}

function switchTab(tabName) {
  const valid = ["today", "focus", "goals", "sites", "brain", "ios"];
  const target = valid.includes(tabName) ? tabName : "today";
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === target);
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${target}`);
  });
  if (location.hash !== `#${target}`) {
    history.replaceState(null, "", `#${target}`);
  }
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

$("btn-go-focus").addEventListener("click", () => switchTab("focus"));

async function refreshState() {
  const res = await ext.runtime.sendMessage({ type: "GET_STATE" });
  if (!res?.state) return;
  appState = res.state;
  learnedSummary = res.learnedSummary || null;
  renderAll();
}

function renderAll() {
  const { profile, pillars, sites, settings, ai, memory } = appState;
  const today = memory.days?.[todayKey()] || {
    redirects: 0,
    reclaimedMin: 0,
    focusMin: 0,
    brainrotSec: 0,
    wins: [],
    domainSec: {},
    hourTriggers: {}
  };

  // Sidebar mode pill
  const aiActive = ai.enabled && (ai.provider === "ollama" || Boolean(ai.apiKey));
  $("sidebar-ai-pill").textContent = aiActive
    ? `Live AI · ${AI_PROVIDER_DEFAULTS[ai.provider]?.label || ai.provider}`
    : "Local Adaptive Coach";

  // Welcome & Profile
  $("welcome-heading").textContent = profile.name ? `Good to see you, ${profile.name}` : "Anchor — Your Focus Hub";
  $("prof-name").value = profile.name || "";
  $("prof-intention").value = profile.dailyIntention || "";
  $("prof-northstar").value = profile.northStar || "";

  // Metrics
  $("m-redirects").textContent = String(today.redirects || 0);
  $("m-reclaimed").textContent = `${today.reclaimedMin || 0}m`;
  $("m-focus").textContent = `${today.focusMin || 0}m`;
  $("m-brainrot").textContent = `${Math.round((today.brainrotSec || 0) / 60)}m`;
  $("m-streak").textContent = `${memory.streakDays || 0}d`;

  // Wins list
  const winsEl = $("wins-list");
  winsEl.innerHTML = "";
  if (!today.wins?.length) {
    winsEl.innerHTML = `<div class="empty-state">No redirects logged today yet. Next time Anchor catches a drift, click any swap to log your first win.</div>`;
  } else {
    for (const w of today.wins.slice(0, 10)) {
      const time = new Date(w.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div>
          <strong>${w.pillarIcon || "✨"} ${escapeHtml(w.actionLabel)}</strong>
          ${w.fromSite ? `<div class="muted-sm">Swapped from ${escapeHtml(w.fromSite)}</div>` : ""}
          ${w.note ? `<div class="muted-sm" style="margin-top:3px; color:#d0d4dc;">“${escapeHtml(w.note)}”</div>` : ""}
        </div>
        <span class="muted-sm">${time}</span>
      `;
      winsEl.appendChild(row);
    }
  }

  // Pattern insights
  const insightsEl = $("insights-box");
  insightsEl.innerHTML = "";
  const domains = Object.entries(today.domainSec || {}).sort((a, b) => b[1] - a[1]);
  if (!domains.length) {
    insightsEl.innerHTML = `<div class="empty-state">Clean slate today! As you browse, Anchor maps which sites and hours tend to pull you into autopilot.</div>`;
  } else {
    for (const [dom, sec] of domains.slice(0, 5)) {
      const mins = Math.max(1, Math.round(sec / 60));
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `<span>${escapeHtml(dom)}</span><span class="accent-amber">${mins}m</span>`;
      insightsEl.appendChild(row);
    }
    const peakHour = Object.entries(today.hourTriggers || {}).sort((a, b) => b[1] - a[1])[0];
    if (peakHour) {
      const h = Number(peakHour[0]);
      const label = h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`;
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `<span>Peak distraction hour</span><span class="muted-sm">Around ${label}</span>`;
      insightsEl.appendChild(row);
    }
  }

  // Focus Sanctuary pillar selector
  const focusSel = $("focus-pillar-select");
  focusSel.innerHTML = "";
  for (const p of pillars) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = `${p.icon} ${p.name}`;
    focusSel.appendChild(opt);
  }
  applyFocusParamsIfPresent();

  // Goals & Pillars
  renderPillars(pillars);

  // Sites & Settings
  $("set-sensitivity").value = settings.sensitivity || "balanced";
  $("set-latenight").value = String(settings.lateNightHour ?? 22);
  $("set-shorts-threshold").value = String(settings.shortsSwipeThreshold ?? 4);
  $("set-enabled").checked = settings.enabled !== false;
  renderSites(sites);

  // Voice & AI
  selectedVoice = profile.voice || "honest_friend";
  renderVoiceSelection();
  $("custom-voice-prompt").value = profile.customVoicePrompt || "";
  $("ai-enabled").checked = Boolean(ai.enabled);
  $("ai-provider").value = ai.provider || "gemini";
  $("ai-model").value = ai.provider === "ollama" ? (ai.ollamaModel || "llama3.2") : (ai.model || "gemini-2.5-flash");
  $("ai-key").value = ai.apiKey || "";
  $("ai-ollama-url").value = ai.ollamaUrl || "http://localhost:11434";
  updateAIProviderFields();

  // Memory notes
  renderMemoryNotes(memory.personalNotes || []);

  // What Anchor Learned Automatically
  $("set-passive-learning").checked = settings.passiveLearningEnabled !== false;
  renderLearnedPanel(learnedSummary);
}

function renderLearnedPanel(summary) {
  const topicsEl = $("learned-topics-row");
  const listEl = $("learned-destinations-list");
  const subEl = $("learned-subtitle");
  topicsEl.innerHTML = "";
  listEl.innerHTML = "";

  if (!summary) return;

  const kwCount = summary.autoKeywordsCount || 0;
  subEl.textContent = kwCount > 0
    ? `Anchor passively learned ${summary.topDestinations?.length || 0} active destinations and ${kwCount} aligned YouTube/learning keywords from your browsing (100% local).`
    : "Anchor quietly learns what you spend focused time on — no manual setup needed. Everything stays 100% local in your browser.";

  for (const t of summary.topTopics || []) {
    const mins = Math.max(1, Math.round((t.totalSec || 0) / 60));
    const chip = document.createElement("span");
    chip.className = "topic-chip";
    chip.textContent = `${t.icon || "✨"} ${t.name} · ~${mins}m`;
    topicsEl.appendChild(chip);
  }

  if (!summary.topDestinations?.length) {
    listEl.innerHTML = `<div class="empty-state">Browse normally (or click "Scan 14-Day History") and Anchor will automatically learn the projects, books, chess boards, and docs you actually care about.</div>`;
    return;
  }

  for (const d of summary.topDestinations.slice(0, 8)) {
    const mins = Math.max(1, Math.round((d.totalSec || 0) / 60));
    const row = document.createElement("div");
    row.className = "list-row";
    row.innerHTML = `
      <div style="min-width:0;">
        <div><strong>${escapeHtml(d.icon || "🧭")} ${escapeHtml(d.title)}</strong></div>
        <div class="muted-sm">${escapeHtml(d.topicName)} · ${escapeHtml(d.domain)} · ~${mins}m observed</div>
      </div>
      <div class="dest-actions">
        <button class="btn btn-ghost ${d.pinned ? "pin-active" : ""}" data-pin="${escapeAttr(d.key)}" style="padding:5px 9px; font-size:12px;">${d.pinned ? "★ Pinned" : "☆ Pin"}</button>
        <button class="btn btn-danger-ghost" data-hide="${escapeAttr(d.key)}" data-domain="${escapeAttr(d.domain)}">Not a goal</button>
      </div>
    `;

    row.querySelector("[data-pin]").addEventListener("click", async () => {
      await ext.runtime.sendMessage({ type: "TOGGLE_PIN_LEARNED", key: d.key });
      await refreshState();
      showToast(d.pinned ? "Unpinned destination" : "Pinned as priority swap!");
    });

    row.querySelector("[data-hide]").addEventListener("click", async () => {
      await ext.runtime.sendMessage({ type: "MUTE_LEARNED", key: d.key, domain: d.domain, muteEntireDomain: false });
      await refreshState();
      showToast("Got it — Anchor won't suggest that again");
    });

    listEl.appendChild(row);
  }
}

function renderPillars(pillars) {
  const wrap = $("pillars-container");
  wrap.innerHTML = "";

  pillars.forEach((p, idx) => {
    const card = document.createElement("div");
    card.className = "pillar-card";

    const actionsHtml = (p.actions || [])
      .map(
        (a, aIdx) => `
        <div class="action-chip-row">
          <div>
            <strong>${escapeHtml(a.label)}</strong>
            <div class="muted-sm">${a.durationMin}m · ${a.type === "url" ? escapeHtml(a.url) : "Focus Sanctuary"}</div>
          </div>
          <button class="btn btn-danger-ghost" data-del-action="${aIdx}">×</button>
        </div>
      `
      )
      .join("");

    card.innerHTML = `
      <div class="pillar-head">
        <div class="pillar-title-wrap">
          <span class="pillar-icon">${escapeHtml(p.icon || "✨")}</span>
          <span class="pillar-name">${escapeHtml(p.name)}</span>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" data-field="enabled" ${p.enabled ? "checked" : ""} />
          <span class="muted-sm">Active</span>
        </label>
      </div>

      <div class="field">
        <label>Current focus / book / project</label>
        <input class="input" data-field="currentTarget" value="${escapeAttr(p.currentTarget || "")}" placeholder="e.g. Currently reading…, building…, studying…" />
      </div>

      <div class="field">
        <label>Aligned YouTube / learning keywords (comma-separated)</label>
        <input class="input" data-field="keywords" value="${escapeAttr((p.keywords || []).join(", "))}" />
      </div>

      <div class="field">
        <label>1-Click Launchpad Actions</label>
        <div class="list-stack" style="margin-top:2px;">${actionsHtml}</div>
      </div>

      <div class="row-between" style="margin-top:4px;">
        <button class="btn btn-ghost" data-act="add-action" style="font-size:12px; padding:6px 10px;">+ Add Action</button>
        <div style="display:flex; gap:6px;">
          ${pillars.length > 1 ? `<button class="btn btn-danger-ghost" data-act="del-pillar">Remove</button>` : ""}
          <button class="btn btn-primary" data-act="save-pillar" style="font-size:12px; padding:7px 12px;">Save</button>
        </div>
      </div>
    `;

    card.querySelector('[data-act="save-pillar"]').addEventListener("click", async () => {
      p.enabled = card.querySelector('[data-field="enabled"]').checked;
      p.currentTarget = card.querySelector('[data-field="currentTarget"]').value.trim();
      p.keywords = card
        .querySelector('[data-field="keywords"]')
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await ext.runtime.sendMessage({ type: "UPDATE_PILLARS", pillars });
      showToast(`Saved ${p.name} pillar`);
    });

    card.querySelectorAll("[data-del-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const aIdx = Number(btn.getAttribute("data-del-action"));
        p.actions.splice(aIdx, 1);
        await ext.runtime.sendMessage({ type: "UPDATE_PILLARS", pillars });
        renderPillars(pillars);
        showToast("Action removed");
      });
    });

    card.querySelector('[data-act="add-action"]').addEventListener("click", async () => {
      const label = prompt(`New 1-click action for ${p.name} (e.g. "Solve 5 tactics" or "Read 15 pages"):`);
      if (!label?.trim()) return;
      const url = prompt("Optional URL to open (leave blank to open Anchor's built-in Focus Sanctuary):");
      const mins = Number(prompt("Estimated duration in minutes:", "10")) || 10;
      p.actions = p.actions || [];
      p.actions.push({
        id: `${p.id}_${Date.now()}`,
        label: label.trim(),
        shortLabel: label.trim().slice(0, 26),
        durationMin: mins,
        energy: mins <= 8 ? "low" : "medium",
        type: url?.trim() ? "url" : "focus",
        url: url?.trim() || "",
        prompt: `Focused ${mins}-minute session on ${p.name}: ${label.trim()}`
      });
      await ext.runtime.sendMessage({ type: "UPDATE_PILLARS", pillars });
      renderPillars(pillars);
      showToast("Added launchpad action");
    });

    card.querySelector('[data-act="del-pillar"]')?.addEventListener("click", async () => {
      if (!confirm(`Remove the "${p.name}" pillar?`)) return;
      pillars.splice(idx, 1);
      await ext.runtime.sendMessage({ type: "UPDATE_PILLARS", pillars });
      renderPillars(pillars);
      showToast("Pillar removed");
    });

    wrap.appendChild(card);
  });
}

$("btn-add-pillar").addEventListener("click", async () => {
  const name = prompt("Name of your new growth pillar (e.g. Writing, Music, Math, Fitness):");
  if (!name?.trim()) return;
  const icon = prompt("Pick a single emoji icon:", "🌱") || "🌱";
  const target = prompt("Current focus or goal for this pillar:", "") || "";
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36).slice(-3);

  appState.pillars.push({
    id,
    name: name.trim(),
    icon: icon.trim(),
    accent: "#7ebc89",
    enabled: true,
    focusNote: target.trim() || `Grow at ${name.trim()}`,
    currentTarget: target.trim() || `15 minutes on ${name.trim()}`,
    preferredHours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    keywords: [name.trim().toLowerCase()],
    productiveDomains: [],
    actions: [
      {
        id: `${id}_sprint`,
        label: `15-min ${name.trim()} sprint`,
        shortLabel: `15m ${name.trim()}`,
        durationMin: 15,
        energy: "medium",
        type: "focus",
        prompt: `Step out of the feed and give ${name.trim()} 15 focused minutes.`
      }
    ]
  });

  await ext.runtime.sendMessage({ type: "UPDATE_PILLARS", pillars: appState.pillars });
  renderAll();
  showToast(`Added ${name.trim()} pillar`);
});

function renderSites(sites) {
  const list = $("sites-list");
  list.innerHTML = "";

  sites.forEach((s, idx) => {
    const row = document.createElement("div");
    row.className = "site-row";
    row.innerHTML = `
      <input type="checkbox" data-f="enabled" ${s.enabled ? "checked" : ""} />
      <div>
        <strong>${escapeHtml(s.label || s.domain)}</strong>
        <div class="muted-sm">${escapeHtml(s.domain)}${s.smartAllowAligned ? " · Smart-allows aligned videos" : ""}</div>
      </div>
      <span class="muted-sm">${s.category === "short_form" ? "Short-form trap" : s.category === "mixed" ? "Mixed (smart)" : "Infinite feed"}</span>
      <input type="number" class="input" data-f="grace" value="${s.graceSec}" min="15" max="900" title="Grace period (seconds)" />
      <input type="number" class="input" data-f="nudge" value="${s.nudgeSec}" min="30" max="1800" title="Full nudge (seconds)" />
      <button class="btn btn-danger-ghost" data-del="${idx}">Remove</button>
    `;

    const persist = async () => {
      s.enabled = row.querySelector('[data-f="enabled"]').checked;
      s.graceSec = Math.max(15, Number(row.querySelector('[data-f="grace"]').value) || 120);
      s.nudgeSec = Math.max(s.graceSec + 20, Number(row.querySelector('[data-f="nudge"]').value) || 240);
      s.pauseSec = Math.max(s.nudgeSec + 60, Math.round(s.nudgeSec * 1.75));
      await ext.runtime.sendMessage({ type: "UPDATE_SITES", sites });
      showToast(`Updated ${s.domain}`);
    };

    row.querySelector('[data-f="enabled"]').addEventListener("change", persist);
    row.querySelector('[data-f="grace"]').addEventListener("change", persist);
    row.querySelector('[data-f="nudge"]').addEventListener("change", persist);
    row.querySelector("[data-del]").addEventListener("click", async () => {
      sites.splice(idx, 1);
      await ext.runtime.sendMessage({ type: "UPDATE_SITES", sites });
      renderSites(sites);
      showToast("Site removed");
    });

    list.appendChild(row);
  });
}

$("btn-add-site").addEventListener("click", async () => {
  const rawDomain = $("new-site-domain").value.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  if (!rawDomain || !rawDomain.includes(".")) {
    showToast("Enter a valid domain like reddit.com");
    return;
  }
  const label = $("new-site-label").value.trim() || rawDomain;
  const graceSec = Math.max(15, Number($("new-site-grace").value) || 120);

  appState.sites.push({
    domain: rawDomain,
    label,
    category: "feed",
    enabled: true,
    graceSec,
    nudgeSec: graceSec * 2,
    pauseSec: graceSec * 3.5
  });

  await ext.runtime.sendMessage({ type: "UPDATE_SITES", sites: appState.sites });
  $("new-site-domain").value = "";
  $("new-site-label").value = "";
  renderSites(appState.sites);
  showToast(`Now monitoring ${rawDomain}`);
});

// Passive learning toggle & 14-day history rescan
$("set-passive-learning").addEventListener("change", async () => {
  const enabled = $("set-passive-learning").checked;
  await ext.runtime.sendMessage({
    type: "UPDATE_SETTINGS",
    patch: { passiveLearningEnabled: enabled }
  });
  showToast(enabled ? "Passive organic learning enabled" : "Passive learning paused");
});

$("btn-rescan-history").addEventListener("click", async () => {
  const btn = $("btn-rescan-history");
  btn.disabled = true;
  btn.textContent = "Scanning…";
  try {
    const res = await ext.runtime.sendMessage({ type: "RESCAN_HISTORY" });
    await refreshState();
    if (res?.ok) {
      showToast(`Learned ${res.destinationsCount || 0} active destinations from your recent history!`);
    } else {
      showToast(`History scan unavailable: ${res?.error || "permission needed"}`);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "Scan 14-Day History";
  }
});

// Inline daily intention auto-save on Enter or blur
async function saveDailyIntentionInline() {
  const val = $("prof-intention").value.trim();
  if (appState && val === (appState.profile.dailyIntention || "")) return;
  await ext.runtime.sendMessage({
    type: "UPDATE_PROFILE",
    patch: {
      dailyIntention: val,
      dailyIntentionDate: todayKey()
    }
  });
  if (appState) appState.profile.dailyIntention = val;
  showToast(val ? "Today's focus saved" : "Cleared today's focus");
}

$("prof-intention").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    saveDailyIntentionInline();
    e.target.blur();
  }
});
$("prof-intention").addEventListener("blur", saveDailyIntentionInline);

// Profile save
$("btn-save-profile").addEventListener("click", async () => {
  await ext.runtime.sendMessage({
    type: "UPDATE_PROFILE",
    patch: {
      name: $("prof-name").value.trim(),
      dailyIntention: $("prof-intention").value.trim(),
      dailyIntentionDate: todayKey(),
      northStar: $("prof-northstar").value.trim(),
      onboarded: true
    }
  });
  await refreshState();
  showToast("Personal profile saved");
});

// Rhythm settings save
$("btn-save-settings").addEventListener("click", async () => {
  await ext.runtime.sendMessage({
    type: "UPDATE_SETTINGS",
    patch: {
      enabled: $("set-enabled").checked,
      sensitivity: $("set-sensitivity").value,
      lateNightHour: Math.min(23, Math.max(18, Number($("set-latenight").value) || 22)),
      shortsSwipeThreshold: Math.min(15, Math.max(2, Number($("set-shorts-threshold").value) || 4))
    }
  });
  showToast("Rhythm settings saved");
});

// Voice selector
function renderVoiceSelection() {
  document.querySelectorAll(".voice-card").forEach((c) => {
    c.classList.toggle("selected", c.dataset.voice === selectedVoice);
  });
  $("custom-voice-wrap").style.display = selectedVoice === "custom" ? "flex" : "none";
}

document.querySelectorAll(".voice-card").forEach((card) => {
  card.addEventListener("click", () => {
    selectedVoice = card.dataset.voice;
    renderVoiceSelection();
  });
});

$("btn-save-voice").addEventListener("click", async () => {
  await ext.runtime.sendMessage({
    type: "UPDATE_PROFILE",
    patch: {
      voice: selectedVoice,
      customVoicePrompt: $("custom-voice-prompt").value.trim()
    }
  });
  showToast("Coaching voice updated");
});

// AI Brain config
function updateAIProviderFields() {
  const provider = $("ai-provider").value;
  const meta = AI_PROVIDER_DEFAULTS[provider] || AI_PROVIDER_DEFAULTS.gemini;
  const isOllama = provider === "ollama";
  $("ai-key-wrap").style.display = isOllama ? "none" : "flex";
  $("ai-ollama-wrap").style.display = isOllama ? "flex" : "none";
  $("ai-key").placeholder = meta.keyPlaceholder;
  $("ai-model").placeholder = meta.defaultModel;
}

$("ai-provider").addEventListener("change", () => {
  const provider = $("ai-provider").value;
  const meta = AI_PROVIDER_DEFAULTS[provider];
  $("ai-model").value = meta?.defaultModel || "";
  updateAIProviderFields();
});

function collectAIConfig() {
  const provider = $("ai-provider").value;
  const modelInput = $("ai-model").value.trim() || AI_PROVIDER_DEFAULTS[provider]?.defaultModel || "";
  return {
    enabled: $("ai-enabled").checked,
    provider,
    apiKey: $("ai-key").value.trim(),
    model: provider === "ollama" ? appState.ai.model : modelInput,
    ollamaModel: provider === "ollama" ? modelInput : appState.ai.ollamaModel,
    ollamaUrl: $("ai-ollama-url").value.trim() || "http://localhost:11434"
  };
}

$("btn-save-ai").addEventListener("click", async () => {
  const patch = collectAIConfig();
  await ext.runtime.sendMessage({ type: "UPDATE_AI", patch });
  await refreshState();
  showToast("AI configuration saved");
});

$("btn-test-ai").addEventListener("click", async () => {
  const patch = collectAIConfig();
  await ext.runtime.sendMessage({ type: "UPDATE_AI", patch });
  const statusEl = $("ai-test-status");
  statusEl.textContent = "Testing connection…";
  statusEl.style.color = "#989da9";

  const res = await ext.runtime.sendMessage({ type: "TEST_AI", aiConfig: patch });
  if (res?.ok) {
    statusEl.textContent = `✓ Connected (${res.latencyMs}ms): "${res.preview}"`;
    statusEl.style.color = "#7ebc89";
  } else {
    statusEl.textContent = `✕ ${res?.error || "Connection failed"}`;
    statusEl.style.color = "#db7c6e";
  }
  await refreshState();
});

// Memory Notes + Export/Import
function renderMemoryNotes(notes) {
  const el = $("memory-notes-list");
  el.innerHTML = "";
  if (!notes.length) {
    el.innerHTML = `<div class="empty-state">When you reply to Anchor during a nudge (e.g. "I'm tired" or "working on my chess bot"), Anchor remembers your context here.</div>`;
    return;
  }
  notes
    .slice()
    .reverse()
    .forEach((n, revIdx) => {
      const origIdx = notes.length - 1 - revIdx;
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div>
          <div>“${escapeHtml(n.text)}”</div>
          <div class="muted-sm">${n.site ? `${escapeHtml(n.site)} · ` : ""}${new Date(n.at).toLocaleDateString()}</div>
        </div>
        <button class="btn btn-danger-ghost" data-del-note="${origIdx}">Forget</button>
      `;
      row.querySelector("[data-del-note]").addEventListener("click", async () => {
        appState.memory.personalNotes.splice(origIdx, 1);
        await saveMemory(appState.memory);
        renderMemoryNotes(appState.memory.personalNotes);
        showToast("Note forgotten");
      });
      el.appendChild(row);
    });
}

$("btn-export-json").addEventListener("click", async () => {
  const data = await exportAllData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `anchor-backup-${todayKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Backup exported (API key excluded for safety)");
});

$("input-import-json").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    await importAllData(parsed);
    await refreshState();
    showToast("Backup imported!");
  } catch (err) {
    showToast(`Import failed: ${err.message}`);
  }
  e.target.value = "";
});

// Focus Sanctuary logic
let appliedQueryOnce = false;
function applyFocusParamsIfPresent() {
  if (appliedQueryOnce) return;
  const params = new URLSearchParams(location.search);
  const label = params.get("label");
  const mins = Number(params.get("mins"));
  const promptText = params.get("prompt");
  const pillar = params.get("pillar");
  const from = params.get("from");

  if (label) $("focus-title").textContent = label;
  if (promptText) $("focus-prompt").textContent = promptText;
  if (from) $("focus-from-chip").textContent = `Reclaimed from ${from}`;
  if (pillar && $("focus-pillar-select").querySelector(`option[value="${pillar}"]`)) {
    $("focus-pillar-select").value = pillar;
  }
  if (mins > 0) {
    focusRemainingSec = mins * 60;
    renderFocusTimer();
  }
  appliedQueryOnce = true;
}

function renderFocusTimer() {
  const m = String(Math.floor(focusRemainingSec / 60)).padStart(2, "0");
  const s = String(focusRemainingSec % 60).padStart(2, "0");
  $("focus-timer").textContent = `${m}:${s}`;
  $("focus-elapsed-label").textContent = `Elapsed: ${Math.floor(focusElapsedSec / 60)}m ${focusElapsedSec % 60}s`;
}

function stopFocusTimer() {
  if (focusInterval) {
    clearInterval(focusInterval);
    focusInterval = null;
  }
  $("btn-timer-toggle").textContent = "Start Focus";
}

$("btn-timer-toggle").addEventListener("click", () => {
  if (focusInterval) {
    stopFocusTimer();
    return;
  }
  $("btn-timer-toggle").textContent = "Pause";
  focusInterval = setInterval(() => {
    focusElapsedSec += 1;
    if (focusRemainingSec > 0) focusRemainingSec -= 1;
    renderFocusTimer();
    if (focusRemainingSec === 0) {
      stopFocusTimer();
      showToast("Focus block complete — log your win!");
    }
  }, 1000);
});

$("btn-timer-plus5").addEventListener("click", () => {
  focusRemainingSec += 5 * 60;
  renderFocusTimer();
});

$("btn-timer-reset").addEventListener("click", () => {
  stopFocusTimer();
  focusRemainingSec = 15 * 60;
  focusElapsedSec = 0;
  renderFocusTimer();
});

document.querySelectorAll(".pill-btn[data-mins]").forEach((btn) => {
  btn.addEventListener("click", () => {
    stopFocusTimer();
    const mins = Number(btn.dataset.mins) || 15;
    focusRemainingSec = mins * 60;
    focusElapsedSec = 0;
    renderFocusTimer();
  });
});

$("btn-log-focus-win").addEventListener("click", async () => {
  stopFocusTimer();
  const pillarId = $("focus-pillar-select").value;
  const pillar = appState?.pillars?.find((p) => p.id === pillarId);
  const mins = Math.max(1, Math.round(focusElapsedSec / 60) || 5);
  const note = $("focus-note").value.trim();
  const label = $("focus-title").textContent || `${pillar?.name || "Focus"} sprint`;

  await ext.runtime.sendMessage({
    type: "LOG_FOCUS_WIN",
    pillarId,
    pillarIcon: pillar?.icon || "✨",
    label,
    minutes: mins,
    note
  });

  $("focus-note").value = "";
  focusElapsedSec = 0;
  renderFocusTimer();
  await refreshState();
  showToast(`Logged ${mins}m win for ${pillar?.name || "your goals"}!`);
  switchTab("today");
});

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

// Route from URL hash
const initialHash = location.hash.replace("#", "");
if (initialHash === "welcome") switchTab("today");
else if (initialHash) switchTab(initialHash);

renderFocusTimer();
refreshState();
