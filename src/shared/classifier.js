/**
 * Context-aware URL + page title/channel classifier.
 * Distinguishes short-form traps (Shorts/Reels/TikTok), infinite feeds (X, IG, Reddit),
 * and productive/aligned content (e.g., chess lectures or AI tutorials on YouTube).
 */

const GENERAL_LEARNING_KEYWORDS = [
  "lecture", "documentary", "tutorial", "course", "explained",
  "how to build", "deep dive", "masterclass", "seminar", "workshop",
  "textbook", "walkthrough", "study with me", "audiobook"
];

const SENSITIVITY_MULTIPLIER = {
  gentle: 1.35,
  balanced: 1.0,
  firm: 0.68
};

export function normalizeDomain(hostname) {
  return (hostname || "")
    .toLowerCase()
    .replace(/^(www|m|mobile|old|new)\./, "");
}

export function domainMatches(host, ruleDomain) {
  const h = normalizeDomain(host);
  const r = normalizeDomain(ruleDomain);
  return h === r || h.endsWith(`.${r}`);
}

export function matchAlignedKeywords(text, pillars, autoKeywords = []) {
  const hay = (text || "").toLowerCase();
  if (!hay.trim()) return null;

  for (const pillar of pillars || []) {
    if (!pillar.enabled) continue;
    for (const kw of pillar.keywords || []) {
      const k = kw.trim().toLowerCase();
      if (!k) continue;
      // Short keywords (<= 3 chars like "ai") use word-boundary matching so "wait" doesn't match "ai"
      if (k.length <= 3) {
        const regex = new RegExp(`(^|[^a-z0-9])${escapeRegex(k)}([^a-z0-9]|$)`, "i");
        if (regex.test(hay)) {
          return { pillar, keyword: kw };
        }
      } else if (hay.includes(k)) {
        return { pillar, keyword: kw };
      }
    }
  }

  for (const item of autoKeywords || []) {
    const k = (item?.keyword || item || "").toString().trim().toLowerCase();
    if (k.length < 4) continue;
    const regex = new RegExp(`(^|[^a-z0-9])${escapeRegex(k)}([^a-z0-9]|$)`, "i");
    if (regex.test(hay)) {
      const matchedPillar = (pillars || []).find((p) => p.id === item.topicId) || null;
      return { pillar: matchedPillar, keyword: k, learned: true };
    }
  }

  for (const kw of GENERAL_LEARNING_KEYWORDS) {
    if (hay.includes(kw)) {
      return { pillar: null, keyword: kw };
    }
  }

  return null;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scaleTimings({ graceSec, nudgeSec, pauseSec }, sensitivity, impulseFactor = 1) {
  const mult = (SENSITIVITY_MULTIPLIER[sensitivity] || 1.0) * impulseFactor;
  const g = Math.max(15, Math.round(graceSec * mult));
  const n = Math.max(g + 25, Math.round(nudgeSec * mult));
  const p = Math.max(n + 45, Math.round(pauseSec * mult));
  return { graceSec: g, nudgeSec: n, pauseSec: p };
}

/**
 * Compute how many recent distracting visits happened in the impulse loop window.
 */
export function getRecentImpulseStats(memory, settings, now = Date.now()) {
  const windowMs = (settings.impulseLoopWindowMin || 60) * 60 * 1000;
  const recent = (memory.recentVisits || []).filter((v) => v && (now - v.at) <= windowMs);
  const byDomain = {};
  for (const v of recent) {
    byDomain[v.domain] = (byDomain[v.domain] || 0) + 1;
  }
  return {
    totalRecentVisits: recent.length,
    byDomain,
    isImpulseLoop: recent.length >= (settings.impulseLoopCount || 3)
  };
}

/**
 * Main page classifier.
 */
export function classifyPage({ url, title = "", channel = "", sites = [], pillars = [], settings = {}, memory = {} }) {
  if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
    return { status: "neutral", domain: "", siteLabel: "" };
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { status: "neutral", domain: "", siteLabel: "" };
  }

  const host = normalizeDomain(parsed.hostname);
  const path = parsed.pathname.toLowerCase();

  // 1. Check if this is an explicitly productive pillar domain (e.g., lichess.org, github.com)
  for (const pillar of pillars) {
    if (!pillar.enabled) continue;
    for (const pDomain of pillar.productiveDomains || []) {
      if (domainMatches(host, pDomain)) {
        return {
          status: "aligned",
          domain: host,
          siteLabel: pillar.name,
          pillarId: pillar.id,
          pillarName: pillar.name,
          reason: `Working on ${pillar.name}`
        };
      }
    }
  }

  // 2. Check pause / global enabled state
  if (settings.enabled === false) {
    return { status: "paused", domain: host, siteLabel: host };
  }
  if (settings.pauseUntil && Date.now() < settings.pauseUntil) {
    return { status: "paused", domain: host, siteLabel: host, pauseUntil: settings.pauseUntil };
  }

  const impulse = getRecentImpulseStats(memory, settings);
  const impulseFactor = impulse.isImpulseLoop ? 0.72 : 1.0;

  // 3. Explicit short-form traps (always caught fast, even inside YouTube/Instagram/Facebook)
  const isYtShorts = domainMatches(host, "youtube.com") && path.startsWith("/shorts");
  const isIgReels = domainMatches(host, "instagram.com") && (path.startsWith("/reels") || path.startsWith("/reel"));
  const isFbReel = domainMatches(host, "facebook.com") && path.startsWith("/reel");

  if (isYtShorts || isIgReels || isFbReel) {
    const label = isYtShorts ? "YouTube Shorts" : isIgReels ? "Instagram Reels" : "Facebook Reels";
    return {
      status: "monitored",
      domain: host,
      siteLabel: label,
      category: "short_form",
      impulseCount: impulse.totalRecentVisits,
      domainImpulseCount: impulse.byDomain[host] || 0,
      isImpulseLoop: impulse.isImpulseLoop,
      timings: scaleTimings(
        {
          graceSec: settings.shortFormGraceSec ?? 45,
          nudgeSec: settings.shortFormNudgeSec ?? 95,
          pauseSec: settings.shortFormPauseSec ?? 180
        },
        settings.sensitivity,
        impulseFactor
      )
    };
  }

  // 4. Match against user's configured monitored sites
  const matchedSite = sites.find((s) => s.enabled && domainMatches(host, s.domain));
  if (!matchedSite) {
    return { status: "neutral", domain: host, siteLabel: host };
  }

  // 5. Smart alignment check for YouTube / mixed sites when watching a specific video
  if (matchedSite.category === "mixed" && matchedSite.smartAllowAligned !== false) {
    const isWatchPage = domainMatches(host, "youtube.com") && path.startsWith("/watch");
    if (isWatchPage) {
      const cleanTitle = (title || "").replace(/\s*-\s*YouTube\s*$/i, "").trim();
      const autoKeywords = Object.values(memory?.learned?.autoKeywords || {}).filter((k) => k && k.score >= 4);
      const aligned = matchAlignedKeywords(`${cleanTitle} ${channel}`, pillars, autoKeywords);
      if (aligned) {
        return {
          status: "aligned",
          domain: host,
          siteLabel: matchedSite.label || host,
          pillarId: aligned.pillar?.id || "studying",
          pillarName: aligned.pillar?.name || (aligned.learned ? "Learned Interest" : "Learning"),
          matchedKeyword: aligned.keyword,
          reason: aligned.pillar
            ? `Aligned with ${aligned.pillar.name} ("${aligned.keyword}")`
            : aligned.learned
            ? `Matches your learned interest ("${aligned.keyword}")`
            : `Looks like intentional learning ("${aligned.keyword}")`
        };
      }
    }
  }

  // 6. Monitored distracting site
  const isYtHome = domainMatches(host, "youtube.com") && (path === "/" || path.startsWith("/feed"));
  const siteLabel = isYtHome ? "YouTube Feed" : (matchedSite.label || host);
  const category = isYtHome ? "feed" : (matchedSite.category || "feed");

  return {
    status: "monitored",
    domain: normalizeDomain(matchedSite.domain),
    siteLabel,
    category,
    impulseCount: impulse.totalRecentVisits,
    domainImpulseCount: impulse.byDomain[normalizeDomain(matchedSite.domain)] || 0,
    isImpulseLoop: impulse.isImpulseLoop,
    timings: scaleTimings(
      {
        graceSec: matchedSite.graceSec ?? 120,
        nudgeSec: matchedSite.nudgeSec ?? 240,
        pauseSec: matchedSite.pauseSec ?? 420
      },
      settings.sensitivity,
      impulseFactor
    )
  };
}
