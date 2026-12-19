/**
 * Direct browser-extension fetch client for optional AI coaching.
 * Supports Google Gemini, OpenAI, Anthropic Claude, and local Ollama.
 * Zero external SDK dependencies — works cleanly in Zen (Firefox) and Safari MV3.
 */

import { getTodayStats } from "../shared/storage.js";
import { summarizeLearnedContext } from "../shared/learner.js";

const VOICE_INSTRUCTIONS = {
  honest_friend:
    "Tone: an honest, grounded, warm friend who genuinely wants what's best for the user. Gently call out doomscroll loops without lecturing, guilt-tripping, or sounding like a corporate wellness app. Conversational, concise, real.",
  supportive_coach:
    "Tone: an encouraging, sharp mentor focused on momentum and small wins. Warm, practical, celebrates every pivot and treats redirecting as an active win.",
  calm_reflective:
    "Tone: calm, minimalist, reflective. Ask one grounded question that gently interrupts autopilot and helps the user choose intentionally."
};

function buildSystemPrompt(profile) {
  const voiceGuide =
    profile.voice === "custom" && profile.customVoicePrompt?.trim()
      ? `Tone: ${profile.customVoicePrompt.trim()}`
      : VOICE_INSTRUCTIONS[profile.voice] || VOICE_INSTRUCTIONS.honest_friend;

  return [
    "You are Anchor, a personal browser focus companion.",
    voiceGuide,
    "Your job is to help the user step away from mindless scrolling (Twitter/X, YouTube Shorts, Instagram, etc.) and pivot toward the things they genuinely want to grow at (chess, building with AI, studying, reading, and their daily intention).",
    "Rules:",
    "- Never sound robotic, preachy, or scolding.",
    "- Never just say 'Your 5 minutes are up!' — reference the specific behavioral pattern, time of day, and their real goals.",
    "- Keep responses crisp: headline <= 8 words, message <= 2-3 punchy sentences.",
    "- Brief intentional visits are fine; you care about catching autopilot loops and long drifts."
  ].join("\n");
}

function buildContextSummary({ stage, context, profile, pillars, memory, swaps, userReply }) {
  const today = getTodayStats(memory);
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const enabledPillars = (pillars || [])
    .filter((p) => p.enabled)
    .map((p) => `- ${p.name} (id: ${p.id}): ${p.currentTarget || p.focusNote}`)
    .join("\n");

  const swapList = (swaps || [])
    .map((s) => `- [${s.pillarId}] ${s.label} (${s.durationMin}m)`)
    .join("\n");

  const recentNotes = (memory.personalNotes || [])
    .slice(-4)
    .map((n) => `- "${n.text}"`)
    .join("\n");

  const learned = summarizeLearnedContext(memory);
  const learnedTopicsStr = learned.topTopics
    .map((t) => `${t.name} (~${Math.max(1, Math.round(t.totalSec / 60))}m)`)
    .join(", ");
  const learnedDestsStr = learned.topDestinations
    .slice(0, 5)
    .map((d) => `- ${d.title} (${d.topicName}, ~${Math.max(1, Math.round(d.totalSec / 60))}m)`)
    .join("\n");

  const lines = [
    `Current local time: ${timeStr}`,
    profile.name ? `User name: ${profile.name}` : "",
    profile.northStar ? `User's why / north star: ${profile.northStar}` : "",
    profile.dailyIntention ? `Today's intention: ${profile.dailyIntention}` : "Today's intention: (not set yet)",
    `User's growth pillars:\n${enabledPillars}`,
    learnedTopicsStr ? `Organically observed focus themes (learned passively from their browsing): ${learnedTopicsStr}` : "",
    learnedDestsStr ? `Specific things they've actually been spending focused time on lately:\n${learnedDestsStr}` : "",
    `Today so far: ${today.redirects} redirects taken, ~${today.reclaimedMin} mins reclaimed, ${Math.round((today.brainrotSec || 0) / 60)}m on distracting feeds, streak ${memory.streakDays || 0} days.`,
    recentNotes ? `Recent things the user told Anchor:\n${recentNotes}` : "",
    `Current situation:`,
    `- Site: ${context.siteLabel} (${context.category})`,
    `- Active time this visit: ${Math.round((context.activeSec || 0) / 60 * 10) / 10} mins`,
    context.shortsCount ? `- Short clips swiped: ${context.shortsCount}` : "",
    context.scrollBursts ? `- Scroll bursts: ${context.scrollBursts}` : "",
    context.impulseCount ? `- Distracting tabs opened in past hour: ${context.impulseCount}` : "",
    context.declaredIntent ? `- Earlier declared intent: "${context.declaredIntent}" (expired: ${!!context.intentExpired})` : "",
    context.snoozeCount ? `- Already snoozed ${context.snoozeCount} time(s) this visit` : "",
    `Available 1-click productive swaps:\n${swapList}`
  ].filter(Boolean);

  if (userReply) {
    lines.push(
      `The user just replied to you inside the nudge: "${userReply}"`,
      `Respond empathetically in 2-3 sentences as their honest friend/companion. If they're genuinely doing a quick specific task (like replying to a DM or searching something), say it's fine to take 3 mins and wrap up (set allowQuickMinutes: 3). If they're tired, suggest a low-energy swap or stepping away from screens.`,
      `Return ONLY valid JSON: {"reply": "string", "allowQuickMinutes": 0, "preferredPillarId": "chess|ai-building|studying|reading"}`
    );
  } else {
    const stageDesc =
      stage === 1
        ? "Stage 1 subtle corner pill (keep message to 1 short sentence, <= 18 words)."
        : stage === 3
        ? "Stage 3 calm 6-second breathing pause (user stayed deep in scrolling or bounced back repeatedly; candid but warm, 2 sentences)."
        : "Stage 2 companion nudge card (personal, specific, encouraging a 1-click swap; 2-3 crisp sentences).";

    lines.push(
      `Intervention stage: ${stageDesc}`,
      `Return ONLY valid JSON: {"headline": "short punchy title", "message": "personalized message", "preferredPillarId": "one pillar id from above"}`
    );
  }

  return lines.join("\n");
}

