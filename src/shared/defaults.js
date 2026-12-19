/**
 * Default profile, growth pillars, monitored sites, and timing presets for Anchor.
 * Designed around chess, building with AI, studying, and reading — fully customizable.
 */

export const STORAGE_KEYS = {
  PROFILE: "anchor_profile",
  PILLARS: "anchor_pillars",
  SITES: "anchor_sites",
  SETTINGS: "anchor_settings",
  AI: "anchor_ai",
  MEMORY: "anchor_memory"
};

export const DEFAULT_PROFILE = {
  name: "",
  northStar: "Spend my mind on things that make me sharper and genuinely proud at the end of the day — not algorithmic noise.",
  dailyIntention: "",
  dailyIntentionDate: "",
  voice: "honest_friend", // honest_friend | supportive_coach | calm_reflective | custom
  customVoicePrompt: "",
  onboarded: false
};

export const DEFAULT_PILLARS = [
  {
    id: "chess",
    name: "Chess",
    icon: "♟️",
    accent: "#d99b52",
    enabled: true,
    focusNote: "Sharpen tactics, calculation, and endgame intuition",
    currentTarget: "Daily tactics & focused rapid games",
    preferredHours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
    keywords: [
      "chess", "lichess", "chess.com", "opening", "endgame", "gambit", "tactics",
      "grandmaster", "gothamchess", "naroditsky", "eric rosen", "agadmator",
      "hikaru", "magnus", "carlsen", "checkmate", "sicilian", "caro-kann", "puzzle rush"
    ],
    productiveDomains: ["lichess.org", "chess.com", "chesstempo.com", "chessable.com"],
    actions: [
      {
        id: "chess_puzzles",
        label: "Solve 5 Lichess tactics puzzles",
        shortLabel: "5 Lichess puzzles",
        durationMin: 5,
        energy: "low",
        type: "url",
        url: "https://lichess.org/training"
      },
      {
        id: "chess_rapid",
        label: "Play one focused 10+0 rapid game",
        shortLabel: "10+0 rapid game",
        durationMin: 15,
        energy: "medium",
        type: "url",
        url: "https://lichess.org"
      },
      {
        id: "chess_practice",
        label: "Drill one endgame or pattern",
        shortLabel: "Endgame drill",
        durationMin: 8,
        energy: "low",
        type: "url",
        url: "https://lichess.org/practice"
      }
    ]
  },
  {
    id: "ai-building",
    name: "Building with AI",
    icon: "⚡",
    accent: "#6fb3b8",
    enabled: true,
    focusNote: "Build real tools, experiment with agents, and ship small ideas",
    currentTarget: "Ship one small AI experiment or improvement",
    preferredHours: [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    keywords: [
      "ai", "llm", "agent", "coding", "programming", "python", "typescript",
      "javascript", "github", "machine learning", "neural", "transformer",
      "prompt", "mcp", "claude", "gemini", "openai", "ollama", "api", "build",
      "developer", "software engineering", "deep learning", "karpathy"
    ],
    productiveDomains: [
      "github.com", "aistudio.google.com", "huggingface.co",
      "platform.openai.com", "console.anthropic.com", "docs.python.org", "developer.mozilla.org"
    ],
    actions: [
      {
        id: "ai_sprint",
        label: "15-min AI build sprint (pick one tiny feature)",
        shortLabel: "15m AI build sprint",
        durationMin: 15,
        energy: "high",
        type: "focus",
        prompt: "Open your editor or scratchpad. Pick one tiny thing you can test, prompt, or ship in 15 minutes."
      },
      {
        id: "ai_prototype",
        label: "Prototype an idea in AI Studio",
        shortLabel: "Prototype in AI Studio",
        durationMin: 10,
        energy: "medium",
        type: "url",
        url: "https://aistudio.google.com"
      },
      {
        id: "ai_github",
        label: "Review or build on GitHub",
        shortLabel: "Open GitHub",
        durationMin: 10,
        energy: "medium",
        type: "url",
        url: "https://github.com"
      }
    ]
  },
  {
    id: "studying",
    name: "Studying",
    icon: "🎯",
    accent: "#9b8ce8",
    enabled: true,
    focusNote: "Active recall, deep comprehension, and focused blocks",
    currentTarget: "One distraction-free study block",
    preferredHours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    keywords: [
      "lecture", "course", "study", "textbook", "math", "calculus", "linear algebra",
      "physics", "science", "history", "economics", "mit", "stanford", "3blue1brown",
      "khan academy", "anki", "flashcards", "computer science", "algorithm", "proof"
    ],
    productiveDomains: ["ankiweb.net", "khanacademy.org", "coursera.org", "edx.org", "brilliant.org", "ocw.mit.edu"],
    actions: [
      {
        id: "study_sprint",
        label: "Start a 20-min focused study block",
        shortLabel: "20m study sprint",
        durationMin: 20,
        energy: "high",
        type: "focus",
        prompt: "Close the feed. Pick one concept, problem set, or chapter and work it actively for 20 minutes."
      },
      {
        id: "study_recall",
        label: "Quick 5-min active recall / notes review",
        shortLabel: "5m recall review",
        durationMin: 5,
        energy: "low",
        type: "focus",
        prompt: "Write down 3 key ideas from what you're currently studying without looking at your notes first."
      }
    ]
  },
  {
    id: "reading",
    name: "Reading",
    icon: "📖",
    accent: "#7ebc89",
    enabled: true,
    focusNote: "Trade fast feeds for deep books and thoughtful writing",
    currentTarget: "Read 10 pages of my current book",
    preferredHours: [7, 8, 9, 12, 13, 17, 18, 19, 20, 21, 22, 23, 0],
    keywords: [
      "book", "essay", "literature", "kindle", "readwise", "audiobook",
      "philosophy", "biography", "nonfiction", "history", "book review"
    ],
    productiveDomains: ["read.amazon.com", "readwise.io", "gutenberg.org", "paulgraham.com"],
    actions: [
      {
        id: "read_pages",
        label: "Step away & read 10 pages of your book",
        shortLabel: "Read 10 pages",
        durationMin: 12,
        energy: "low",
        type: "focus",
        prompt: "Step back from the feed, pick up your book, and read 10 unhurried pages. Jot one thought down after."
      },
      {
        id: "read_essay",
        label: "Read one thoughtful long-form essay",
        shortLabel: "Read an essay",
        durationMin: 10,
        energy: "low",
        type: "url",
        url: "https://paulgraham.com/articles.html"
      }
    ]
  }
];

export const DEFAULT_SITES = [
  {
    domain: "x.com",
    label: "X (Twitter)",
    category: "feed",
    enabled: true,
    graceSec: 120,
    nudgeSec: 240,
    pauseSec: 420
  },
  {
    domain: "twitter.com",
    label: "Twitter",
    category: "feed",
    enabled: true,
    graceSec: 120,
    nudgeSec: 240,
    pauseSec: 420
  },
  {
    domain: "youtube.com",
    label: "YouTube",
    category: "mixed",
    enabled: true,
    graceSec: 150,
    nudgeSec: 300,
    pauseSec: 540,
    smartAllowAligned: true
  },
  {
    domain: "instagram.com",
    label: "Instagram",
    category: "feed",
    enabled: true,
    graceSec: 90,
    nudgeSec: 180,
    pauseSec: 330
  },
  {
    domain: "tiktok.com",
    label: "TikTok",
    category: "short_form",
    enabled: true,
    graceSec: 45,
    nudgeSec: 95,
    pauseSec: 180
  },
  {
    domain: "reddit.com",
    label: "Reddit",
    category: "feed",
    enabled: true,
    graceSec: 150,
    nudgeSec: 300,
    pauseSec: 540
  },
  {
    domain: "threads.net",
    label: "Threads",
    category: "feed",
    enabled: true,
    graceSec: 90,
    nudgeSec: 180,
    pauseSec: 330
  },
  {
    domain: "bsky.app",
    label: "Bluesky",
    category: "feed",
    enabled: true,
    graceSec: 120,
    nudgeSec: 240,
    pauseSec: 420
  },
  {
    domain: "twitch.tv",
    label: "Twitch",
    category: "feed",
    enabled: true,
    graceSec: 180,
    nudgeSec: 360,
    pauseSec: 600
  },
  {
    domain: "facebook.com",
    label: "Facebook",
    category: "feed",
    enabled: true,
    graceSec: 120,
    nudgeSec: 240,
    pauseSec: 420
  }
];

export const DEFAULT_SETTINGS = {
  enabled: true,
  passiveLearningEnabled: true,
  sensitivity: "balanced", // gentle | balanced | firm
  shortFormGraceSec: 45,
  shortFormNudgeSec: 95,
  shortFormPauseSec: 180,
  shortsSwipeThreshold: 4, // Trigger faster if user swipes 4+ Shorts in one session
  scrollBurstThreshold: 14, // Trigger faster on rapid doomscrolling bursts
  impulseLoopWindowMin: 60,
  impulseLoopCount: 3, // 3+ opens of distracting sites within 60 mins = impulse loop
  lateNightHour: 22,
  pauseUntil: 0,
  showBadge: true
};

export const DEFAULT_AI = {
  enabled: false,
  provider: "gemini", // gemini | openai | anthropic | ollama
  apiKey: "",
  model: "gemini-2.5-flash",
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2"
};

export const AI_PROVIDER_DEFAULTS = {
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-2.5-flash",
    origin: "https://generativelanguage.googleapis.com/*",
    keyPlaceholder: "AIza..."
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-4o-mini",
    origin: "https://api.openai.com/*",
    keyPlaceholder: "sk-..."
  },
  anthropic: {
    label: "Anthropic Claude",
    defaultModel: "claude-3-5-haiku-latest",
    origin: "https://api.anthropic.com/*",
    keyPlaceholder: "sk-ant-..."
  },
  ollama: {
    label: "Local Ollama (Free & Private)",
    defaultModel: "llama3.2",
    origin: "http://localhost/*",
    keyPlaceholder: "No API key needed"
  }
};

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createEmptyDayStats(dateKey = todayKey()) {
  return {
    date: dateKey,
    redirects: 0,
    reclaimedMin: 0,
    brainrotSec: 0,
    alignedSec: 0,
    focusMin: 0,
    domainSec: {},
    hourTriggers: {},
    wins: [] // { at, pillarId, actionLabel, fromSite, note }
  };
}

export const DEFAULT_MEMORY = {
  days: {},
  actionStats: {}, // { [actionId]: { shown, accepted, lastAcceptedAt } }
  pillarLastTouched: {}, // { [pillarId]: timestamp }
  recentVisits: [], // rolling 2h window: { domain, siteLabel, category, at, durationSec, shortsCount, outcome }
  recentMessageIds: [],
  personalNotes: [], // { at, text, site } — things user told Anchor during check-ins
  streakDays: 0,
  lastRedirectDay: "",
  learned: {
    destinations: {}, // { [key]: { key, url, domain, title, topicId, topicName, icon, totalSec, visitCount, days: [], hours: {}, lastSeenAt, pinned, dismissedCount } }
    topics: {}, // { [topicId]: { id, name, icon, totalSec, visits, lastSeenAt } }
    autoKeywords: {}, // { [keyword]: { keyword, topicId, score, lastSeenAt } }
    mutedDomains: [],
    mutedKeys: [],
    lastHistoryScanAt: 0
  }
};
