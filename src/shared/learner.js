/**
 * Anchor Organic Learning Engine (100% local, zero manual setup required).
 * Passively observes focused browsing + optional 14-day cold-start history scan
 * to discover what the user actually builds, studies, plays, and reads —
 * then synthesizes personalized launchpads, topic weights, and aligned YouTube keywords.
 */

import { normalizeDomain, domainMatches } from "./classifier.js";
import { todayKey } from "./defaults.js";

const NOISE_DOMAINS = new Set([
  "google.com", "bing.com", "duckduckgo.com", "search.yahoo.com", "kagi.com", "ecosia.org",
  "mail.google.com", "outlook.live.com", "outlook.office.com", "calendar.google.com",
  "accounts.google.com", "login.microsoftonline.com", "appleid.apple.com", "auth0.com",
  "amazon.com", "ebay.com", "walmart.com", "target.com", "bestbuy.com", "etsy.com",
  "paypal.com", "venmo.com", "chase.com", "bankofamerica.com", "wellsfargo.com", "citi.com",
  "americanexpress.com", "capitalone.com", "stripe.com", "checkout.stripe.com",
  "discord.com", "slack.com", "web.whatsapp.com", "messenger.com", "teams.microsoft.com",
  "zoom.us", "meet.google.com", "weather.com", "maps.google.com",
  "netflix.com", "hulu.com", "disneyplus.com", "max.com", "primevideo.com", "spotify.com"
]);

const NOISE_PATH_REGEX = /(\/(login|signin|sign-in|signup|sign-up|register|auth|oauth|sso|logout|checkout|cart|basket|billing|payment|invoice|settings|account|preferences|privacy|terms|404|error|verify|confirm|reset-password)\b)/i;

const NOISE_TITLE_REGEX = /^(new tab|home|untitled|loading|just a moment|sign in|log in|access denied|404|not found|google|bing|duckduckgo|inbox|search results)/i;

const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "your", "about", "into", "over",
  "what", "when", "where", "which", "while", "how", "why", "who", "will", "just", "more",
  "some", "than", "then", "them", "they", "have", "been", "being", "were", "their", "there",
  "here", "make", "made", "using", "used", "guide", "page", "home", "index", "dashboard",
  "docs", "documentation", "article", "post", "video", "youtube", "github", "google",
  "free", "online", "best", "new", "part", "episode", "chapter", "view", "open", "app",
  "web", "site", "com", "org", "net", "http", "https", "www", "html", "untitled", "login"
]);

