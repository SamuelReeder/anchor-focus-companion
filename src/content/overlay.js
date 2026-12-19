/**
 * Anchor Shadow-DOM Companion Overlay (Classic Content Script).
 * Minimalist, Zen-native dark aesthetic isolated from host site CSS.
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
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      color: #f4f3ef;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    * {
      box-sizing: border-box;
    }

    /* Stage 1: Minimal Ambient Pill */
    .anchor-pill {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483646;
      width: 316px;
      max-width: calc(100vw - 28px);
      background: rgba(14, 15, 19, 0.92);
      backdrop-filter: blur(22px) saturate(140%);
      -webkit-backdrop-filter: blur(22px) saturate(140%);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 14px;
      padding: 13px 14px;
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.06);
      animation: anchorSlideUp 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .anchor-pill-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    .anchor-meta {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 11.5px;
      font-weight: 550;
      letter-spacing: 0.01em;
      color: #a1a6b4;
    }

    .anchor-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #e2ac63;
      box-shadow: 0 0 8px rgba(226, 172, 99, 0.65);
      flex-shrink: 0;
    }

    .anchor-close {
      background: transparent;
      border: none;
      color: #6d7382;
      cursor: pointer;
      font-size: 15px;
      line-height: 1;
      padding: 3px 5px;
      border-radius: 6px;
      transition: color 140ms, background 140ms;
    }

    .anchor-close:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #f4f3ef;
    }

    .anchor-pill-msg {
      font-size: 13px;
      line-height: 1.45;
      color: #e4e3de;
      margin: 0 0 11px 0;
    }

    .anchor-pill-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .anchor-btn {
      font-family: inherit;
      font-size: 12px;
      font-weight: 550;
      border-radius: 9px;
      padding: 7px 11px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: background 140ms, color 140ms, border-color 140ms, transform 100ms;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .anchor-btn:active {
      transform: scale(0.985);
    }

    .anchor-btn-primary {
      background: #f2efe9;
      color: #111216;
      font-weight: 600;
    }

    .anchor-btn-primary:hover {
      background: #ffffff;
    }

    .anchor-btn-ghost {
      background: rgba(255, 255, 255, 0.05);
      border-color: rgba(255, 255, 255, 0.08);
      color: #c5c8d1;
    }

    .anchor-btn-ghost:hover {
      background: rgba(255, 255, 255, 0.09);
      color: #ffffff;
    }

    .anchor-intent-box {
      margin-top: 9px;
      display: flex;
      gap: 6px;
    }

    .anchor-input {
      flex: 1;
      min-width: 0;
      font-family: inherit;
      font-size: 12.5px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 9px;
      padding: 8px 11px;
      color: #f4f3ef;
      outline: none;
      transition: border-color 140ms, background 140ms;
    }

    .anchor-input:focus {
      border-color: rgba(226, 172, 99, 0.5);
      background: rgba(255, 255, 255, 0.065);
    }

    .anchor-input::placeholder {
      color: #6b707e;
    }

    /* Stage 2 & 3: Backdrop + Sleek Centered Card */
    .anchor-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(8, 9, 12, 0.68);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      animation: anchorFadeIn 220ms ease-out;
    }

    .anchor-backdrop.stage-3 {
      background: rgba(7, 8, 11, 0.86);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
    }

    .anchor-card {
      width: 476px;
      max-width: 100%;
      max-height: calc(100vh - 40px);
      overflow-y: auto;
      background: rgba(15, 16, 20, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 20px;
      padding: 24px;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
      animation: anchorCardIn 260ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .anchor-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 14px;
    }

    .anchor-headline {
      font-size: 20px;
      font-weight: 620;
      line-height: 1.25;
      letter-spacing: -0.025em;
      margin: 0 0 8px 0;
      color: #faf9f6;
    }

    .anchor-message {
      font-size: 13.5px;
      line-height: 1.56;
      color: #a9adb9;
      margin: 0 0 20px 0;
    }

    /* Unified Sleek Swaps List */
    .anchor-swaps {
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 13px;
      background: rgba(255, 255, 255, 0.02);
      overflow: hidden;
      margin-bottom: 16px;
    }

    .anchor-swap-row {
      display: flex;
      align-items: center;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      transition: background 140ms;
    }

    .anchor-swap-row:last-child {
      border-bottom: none;
    }

    .anchor-swap-row:hover {
      background: rgba(255, 255, 255, 0.055);
    }

    .anchor-swap-btn {
      flex: 1;
      min-width: 0;
      text-align: left;
      font-family: inherit;
      background: transparent;
      border: none;
      padding: 12px 14px;
      color: #f4f3ef;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 11px;
    }

    .anchor-swap-icon {
      font-size: 15px;
      width: 22px;
      text-align: center;
      flex-shrink: 0;
      opacity: 0.9;
    }

    .anchor-swap-body {
      flex: 1;
      min-width: 0;
    }

    .anchor-swap-title {
      font-size: 13.5px;
      font-weight: 550;
      color: #f4f3ef;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .anchor-swap-meta {
      font-size: 11.5px;
      color: #7c818f;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .anchor-swap-arrow {
      font-size: 14px;
      color: #6f7585;
      transition: transform 140ms, color 140ms;
      flex-shrink: 0;
    }

    .anchor-swap-row:hover .anchor-swap-arrow {
      transform: translateX(2px);
      color: #e2ac63;
    }

    .anchor-mute-btn {
      background: transparent;
      border: none;
      color: #5b606e;
      cursor: pointer;
      padding: 8px 11px;
      font-size: 14px;
      opacity: 0;
      transition: opacity 140ms, color 140ms;
    }

    .anchor-swap-row:hover .anchor-mute-btn {
      opacity: 1;
    }

    .anchor-mute-btn:hover {
      color: #e08d80;
    }

    /* Subtle Talk-Back Input */
    .anchor-chat {
      margin-bottom: 16px;
    }

    .anchor-chat-form {
      display: flex;
      gap: 6px;
    }

    .anchor-chat-reply {
      margin-top: 9px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      border-left: 2px solid #7ebc89;
      font-size: 13px;
      line-height: 1.5;
      color: #d8dbe3;
    }

    /* Minimal Footer */
    .anchor-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }

    .anchor-link-btn {
      background: transparent;
      border: none;
      color: #7b8090;
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      padding: 4px 2px;
      transition: color 140ms;
    }

    .anchor-link-btn:hover {
      color: #f4f3ef;
    }

    .anchor-link-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    /* Stage 3 Minimal Breathing Indicator */
    .anchor-breath-wrap {
      display: flex;
      align-items: center;
      gap: 11px;
      margin-bottom: 16px;
    }

    .anchor-breath-ring {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1.5px solid #e2ac63;
      background: rgba(226, 172, 99, 0.14);
      animation: anchorBreath 6s ease-in-out infinite;
      flex-shrink: 0;
    }

    .anchor-breath-text {
      font-size: 12px;
      color: #8f95a3;
    }

    @keyframes anchorSlideUp {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes anchorFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes anchorCardIn {
      from { opacity: 0; transform: translateY(8px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes anchorBreath {
      0%, 100% { transform: scale(0.8); opacity: 0.55; }
      50% { transform: scale(1.18); opacity: 1; }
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
          <span class="anchor-meta"><span class="anchor-dot"></span> ${escapeHtml(data.trigger?.chip || data.headline || "Anchor")}</span>
          <button class="anchor-close" data-act="dismiss" title="Dismiss">×</button>
        </div>
        <p class="anchor-pill-msg">${escapeHtml(data.message)}</p>
        <div class="anchor-pill-actions">
          ${topSwap ? `<button class="anchor-btn anchor-btn-primary" data-act="swap-top">${escapeHtml(topSwap.shortLabel || topSwap.label)}</button>` : ""}
          <button class="anchor-btn anchor-btn-ghost" data-act="toggle-intent">3m reason</button>
          <button class="anchor-link-btn" data-act="open-card" style="margin-left:auto;">More</button>
        </div>
        <div class="anchor-intent-box" style="display:none;" data-el="intent-box">
          <input class="anchor-input" data-el="intent-input" type="text" placeholder="Quick reason (e.g. 1 DM)…" maxlength="80" />
          <button class="anchor-btn anchor-btn-primary" data-act="save-intent">Set</button>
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
            <span class="anchor-swap-icon">${escapeHtml(s.pillarIcon || "•")}</span>
            <span class="anchor-swap-body">
              <div class="anchor-swap-title">${escapeHtml(s.label)}</div>
              <div class="anchor-swap-meta">${escapeHtml(s.learned ? (s.learnedReason || s.pillarName) : `${s.pillarName} · ${s.durationMin}m`)}</div>
            </span>
            <span class="anchor-swap-arrow">→</span>
          </button>
          ${s.learned ? `<button class="anchor-mute-btn" data-mute-idx="${idx}" title="Don't suggest this">×</button>` : ""}
        </div>
      `
      )
      .join("");

    mount.innerHTML = `
      <div class="anchor-backdrop ${isStage3 ? "stage-3" : ""}" role="dialog" aria-modal="true" aria-label="Anchor companion">
        <div class="anchor-card">
          <div class="anchor-card-top">
            <span class="anchor-meta"><span class="anchor-dot"></span> ${escapeHtml(data.trigger?.chip || "Check-in")}</span>
          </div>

          <h2 class="anchor-headline">${escapeHtml(data.headline || "Quick check-in")}</h2>
          <p class="anchor-message">${escapeHtml(data.message)}</p>

          ${
            isStage3
              ? `
              <div class="anchor-breath-wrap">
                <div class="anchor-breath-ring"></div>
                <div class="anchor-breath-text" data-el="breath-status">One slow breath · unlocks in 6s</div>
              </div>
            `
              : ""
          }

          <div class="anchor-swaps">${swapsHtml}</div>

          <div class="anchor-chat">
            <form class="anchor-chat-form" data-el="chat-form">
              <input class="anchor-input" data-el="chat-input" type="text" placeholder="Reply to Anchor…" maxlength="180" />
              <button class="anchor-btn anchor-btn-ghost" type="submit" data-el="chat-submit">Send</button>
            </form>
            <div data-el="chat-reply-slot"></div>
          </div>

          <div class="anchor-footer">
            <button class="anchor-link-btn" data-act="continue" ${isStage3 ? "disabled" : ""}>
              ${isStage3 ? "Continue in 6s…" : "3 more mins"}
            </button>
            <button class="anchor-link-btn" data-act="focus-sanctuary">Focus timer →</button>
          </div>
        </div>
      </div>
    `;

    mount.querySelectorAll("[data-swap-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-swap-idx"));
        const chosen = swaps[idx];
        if (chosen) handlers.onAcceptSwap?.(chosen);
      });
    });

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

    mount.querySelector('[data-act="focus-sanctuary"]')?.addEventListener("click", () => {
      handlers.onAcceptSwap?.({
        id: "quick_sanctuary",
        pillarId: swaps[0]?.pillarId || "studying",
        pillarIcon: "◎",
        label: "Step away & focus (10m)",
        durationMin: 10,
        type: "focus",
        prompt: "Step away from the feed for 10 quiet minutes."
      });
    });

    const continueBtn = mount.querySelector('[data-act="continue"]');
    if (isStage3) {
      let remaining = 6;
      const breathStatus = mount.querySelector('[data-el="breath-status"]');
      breathTimer = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(breathTimer);
          breathTimer = null;
          if (breathStatus) breathStatus.textContent = "Choose the next 10 minutes on purpose.";
          if (continueBtn) {
            continueBtn.disabled = false;
            continueBtn.textContent = "Continue for 3 mins";
          }
        } else {
          if (breathStatus) breathStatus.textContent = `One slow breath · unlocks in ${remaining}s`;
          if (continueBtn) continueBtn.textContent = `Continue in ${remaining}s…`;
        }
      }, 1000);
    }

    continueBtn?.addEventListener("click", () => {
      clear();
      handlers.onSnooze?.(3);
    });

    const chatForm = mount.querySelector('[data-el="chat-form"]');
    const chatInput = mount.querySelector('[data-el="chat-input"]');
    const chatSubmit = mount.querySelector('[data-el="chat-submit"]');
    const replySlot = mount.querySelector('[data-el="chat-reply-slot"]');

    chatInput?.addEventListener("keydown", (e) => e.stopPropagation());
    chatInput?.addEventListener("keyup", (e) => e.stopPropagation());
    chatInput?.addEventListener("keypress", (e) => e.stopPropagation());

    chatForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = chatInput?.value.trim();
      if (!text) return;
      chatSubmit.disabled = true;
      chatSubmit.textContent = "…";
      try {
        const res = await handlers.onReflect?.(text);
        chatInput.value = "";
        const extraBtn = res?.allowQuickMinutes
          ? `<div style="margin-top:8px;"><button class="anchor-btn anchor-btn-ghost" data-act="accept-quick-mins">Take ${res.allowQuickMinutes}m for this</button></div>`
          : "";
        replySlot.innerHTML = `<div class="anchor-chat-reply">${escapeHtml(res?.reply || "Got you.")}${extraBtn}</div>`;
        replySlot.querySelector('[data-act="accept-quick-mins"]')?.addEventListener("click", () => {
          clear();
          handlers.onSetIntent?.(text.slice(0, 50), res.allowQuickMinutes);
        });
      } finally {
        chatSubmit.disabled = false;
        chatSubmit.textContent = "Send";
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
