/**
 * Anchor Shadow-DOM Companion Overlay (Classic Content Script).
 * Renders Stage 1 (ambient pill), Stage 2 (personalized companion card + quick reflection),
 * and Stage 3 (calm 6-second breathing reset) completely isolated from host site CSS.
 */

(() => {
  if (window.__ANCHOR_OVERLAY__) return;

  const HOST_ID = "anchor-companion-shadow-host";
  let hostEl = null;
  let shadowRoot = null;
  let breathTimer = null;

  const STYLES = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
      color: #f2efe9;
      -webkit-font-smoothing: antialiased;
    }

    * {
      box-sizing: border-box;
    }

    /* Stage 1: Subtle Ambient Companion Pill */
    .anchor-pill {
      position: fixed;
      right: 22px;
      bottom: 22px;
      z-index: 2147483646;
      width: 348px;
      max-width: calc(100vw - 32px);
      background: rgba(20, 21, 25, 0.94);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.11);
      border-radius: 16px;
      padding: 14px 16px;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(224, 164, 88, 0.12);
      animation: anchorSlideUp 280ms cubic-bezier(0.22, 1, 0.36, 1);
      color: #f2efe9;
    }

    .anchor-pill-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 6px;
    }

    .anchor-brand {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: #e0a458;
    }

    .anchor-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #e0a458;
      box-shadow: 0 0 10px rgba(224, 164, 88, 0.7);
      flex-shrink: 0;
    }

    .anchor-close {
      background: transparent;
      border: none;
      color: #969aa6;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      padding: 4px 6px;
      border-radius: 8px;
      transition: background 150ms, color 150ms;
    }

    .anchor-close:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #f2efe9;
    }

    .anchor-pill-msg {
      font-size: 13.5px;
      line-height: 1.45;
      color: #e4e1db;
      margin: 0 0 12px 0;
    }

    .anchor-pill-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .anchor-btn {
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 500;
      border-radius: 10px;
      padding: 8px 12px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: transform 120ms, background 150ms, border-color 150ms;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .anchor-btn:active {
      transform: scale(0.98);
    }

    .anchor-btn-primary {
      background: linear-gradient(135deg, #e0a458, #cf8a3b);
      color: #161411;
      font-weight: 600;
    }

    .anchor-btn-primary:hover {
      filter: brightness(1.06);
    }

    .anchor-btn-ghost {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.10);
      color: #dcd9d2;
    }

    .anchor-btn-ghost:hover {
      background: rgba(255, 255, 255, 0.11);
      color: #ffffff;
    }

    .anchor-intent-box {
      margin-top: 10px;
      display: flex;
      gap: 6px;
    }

    .anchor-input {
      flex: 1;
      min-width: 0;
      font-family: inherit;
      font-size: 13px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      padding: 8px 11px;
      color: #f2efe9;
      outline: none;
    }

    .anchor-input:focus {
      border-color: rgba(224, 164, 88, 0.65);
      background: rgba(255, 255, 255, 0.09);
    }

    .anchor-input::placeholder {
      color: #848996;
    }

    /* Stage 2 & 3: Backdrop + Companion Card */
    .anchor-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(11, 12, 15, 0.72);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      animation: anchorFadeIn 240ms ease-out;
    }

    .anchor-backdrop.stage-3 {
      background: rgba(10, 11, 14, 0.88);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
    }

    .anchor-card {
      width: 540px;
      max-width: 100%;
      max-height: calc(100vh - 40px);
      overflow-y: auto;
      background: #16181d;
      border: 1px solid rgba(255, 255, 255, 0.11);
      border-radius: 22px;
      padding: 24px 26px;
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(224, 164, 88, 0.10);
      animation: anchorCardIn 300ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .anchor-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }

    .anchor-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 500;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(224, 164, 88, 0.14);
      border: 1px solid rgba(224, 164, 88, 0.28);
      color: #ecc07f;
    }

    .anchor-source-tag {
      font-size: 11px;
      color: #8b909e;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
    }

    .anchor-headline {
      font-size: 21px;
      font-weight: 650;
      line-height: 1.25;
      letter-spacing: -0.02em;
      margin: 0 0 10px 0;
      color: #faf7f2;
    }

    .anchor-message {
      font-size: 14.5px;
      line-height: 1.58;
      color: #cbc8c0;
      margin: 0 0 20px 0;
    }

    .anchor-section-label {
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #8b909e;
      margin: 0 0 10px 0;
    }

    .anchor-swaps {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 18px;
    }

    .anchor-swap-btn {
      width: 100%;
      text-align: left;
      font-family: inherit;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 14px;
      padding: 12px 14px;
      color: #f2efe9;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 12px;
      transition: background 150ms, border-color 150ms, transform 140ms;
    }

    .anchor-swap-btn:hover {
      background: rgba(224, 164, 88, 0.11);
      border-color: rgba(224, 164, 88, 0.42);
      transform: translateY(-1px);
    }

    .anchor-swap-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.06);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      flex-shrink: 0;
    }

    .anchor-swap-body {
      flex: 1;
      min-width: 0;
    }

    .anchor-swap-title {
      font-size: 14px;
      font-weight: 600;
      color: #faf7f2;
      margin-bottom: 2px;
    }

    .anchor-swap-meta {
      font-size: 12px;
      color: #999ea9;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .anchor-learned-tag {
      font-size: 10.5px;
      color: #9ed4a8;
      background: rgba(126, 188, 137, 0.14);
      border: 1px solid rgba(126, 188, 137, 0.28);
      padding: 1px 6px;
      border-radius: 999px;
    }

    .anchor-swap-row {
      display: flex;
      align-items: stretch;
      gap: 6px;
    }

    .anchor-mute-btn {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      color: #7d8391;
      cursor: pointer;
      padding: 0 9px;
      font-size: 14px;
      transition: background 140ms, color 140ms;
    }

    .anchor-mute-btn:hover {
      background: rgba(219, 124, 110, 0.14);
      color: #ebb0a7;
      border-color: rgba(219, 124, 110, 0.35);
    }

    .anchor-swap-arrow {
      font-size: 15px;
      color: #e0a458;
      opacity: 0.75;
      transition: transform 150ms, opacity 150ms;
    }

    .anchor-swap-btn:hover .anchor-swap-arrow {
      transform: translateX(3px);
      opacity: 1;
    }

    /* Quick Reflection / Talk back */
    .anchor-chat {
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding-top: 14px;
      margin-bottom: 16px;
    }

    .anchor-chat-form {
      display: flex;
      gap: 8px;
    }

    .anchor-chat-reply {
      margin-top: 10px;
      padding: 11px 13px;
      border-radius: 12px;
      background: rgba(126, 188, 137, 0.10);
      border: 1px solid rgba(126, 188, 137, 0.25);
      font-size: 13.5px;
      line-height: 1.5;
      color: #e3eee5;
    }

    .anchor-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      padding-top: 14px;
    }

    .anchor-link-btn {
      background: transparent;
      border: none;
      color: #8f95a3;
      font-family: inherit;
      font-size: 12.5px;
      cursor: pointer;
      padding: 6px 4px;
      transition: color 150ms;
    }

    .anchor-link-btn:hover {
      color: #f2efe9;
    }

    .anchor-link-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    /* Stage 3 Breathing Ring */
    .anchor-breath-wrap {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      margin-bottom: 18px;
    }

    .anchor-breath-ring {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 2px solid #e0a458;
      background: rgba(224, 164, 88, 0.15);
      animation: anchorBreath 6s ease-in-out infinite;
      flex-shrink: 0;
    }

    .anchor-breath-text {
      font-size: 13px;
      color: #d3d0c8;
    }

    @keyframes anchorSlideUp {
      from { opacity: 0; transform: translateY(14px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes anchorFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes anchorCardIn {
      from { opacity: 0; transform: translateY(12px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes anchorBreath {
      0%, 100% { transform: scale(0.84); opacity: 0.65; }
      50% { transform: scale(1.12); opacity: 1; }
    }
  `;

  function ensureHost() {
    if (hostEl && document.documentElement.contains(hostEl)) {
      return shadowRoot;
    }
    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    shadowRoot = hostEl.attachShadow({ mode: "open" });
    const styleTag = document.createElement("style");
    styleTag.textContent = STYLES;
    shadowRoot.appendChild(styleTag);
    const mount = document.createElement("div");
    mount.id = "anchor-mount";
    shadowRoot.appendChild(mount);
    document.documentElement.appendChild(hostEl);
    return shadowRoot;
  }

  function clear() {
    if (breathTimer) {
      clearInterval(breathTimer);
      breathTimer = null;
    }
    if (shadowRoot) {
      const mount = shadowRoot.getElementById("anchor-mount");
      if (mount) mount.innerHTML = "";
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showStage1(data, handlers) {
    const root = ensureHost();
    const mount = root.getElementById("anchor-mount");
    const topSwap = (data.swaps || [])[0];

    mount.innerHTML = `
      <div class="anchor-pill" role="dialog" aria-label="Anchor check-in">
        <div class="anchor-pill-top">
          <span class="anchor-brand"><span class="anchor-dot"></span> Anchor · ${escapeHtml(data.headline || "Quick check")}</span>
          <button class="anchor-close" data-act="dismiss" title="Dismiss for now">×</button>
        </div>
        <p class="anchor-pill-msg">${escapeHtml(data.message)}</p>
        <div class="anchor-pill-actions">
          ${topSwap ? `<button class="anchor-btn anchor-btn-primary" data-act="swap-top">${escapeHtml(topSwap.pillarIcon || "✨")} ${escapeHtml(topSwap.shortLabel || topSwap.label)}</button>` : ""}
          <button class="anchor-btn anchor-btn-ghost" data-act="toggle-intent">Quick reason (3m)</button>
          <button class="anchor-btn anchor-btn-ghost" data-act="open-card">More swaps</button>
        </div>
        <div class="anchor-intent-box" style="display:none;" data-el="intent-box">
          <input class="anchor-input" data-el="intent-input" type="text" placeholder="e.g. Replying to 1 DM, checking score..." maxlength="80" />
          <button class="anchor-btn anchor-btn-primary" data-act="save-intent">Go</button>
        </div>
      </div>
    `;

    mount.querySelector('[data-act="dismiss"]')?.addEventListener("click", () => {
      clear();
      handlers.onDismiss?.();
    });

    mount.querySelector('[data-act="swap-top"]')?.addEventListener("click", () => {
      if (topSwap) handlers.onAcceptSwap?.(topSwap);
    });

    mount.querySelector('[data-act="open-card"]')?.addEventListener("click", () => {
      handlers.onRequestFullCard?.();
    });

    const intentBox = mount.querySelector('[data-el="intent-box"]');
    const intentInput = mount.querySelector('[data-el="intent-input"]');
    mount.querySelector('[data-act="toggle-intent"]')?.addEventListener("click", () => {
      intentBox.style.display = intentBox.style.display === "none" ? "flex" : "none";
      if (intentBox.style.display === "flex") intentInput?.focus();
    });

    const submitIntent = () => {
      const reason = intentInput?.value.trim() || "Quick intentional check";
      clear();
      handlers.onSetIntent?.(reason, 3);
    };

    mount.querySelector('[data-act="save-intent"]')?.addEventListener("click", submitIntent);
    intentInput?.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") submitIntent();
    });
  }

  function showModalStage(stage, data, handlers) {
    const root = ensureHost();
    const mount = root.getElementById("anchor-mount");
    const swaps = data.swaps || [];
    const isStage3 = stage === 3;

    const swapsHtml = swaps
      .map(
        (s, idx) => `
        <div class="anchor-swap-row" data-swap-row="${idx}">
          <button class="anchor-swap-btn" data-swap-idx="${idx}">
            <span class="anchor-swap-icon">${escapeHtml(s.pillarIcon || "✨")}</span>
            <span class="anchor-swap-body">
              <div class="anchor-swap-title">${escapeHtml(s.label)}</div>
              <div class="anchor-swap-meta">
                ${s.learned ? `<span class="anchor-learned-tag">Learned</span>` : ""}
                <span>${escapeHtml(s.learned ? (s.learnedReason || s.pillarName) : `${s.pillarName} · ~${s.durationMin}m${s.type === "focus" ? " · Focus Sanctuary" : ""}`)}</span>
              </div>
            </span>
            <span class="anchor-swap-arrow">→</span>
          </button>
          ${s.learned ? `<button class="anchor-mute-btn" data-mute-idx="${idx}" title="Not a goal — don't suggest this again">×</button>` : ""}
        </div>
      `
      )
      .join("");

    const sourceBadge = data.source === "ai" ? `Live AI (${escapeHtml(data.provider || "AI")})` : "Personal Local Coach";

    mount.innerHTML = `
      <div class="anchor-backdrop ${isStage3 ? "stage-3" : ""}" role="dialog" aria-modal="true" aria-label="Anchor companion">
        <div class="anchor-card">
          <div class="anchor-card-header">
            <span class="anchor-chip">⚓ ${escapeHtml(data.trigger?.chip || "Focus check-in")}</span>
            <span class="anchor-source-tag">${sourceBadge}</span>
          </div>

          <h2 class="anchor-headline">${escapeHtml(data.headline || "Quick check-in")}</h2>
          <p class="anchor-message">${escapeHtml(data.message)}</p>

          ${
            isStage3
              ? `
              <div class="anchor-breath-wrap">
                <div class="anchor-breath-ring"></div>
                <div class="anchor-breath-text" data-el="breath-status">Take one slow breath… unlocking mindful continue in 6s</div>
              </div>
            `
              : ""
          }

          <div class="anchor-section-label">Swap to something you'll actually feel good about</div>
          <div class="anchor-swaps">${swapsHtml}</div>

          <div class="anchor-chat">
            <form class="anchor-chat-form" data-el="chat-form">
              <input class="anchor-input" data-el="chat-input" type="text" placeholder="Talk to Anchor… (e.g. 'I'm tired', 'checking 1 DM', 'stuck on what to build')" maxlength="180" />
              <button class="anchor-btn anchor-btn-ghost" type="submit" data-el="chat-submit">Reply</button>
            </form>
            <div data-el="chat-reply-slot"></div>
          </div>

          <div class="anchor-footer">
            <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
              <button class="anchor-link-btn" data-act="continue" ${isStage3 ? "disabled" : ""}>
                ${isStage3 ? "Wait 6s to continue…" : "Give me 3 more mins"}
              </button>
              <button class="anchor-link-btn" data-act="open-settings">Goals & settings</button>
            </div>
            <button class="anchor-btn anchor-btn-primary" data-act="focus-sanctuary">Step away to Focus Sanctuary</button>
          </div>
        </div>
      </div>
    `;

    // Bind swap buttons
    mount.querySelectorAll("[data-swap-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-swap-idx"));
        const chosen = swaps[idx];
        if (chosen) handlers.onAcceptSwap?.(chosen);
      });
    });

    // Bind 1-click "Not a goal" feedback for learned swaps
    mount.querySelectorAll("[data-mute-idx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.getAttribute("data-mute-idx"));
        const chosen = swaps[idx];
        if (!chosen) return;
        const row = mount.querySelector(`[data-swap-row="${idx}"]`);
        if (row) row.remove();
        await handlers.onMuteLearned?.(chosen);
      });
    });

    // Quick Focus Sanctuary button
    mount.querySelector('[data-act="focus-sanctuary"]')?.addEventListener("click", () => {
      handlers.onAcceptSwap?.({
        id: "quick_sanctuary",
        pillarId: swaps[0]?.pillarId || "studying",
        pillarIcon: "⚓",
        label: "Step away & reset (10m)",
        durationMin: 10,
        type: "focus",
        prompt: "You chose to close the feed. Take 10 quiet minutes for your book, chess board, notes, or next build step."
      });
    });

    // Settings link
    mount.querySelector('[data-act="open-settings"]')?.addEventListener("click", () => {
      handlers.onOpenDashboard?.();
    });

    // Continue / Snooze button (with 6s breath timer on Stage 3)
    const continueBtn = mount.querySelector('[data-act="continue"]');
    if (isStage3) {
      let remaining = 6;
      const breathStatus = mount.querySelector('[data-el="breath-status"]');
      breathTimer = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(breathTimer);
          breathTimer = null;
          if (breathStatus) breathStatus.textContent = "Breath complete. Choose what feels right for the next 10 minutes.";
          if (continueBtn) {
            continueBtn.disabled = false;
            continueBtn.textContent = "Continue for 3 mins anyway";
          }
        } else {
          if (breathStatus) breathStatus.textContent = `Take one slow breath… unlocking mindful continue in ${remaining}s`;
          if (continueBtn) continueBtn.textContent = `Wait ${remaining}s to continue…`;
        }
      }, 1000);
    }

    continueBtn?.addEventListener("click", () => {
      clear();
      handlers.onSnooze?.(3);
    });

    // Interactive reflection chat
    const chatForm = mount.querySelector('[data-el="chat-form"]');
    const chatInput = mount.querySelector('[data-el="chat-input"]');
    const chatSubmit = mount.querySelector('[data-el="chat-submit"]');
    const replySlot = mount.querySelector('[data-el="chat-reply-slot"]');

    // Prevent host page (like YouTube/Twitter keyboard shortcuts!) from hijacking typing inside our input
    chatInput?.addEventListener("keydown", (e) => e.stopPropagation());
    chatInput?.addEventListener("keyup", (e) => e.stopPropagation());
    chatInput?.addEventListener("keypress", (e) => e.stopPropagation());

    chatForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = chatInput?.value.trim();
      if (!text) return;
      chatSubmit.disabled = true;
      chatSubmit.textContent = "Thinking…";
      try {
        const res = await handlers.onReflect?.(text);
        chatInput.value = "";
        const extraBtn = res?.allowQuickMinutes
          ? `<div style="margin-top:8px;"><button class="anchor-btn anchor-btn-ghost" data-act="accept-quick-mins">Take ${res.allowQuickMinutes} focused mins for this</button></div>`
          : "";
        replySlot.innerHTML = `<div class="anchor-chat-reply">${escapeHtml(res?.reply || "Got you.")}${extraBtn}</div>`;
        replySlot.querySelector('[data-act="accept-quick-mins"]')?.addEventListener("click", () => {
          clear();
          handlers.onSetIntent?.(text.slice(0, 50), res.allowQuickMinutes);
        });
      } finally {
        chatSubmit.disabled = false;
        chatSubmit.textContent = "Reply";
      }
    });
  }

  window.__ANCHOR_OVERLAY__ = {
    showStage1,
    showStage2: (data, handlers) => showModalStage(2, data, handlers),
    showStage3: (data, handlers) => showModalStage(3, data, handlers),
    clear
  };
})();