// Built-in organic topic detectors beyond the 4 default pillars
const ORGANIC_TOPICS = [
  {
    id: "chess",
    name: "Chess",
    icon: "♟️",
    domains: ["lichess.org", "chess.com", "chesstempo.com", "chessable.com", "2700chess.com", "chessgames.com"],
    terms: ["chess", "lichess", "endgame", "opening", "gambit", "tactics", "sicilian", "caro-kann", "naroditsky", "gothamchess", "carlsen"]
  },
  {
    id: "ai-building",
    name: "Building with AI",
    icon: "⚡",
    domains: [
      "github.com", "aistudio.google.com", "huggingface.co", "claude.ai", "chatgpt.com",
      "platform.openai.com", "console.anthropic.com", "colab.research.google.com",
      "kaggle.com", "replit.com", "vercel.com", "stackoverflow.com", "developer.mozilla.org",
      "docs.python.org", "npmjs.com", "pypi.org", "cursor.com", "ollama.com", "langchain.com"
    ],
    terms: ["llm", "agent", "prompt", "python", "typescript", "javascript", "react", "api", "neural", "transformer", "mcp", "coding", "programming", "github", "repo", "rust", "golang", "docker", "machine learning"]
  },
  {
    id: "studying",
    name: "Studying",
    icon: "🎯",
    domains: [
      "ankiweb.net", "khanacademy.org", "coursera.org", "edx.org", "brilliant.org",
      "ocw.mit.edu", "arxiv.org", "scholar.google.com", "wolframalpha.com", "desmos.com",
      "overleaf.com", "quizlet.com", "leetcode.com", "projecteuler.net", "math.stackexchange.com"
    ],
    terms: ["lecture", "course", "textbook", "calculus", "linear algebra", "algorithm", "physics", "theorem", "proof", "flashcards", "study", "exam", "homework", "syllabus", "university", "stanford", "mit"]
  },
  {
    id: "reading",
    name: "Reading",
    icon: "📖",
    domains: [
      "read.amazon.com", "readwise.io", "gutenberg.org", "paulgraham.com", "substack.com",
      "lesswrong.com", "aeon.co", "astralcodexten.com", "gwern.net", "goodreads.com",
      "en.wikipedia.org", "plato.stanford.edu", "farnamstreet.com", "fs.blog", "theatlantic.com"
    ],
    terms: ["book", "essay", "novel", "philosophy", "biography", "history", "literature", "chapter", "reading", "kindle", "memoir"]
  },
  {
    id: "writing",
    name: "Writing",
    icon: "✍️",
    domains: ["docs.google.com", "notion.so", "obsidian.md", "medium.com", "ghost.org"],
    terms: ["draft", "outline", "journal", "notes", "blog", "writing", "manuscript"]
  },
  {
    id: "languages",
    name: "Languages",
    icon: "🌐",
    domains: ["duolingo.com", "wanikani.com", "bunpro.jp", "spanishdict.com", "lingq.com", "jisho.org", "memrise.com"],
    terms: ["vocabulary", "grammar", "kanji", "spanish", "french", "japanese", "german", "mandarin", "conjugation"]
  },
  {
    id: "music",
    name: "Music",
    icon: "🎹",
    domains: ["musescore.com", "ultimate-guitar.com", "musictheory.net", "hooktheory.com", "ableton.com"],
    terms: ["piano", "guitar", "chord", "music theory", "sheet music", "synth", "composition", "ableton"]
  },
  {
    id: "design",
    name: "Design & 3D",
    icon: "🎨",
    domains: ["figma.com", "blender.org", "shadertoy.com", "threejs.org", "dribbble.com", "behance.net"],
    terms: ["figma", "blender", "shader", "typography", "ui design", "3d modeling", "cad"]
  }
];

export function ensureLearnedState(memory) {
  if (!memory.learned || typeof memory.learned !== "object") {
    memory.learned = {
      destinations: {},
      topics: {},
      autoKeywords: {},
      mutedDomains: [],
      mutedKeys: [],
      lastHistoryScanAt: 0
    };
  }
  const l = memory.learned;
  if (!l.destinations) l.destinations = {};
  if (!l.topics) l.topics = {};
  if (!l.autoKeywords) l.autoKeywords = {};
  if (!Array.isArray(l.mutedDomains)) l.mutedDomains = [];
  if (!Array.isArray(l.mutedKeys)) l.mutedKeys = [];
  return l;
}

export function cleanTitle(rawTitle, domain) {
  let t = (rawTitle || "").trim();
  // Strip common site suffixes
  t = t
    .replace(/\s*[-–—|·•]\s*(YouTube|GitHub|Notion|Google Docs|Wikipedia|Substack|Medium|Readwise|Khan Academy|Coursera|Lichess|lichess\.org|Chess\.com)\s*$/i, "")
    .replace(/^\(\d+\)\s*/, "") // strip "(3) " unread count prefixes
    .replace(/\s+/g, " ")
    .trim();

  if (!t || t.length < 3) {
    return domain || "Focused page";
  }
  return t.length > 68 ? `${t.slice(0, 65).trim()}…` : t;
}

/**
 * Normalize a URL into a clean, reusable destination key & launch URL so Anchor groups
 * pages smartly (e.g., GitHub repo subpages -> repo root; Lichess puzzle #1234 -> /training).
 */