async function fetchWithTimeout(url, options, timeoutMs = 4800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function callProvider(aiConfig, systemPrompt, userPrompt, timeoutMs = 4800) {
  const provider = aiConfig.provider || "gemini";

  if (provider === "gemini") {
    const model = (aiConfig.model || "gemini-2.5-flash").trim();
    const apiKey = (aiConfig.apiKey || "").trim();
    if (!apiKey) throw new Error("Gemini API key is missing");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.75,
            maxOutputTokens: 260,
            responseMimeType: "application/json"
          }
        })
      },
      timeoutMs
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!text) throw new Error("Empty response from Gemini");
    return text;
  }

  if (provider === "openai") {
    const model = (aiConfig.model || "gpt-4o-mini").trim();
    const apiKey = (aiConfig.apiKey || "").trim();
    if (!apiKey) throw new Error("OpenAI API key is missing");

    const res = await fetchWithTimeout(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.75,
          max_tokens: 240,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        })
      },
      timeoutMs
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || "";
    if (!text) throw new Error("Empty response from OpenAI");
    return text;
  }

  if (provider === "anthropic") {
    const model = (aiConfig.model || "claude-3-5-haiku-latest").trim();
    const apiKey = (aiConfig.apiKey || "").trim();
    if (!apiKey) throw new Error("Anthropic API key is missing");

    const res = await fetchWithTimeout(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        body: JSON.stringify({
          model,
          max_tokens: 260,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }]
        })
      },
      timeoutMs
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Claude HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const text = data?.content?.[0]?.text || "";
    if (!text) throw new Error("Empty response from Claude");
    return text;
  }

  if (provider === "ollama") {
    const baseUrl = (aiConfig.ollamaUrl || "http://localhost:11434").replace(/\/+$/, "");
    const model = (aiConfig.ollamaModel || "llama3.2").trim();

    const res = await fetchWithTimeout(
      `${baseUrl}/api/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        })
      },
      timeoutMs
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Ollama HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const text = data?.message?.content || "";
    if (!text) throw new Error("Empty response from Ollama");
    return text;
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

function parseJsonResponse(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Could not parse JSON from AI response");
  }
}

export async function generateAICoaching({ aiConfig, stage, context, profile, pillars, memory, swaps }) {
  const systemPrompt = buildSystemPrompt(profile);
  const userPrompt = buildContextSummary({ stage, context, profile, pillars, memory, swaps });
  const raw = await callProvider(aiConfig, systemPrompt, userPrompt, 5000);
  const parsed = parseJsonResponse(raw);

  if (!parsed.message) {
    throw new Error("AI response missing message field");
  }

  return {
    headline: String(parsed.headline || "Quick reality check").slice(0, 90),
    message: String(parsed.message).slice(0, 500),
    preferredPillarId: parsed.preferredPillarId || null
  };
}

export async function generateAIReflection({ aiConfig, userReply, context, profile, pillars, memory, swaps }) {
  const systemPrompt = buildSystemPrompt(profile);
  const userPrompt = buildContextSummary({ stage: 2, context, profile, pillars, memory, swaps, userReply });
  const raw = await callProvider(aiConfig, systemPrompt, userPrompt, 7000);
  const parsed = parseJsonResponse(raw);

  return {
    reply: String(parsed.reply || parsed.message || "Heard you — let's make an intentional choice here.").slice(0, 550),
    allowQuickMinutes: Number(parsed.allowQuickMinutes) > 0 ? Math.min(10, Number(parsed.allowQuickMinutes)) : 0,
    preferredPillarId: parsed.preferredPillarId || null
  };
}

export async function testAIConnection(aiConfig, profile) {
  const started = Date.now();
  const systemPrompt = buildSystemPrompt(profile);
  const userPrompt =
    'Connection test: say a friendly 1-sentence hello as Anchor ready to help with chess, building with AI, studying, and reading. Return JSON: {"headline": "Connected", "message": "your hello"}';
  const raw = await callProvider(aiConfig, systemPrompt, userPrompt, 12000);
  const parsed = parseJsonResponse(raw);
  return {
    ok: true,
    latencyMs: Date.now() - started,
    preview: parsed.message || raw.slice(0, 140)
  };
}