export function canonicalizeDestination(rawUrl, rawTitle = "") {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

  const domain = normalizeDomain(parsed.hostname);
  const path = parsed.pathname || "/";
  const lowerPath = path.toLowerCase();

  // Filter obvious noise/utility/sensitive pages
  if (NOISE_DOMAINS.has(domain)) return null;
  if (domain === "localhost" || domain === "127.0.0.1") {
    // Only keep localhost if it has a real project title (not generic/blank)
    if (!rawTitle || NOISE_TITLE_REGEX.test(rawTitle.trim())) return null;
  }
  if (NOISE_PATH_REGEX.test(lowerPath)) return null;
  if (rawTitle && NOISE_TITLE_REGEX.test(rawTitle.trim())) return null;

  // Strip tracking query params
  const cleanSearch = new URLSearchParams(parsed.search);
  for (const k of [...cleanSearch.keys()]) {
    if (/^(utm_|fbclid|gclid|ref|source|si|feature|t)$/i.test(k)) {
      cleanSearch.delete(k);
    }
  }

  // Special smart grouping for high-value productive sites:
  // 1. GitHub repo pages -> group by owner/repo
  if (domain === "github.com") {
    const segs = path.split("/").filter(Boolean);
    const nonRepos = new Set(["settings", "notifications", "explore", "marketplace", "pulls", "issues", "login", "sessions", "organizations", "new"]);
    if (segs.length >= 2 && !nonRepos.has(segs[0].toLowerCase())) {
      const repoPath = `/${segs[0]}/${segs[1]}`;
      return {
        key: `github.com${repoPath.toLowerCase()}`,
        url: `https://github.com${repoPath}`,
        domain,
        title: `${segs[0]}/${segs[1]} on GitHub`
      };
    }
    return {
      key: "github.com",
      url: "https://github.com",
      domain,
      title: "GitHub workspace"
    };
  }

  // 2. Lichess training/practice/study -> clean grouped activity
  if (domain === "lichess.org") {
    if (lowerPath.startsWith("/training")) {
      return { key: "lichess.org/training", url: "https://lichess.org/training", domain, title: "Lichess tactics puzzles" };
    }
    if (lowerPath.startsWith("/practice")) {
      return { key: "lichess.org/practice", url: "https://lichess.org/practice", domain, title: "Lichess endgame & pattern practice" };
    }
    if (lowerPath.startsWith("/study")) {
      return { key: "lichess.org/study", url: `https://lichess.org${path}`, domain, title: cleanTitle(rawTitle, "Lichess study") };
    }
    return { key: "lichess.org", url: "https://lichess.org", domain, title: "Play a focused game on Lichess" };
  }

  // 3. Chess.com puzzles/lessons
  if (domain === "chess.com") {
    if (lowerPath.startsWith("/puzzles")) {
      return { key: "chess.com/puzzles", url: "https://www.chess.com/puzzles", domain, title: "Chess.com puzzles" };
    }
    if (lowerPath.startsWith("/lessons")) {
      return { key: "chess.com/lessons", url: "https://www.chess.com/lessons", domain, title: "Chess.com lessons" };
    }
    return { key: "chess.com/play", url: "https://www.chess.com/play", domain, title: "Play a focused game on Chess.com" };
  }

  // 4. AI workspaces -> group to app root so we don't store ephemeral chat UUIDs unless titled
  if (domain === "aistudio.google.com") {
    return { key: "aistudio.google.com", url: "https://aistudio.google.com", domain, title: "Google AI Studio" };
  }
  if (domain === "claude.ai") {
    return { key: "claude.ai", url: "https://claude.ai", domain, title: "Build & think in Claude" };
  }
  if (domain === "chatgpt.com") {
    return { key: "chatgpt.com", url: "https://chatgpt.com", domain, title: "Build & explore in ChatGPT" };
  }

  // 5. YouTube watch page (only called when already verified as aligned/deep!)
  if (domain === "youtube.com" && lowerPath.startsWith("/watch")) {
    const vid = parsed.searchParams.get("v");
    if (!vid) return null;
    return {
      key: `youtube.com/watch?v=${vid}`,
      url: `https://www.youtube.com/watch?v=${vid}`,
      domain,
      title: cleanTitle(rawTitle, "YouTube lesson")
    };
  }

  // 6. General articles / docs / courses / books
  const qs = cleanSearch.toString();
  const normalizedPath = path.length > 1 ? path.replace(/\/+$/, "") : "";
  const fullUrl = `${parsed.protocol}//${parsed.host}${normalizedPath}${qs ? `?${qs}` : ""}`;
  const key = `${domain}${normalizedPath.toLowerCase()}`;
  const title = cleanTitle(rawTitle, domain);

  return { key, url: fullUrl, domain, title };
}

/**
 * Infer topic/pillar automatically from domain, title, and user's existing pillars.
 */
export function inferTopic({ domain, title = "", channel = "", pillars = [] }) {
  const hay = `${domain} ${title} ${channel}`.toLowerCase();

  // 1. Exact domain match against user's configured pillars first
  for (const p of pillars || []) {
    if (!p.enabled) continue;
    for (const pd of p.productiveDomains || []) {
      if (domainMatches(domain, pd)) {
        return { id: p.id, name: p.name, icon: p.icon || "✨" };
      }
    }
  }

  // 2. Exact domain match against built-in organic topics (e.g. wanikani.com -> Languages, figma.com -> Design)
  for (const t of ORGANIC_TOPICS) {
    if (t.domains.some((d) => domainMatches(domain, d))) {
      return { id: t.id, name: t.name, icon: t.icon };
    }
  }

  // 3. Keyword match against user's configured pillars
  for (const p of pillars || []) {
    if (!p.enabled) continue;
    for (const kw of p.keywords || []) {
      const k = kw.trim().toLowerCase();
      if (!k) continue;
      if (k.length <= 3) {
        const re = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
        if (re.test(hay)) return { id: p.id, name: p.name, icon: p.icon || "✨" };
      } else if (hay.includes(k)) {
        return { id: p.id, name: p.name, icon: p.icon || "✨" };
      }
    }
  }

  // 4. Term match against built-in organic topics
  for (const t of ORGANIC_TOPICS) {
    if (t.terms.some((term) => hay.includes(term))) {
      return { id: t.id, name: t.name, icon: t.icon };
    }
  }

  // 5. Fallback: genuine general deep-focus destination
  return { id: "exploration", name: "Deep Focus", icon: "🧭" };
}

/**
 * Extract high-signal terms from a focused title/channel to organically expand aligned YouTube keywords.
 */
export function extractKeywords(title = "", channel = "") {
  const found = new Set();
  const cleanChannel = (channel || "").trim().toLowerCase();
  if (cleanChannel.length >= 4 && cleanChannel.length <= 32 && !STOPWORDS.has(cleanChannel)) {
    found.add(cleanChannel);
  }

  const words = (title || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && w.length <= 24 && !STOPWORDS.has(w) && !/^\d+$/.test(w));

  for (const w of words.slice(0, 8)) {
    found.add(w);
  }
  return [...found];
}

function isMonitoredDistractingSite(domain, url, sites = []) {
  const lowerUrl = (url || "").toLowerCase();
  if (
    (domainMatches(domain, "youtube.com") && lowerUrl.includes("/shorts")) ||
    (domainMatches(domain, "instagram.com") && lowerUrl.includes("/reel"))
  ) {
    return true;
  }
  for (const s of sites || []) {
    if (!s.enabled) continue;
    if (domainMatches(domain, s.domain)) {
      // Allow YouTube watch pages if explicitly passed as aligned/deep; block feeds
      if (domainMatches(domain, "youtube.com") && lowerUrl.includes("/watch")) {
        return false;
      }
      return true;
    }
  }
  return false;
}

/**
 * Record a passively observed focused activity (from live browsing OR history scan).
 */
export function recordObservedActivity(
  memory,
  { url, title = "", channel = "", durationSec = 45, visitWeight = 1, timestamp = Date.now(), isAlignedYouTube = false },
  pillars = [],
  sites = []
) {
  const learned = ensureLearnedState(memory);
  const canon = canonicalizeDestination(url, title);
  if (!canon) return false;

  // Never learn muted domains/keys or monitored distracting feeds
  if (learned.mutedDomains.some((d) => domainMatches(canon.domain, d))) return false;
  if (learned.mutedKeys.includes(canon.key)) return false;

  if (isMonitoredDistractingSite(canon.domain, canon.url, sites)) return false;
  // For YouTube watch pages, only learn them if they were aligned or watched deeply (>= 120s)
  if (domainMatches(canon.domain, "youtube.com") && !isAlignedYouTube && durationSec < 120) {
    return false;
  }

  const topic = inferTopic({ domain: canon.domain, title: canon.title, channel, pillars });
  const dateObj = new Date(timestamp);
  const dayStr = todayKey(dateObj);
  const hourStr = String(dateObj.getHours());

  const existing = learned.destinations[canon.key] || {
    key: canon.key,
    url: canon.url,
    domain: canon.domain,
    title: canon.title,
    topicId: topic.id,
    topicName: topic.name,
    icon: topic.icon,
    totalSec: 0,
    visitCount: 0,
    days: [],
    hours: {},
    lastSeenAt: 0,
    pinned: false,
    dismissedCount: 0
  };

  existing.totalSec += Math.max(0, Math.round(durationSec));
  existing.visitCount += Math.max(0, visitWeight);
  existing.lastSeenAt = Math.max(existing.lastSeenAt || 0, timestamp);
  // Prefer richer title if we got a better one
  if (canon.title && canon.title.length > existing.title.length && existing.title === canon.domain) {
    existing.title = canon.title;
  }
  if (!existing.days.includes(dayStr)) {
    existing.days.push(dayStr);
    existing.days = existing.days.slice(-21);
  }
  existing.hours[hourStr] = (existing.hours[hourStr] || 0) + 1;

  // Update topic classification if a more specific one was discovered
  if (existing.topicId === "exploration" && topic.id !== "exploration") {
    existing.topicId = topic.id;
    existing.topicName = topic.name;
    existing.icon = topic.icon;
  }

  learned.destinations[canon.key] = existing;

  // Update topic aggregate
  const tAgg = learned.topics[existing.topicId] || {
    id: existing.topicId,
    name: existing.topicName,
    icon: existing.icon,
    totalSec: 0,
    visits: 0,
    lastSeenAt: 0
  };
  tAgg.totalSec += Math.max(0, Math.round(durationSec));
  tAgg.visits += Math.max(0, visitWeight);
  tAgg.lastSeenAt = Math.max(tAgg.lastSeenAt || 0, timestamp);
  learned.topics[existing.topicId] = tAgg;

  // Organically learn productive keywords from focused sessions (>= 90s or recurring visits)
  if (existing.totalSec >= 90 || existing.visitCount >= 3) {
    for (const kw of extractKeywords(canon.title, channel)) {
      const kRec = learned.autoKeywords[kw] || { keyword: kw, topicId: existing.topicId, score: 0, lastSeenAt: 0 };
      kRec.score += durationSec >= 90 ? 2 : 1;
      kRec.lastSeenAt = Math.max(kRec.lastSeenAt, timestamp);
      learned.autoKeywords[kw] = kRec;
    }
  }

  pruneLearned(learned);
  return true;
}

function pruneLearned(learned) {
  // Keep top 90 learned destinations by relevance so storage stays snappy
  const entries = Object.values(learned.destinations);
  if (entries.length > 90) {
    entries.sort((a, b) => {
      const scoreA = (a.pinned ? 1e9 : 0) + a.totalSec + a.visitCount * 45 + (a.lastSeenAt / 1e8);
      const scoreB = (b.pinned ? 1e9 : 0) + b.totalSec + b.visitCount * 45 + (b.lastSeenAt / 1e8);
      return scoreB - scoreA;
    });
    const next = {};
    for (const item of entries.slice(0, 90)) {
      next[item.key] = item;
    }
    learned.destinations = next;
  }

  // Keep top 80 auto-learned keywords
  const kws = Object.values(learned.autoKeywords);
  if (kws.length > 80) {
    kws.sort((a, b) => b.score - a.score);
    const nextKw = {};
    for (const k of kws.slice(0, 80)) {
      nextKw[k.keyword] = k;
    }
    learned.autoKeywords = nextKw;
  }
}

/**
 * Cold-start bootstrap from the user's recent 14-day local browser history.
 * Immediately teaches Anchor what the user genuinely spends time on with zero manual setup!
 */
export function bootstrapFromHistory(memory, historyItems = [], pillars = [], sites = [], now = Date.now()) {
  const learned = ensureLearnedState(memory);
  let learnedCount = 0;

  for (const item of historyItems || []) {
    if (!item?.url) continue;
    const visits = Math.max(1, Number(item.visitCount) || 1);
    const ts = item.lastVisitTime || now;

    // Require either multiple visits OR a recognized productive/topic domain so random 1-off clicks aren't treated as goals
    const canon = canonicalizeDestination(item.url, item.title || "");
    if (!canon) continue;
    const topic = inferTopic({ domain: canon.domain, title: canon.title, pillars });
    const isRecognizedTopic = topic.id !== "exploration";

    if (!isRecognizedTopic && visits < 3) continue;

    // Conservative estimated focus weight from history (capped so live dwell time always outweighs cold-start estimates)
    const estSec = Math.min(900, visits * (isRecognizedTopic ? 90 : 45));
    const added = recordObservedActivity(
      memory,
      {
        url: item.url,
        title: item.title || "",
        durationSec: estSec,
        visitWeight: Math.min(8, visits),
        timestamp: ts,
        isAlignedYouTube: isRecognizedTopic && domainMatches(canon.domain, "youtube.com")
      },
      pillars,
      sites
    );
    if (added) learnedCount += 1;
  }

  learned.lastHistoryScanAt = now;
  return { learnedCount, destinationsCount: Object.keys(learned.destinations).length };
}

/**
 * Get high-confidence auto-learned keywords (score >= 4) for smart YouTube alignment.
 */
export function getAutoAlignedKeywords(memory) {
  const learned = ensureLearnedState(memory);
  return Object.values(learned.autoKeywords)
    .filter((k) => k.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 35);
}

/**
 * Synthesize real, concrete 1-click productive swaps directly from what Anchor has learned you do!
 */
export function buildLearnedSwaps(memory, pillars = [], context = {}, now = new Date()) {
  const learned = ensureLearnedState(memory);
  const nowMs = now.getTime();
  const hourStr = String(now.getHours());
  const actionStats = memory.actionStats || {};
  const swaps = [];

  for (const dest of Object.values(learned.destinations)) {
    if (!dest || dest.dismissedCount >= 2) continue;
    if (learned.mutedKeys.includes(dest.key)) continue;
    if (learned.mutedDomains.some((d) => domainMatches(dest.domain, d))) continue;

    // Must have real signal (pinned, OR >= 90s spent, OR 3+ visits, OR seen on 2+ days)
    const hasSignal = dest.pinned || dest.totalSec >= 90 || dest.visitCount >= 3 || (dest.days?.length || 0) >= 2;
    if (!hasSignal) continue;

    const daysAgo = Math.max(0, (nowMs - (dest.lastSeenAt || nowMs)) / (1000 * 60 * 60 * 24));
    if (!dest.pinned && daysAgo > 21) continue;

    const recencyScore = Math.max(0, 26 - daysAgo * 1.4);
    const depthScore = Math.min(28, (dest.totalSec / 60) * 1.4 + (dest.days?.length || 1) * 5);
    const hourFitScore = (dest.hours?.[hourStr] || 0) > 0 ? 14 : 0;
    const pinnedBonus = dest.pinned ? 28 : 0;
    const topicBonus = dest.topicId !== "exploration" ? 10 : 0;

    const actionId = `learned:${dest.key}`;
    const stat = actionStats[actionId] || { shown: 0, accepted: 0, lastAcceptedAt: 0 };
    const affinityBonus = stat.shown > 1 ? (stat.accepted / stat.shown) * 20 : 8;
    const recentClickPenalty = stat.lastAcceptedAt && (nowMs - stat.lastAcceptedAt) < 35 * 60 * 1000 ? -15 : 0;

    const score = recencyScore + depthScore + hourFitScore + pinnedBonus + topicBonus + affinityBonus + recentClickPenalty;

    const minsSpent = Math.max(1, Math.round(dest.totalSec / 60));
    let learnedReason = `Learned from your browsing`;
    if (dest.pinned) learnedReason = `Pinned · ${dest.topicName}`;
    else if (hourFitScore > 0) learnedReason = `You often do this around this hour`;
    else if (minsSpent >= 5) learnedReason = `You spent ~${minsSpent}m here recently`;
    else if ((dest.days?.length || 0) >= 2) learnedReason = `You've returned here ${dest.days.length} days`;

    const label = formatSwapLabel(dest);
    const matchedPillar = (pillars || []).find((p) => p.id === dest.topicId);

    swaps.push({
      id: actionId,
      learned: true,
      learnedKey: dest.key,
      learnedReason,
      score,
      pillarId: dest.topicId,
      pillarName: matchedPillar?.name || dest.topicName || "Learned Focus",
      pillarIcon: matchedPillar?.icon || dest.icon || "🧭",
      label,
      shortLabel: label.length > 28 ? `${label.slice(0, 25)}…` : label,
      durationMin: 10,
      energy: dest.topicId === "reading" || dest.topicId === "chess" ? "low" : "medium",
      type: "url",
      url: dest.url,
      domain: dest.domain
    });
  }

  swaps.sort((a, b) => b.score - a.score);
  return swaps;
}

function formatSwapLabel(dest) {
  const t = dest.title || dest.domain;
  if (/^(play|solve|build|read|continue|jump|open|lichess|chess\.com)/i.test(t)) {
    return t;
  }
  if (dest.topicId === "reading") return `Continue reading: ${t}`;
  if (dest.topicId === "ai-building" && dest.domain === "github.com") return `Back to ${t}`;
  if (dest.topicId === "studying") return `Back to studying: ${t}`;
  return `Jump back into ${t}`;
}

/**
 * Compact summary of what Anchor passively learned — powers Local Coach, Live AI prompts, and Dashboard UI.
 */
export function summarizeLearnedContext(memory) {
  const learned = ensureLearnedState(memory);
  const topTopics = Object.values(learned.topics)
    .filter((t) => t.id !== "exploration" && (t.totalSec >= 60 || t.visits >= 2))
    .sort((a, b) => b.totalSec - a.totalSec)
    .slice(0, 5);

  const topDestinations = Object.values(learned.destinations)
    .filter((d) => !learned.mutedKeys.includes(d.key) && !learned.mutedDomains.some((md) => domainMatches(d.domain, md)))
    .filter((d) => d.pinned || d.totalSec >= 60 || d.visitCount >= 2)
    .sort((a, b) => (b.pinned ? 1e9 : 0) + b.totalSec - ((a.pinned ? 1e9 : 0) + a.totalSec))
    .slice(0, 12);

  return {
    topTopics,
    topDestinations,
    autoKeywordsCount: getAutoAlignedKeywords(memory).length,
    lastHistoryScanAt: learned.lastHistoryScanAt || 0
  };
}

export function muteLearnedDestination(memory, { key, domain, muteEntireDomain = false }) {
  const learned = ensureLearnedState(memory);
  if (muteEntireDomain && domain) {
    const clean = normalizeDomain(domain);
    if (!learned.mutedDomains.includes(clean)) learned.mutedDomains.push(clean);
    for (const [k, d] of Object.entries(learned.destinations)) {
      if (domainMatches(d.domain, clean)) delete learned.destinations[k];
    }
  } else if (key) {
    if (!learned.mutedKeys.includes(key)) learned.mutedKeys.push(key);
    delete learned.destinations[key];
  }
}

export function togglePinLearnedDestination(memory, key) {
  const learned = ensureLearnedState(memory);
  if (learned.destinations[key]) {
    learned.destinations[key].pinned = !learned.destinations[key].pinned;
    return learned.destinations[key].pinned;
  }
  return false;
}
