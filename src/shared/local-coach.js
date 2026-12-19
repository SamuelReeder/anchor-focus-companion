/**
 * Adaptive local coaching brain + smart swap ranker + reflection responder.
 * Works 100% offline out of the box and also powers the fallback when AI APIs aren't configured.
 */

import { getTodayStats } from "./storage.js";
import { buildLearnedSwaps, summarizeLearnedContext } from "./learner.js";

function formatMinutes(sec) {
  const mins = Math.max(1, Math.round(sec / 60));
  return mins === 1 ? "1 min" : `${mins} mins`;
}

function getTimeContext(now = new Date(), lateNightHour = 22) {
  const h = now.getHours();
  if (h >= lateNightHour || h < 5) return { period: "late_night", label: "late night", hour: h };
  if (h < 12) return { period: "morning", label: "this morning", hour: h };
  if (h < 17) return { period: "afternoon", label: "this afternoon", hour: h };
  return { period: "evening", label: "tonight", hour: h };
}

/**
 * Rank productive micro-actions based on:
 * - Pillar neglect (haven't touched Chess/Reading/AI/Study lately)
 * - User historical acceptance rate (learns what you actually click!)
 * - Time of day suitability
 * - Low activation energy bonus when pulling out of Shorts/late night
 */
export function rankSwaps(pillars, memory, context = {}, now = new Date()) {
  const hour = now.getHours();
  const lateNight = hour >= (context.lateNightHour ?? 22) || hour < 5;
  const fromShortForm = context.category === "short_form";
  const actionStats = memory.actionStats || {};
  const lastTouched = memory.pillarLastTouched || {};
  const nowMs = now.getTime();

  const candidates = [];

  for (const pillar of pillars || []) {
    if (!pillar.enabled) continue;
    const touchedAt = lastTouched[pillar.id] || 0;
    const hoursSinceTouched = touchedAt ? (nowMs - touchedAt) / (1000 * 60 * 60) : 72;
    const neglectBonus = Math.min(28, hoursSinceTouched * 0.6);
    const hourFitBonus = (pillar.preferredHours || []).includes(hour) ? 10 : 0;

    for (const action of pillar.actions || []) {
      const stat = actionStats[action.id] || { shown: 0, accepted: 0, lastAcceptedAt: 0 };
      const acceptanceRate = stat.shown > 2 ? stat.accepted / stat.shown : 0.45;
      const affinityBonus = acceptanceRate * 18;

      let energyFit = 0;
      if (lateNight) {
        energyFit = action.energy === "low" ? 16 : action.energy === "medium" ? 4 : -10;
      } else if (fromShortForm) {
        // Coming off Shorts: quick, low-friction wins beat a heavy 20m sprint
        energyFit = action.durationMin <= 8 ? 14 : action.energy === "low" ? 8 : 0;
      } else if (context.userEnergy === "low") {
        energyFit = action.energy === "low" ? 20 : -8;
      } else {
        energyFit = action.energy === "medium" ? 6 : 4;
      }

      // Slight novelty jitter so swaps feel fresh rather than frozen in identical order
      const recencyPenalty = stat.lastAcceptedAt && (nowMs - stat.lastAcceptedAt) < 45 * 60 * 1000 ? -12 : 0;
      const score = neglectBonus + hourFitBonus + affinityBonus + energyFit + recencyPenalty;

      candidates.push({
        score,
        pillarId: pillar.id,
        pillarName: pillar.name,
        pillarIcon: pillar.icon,
        pillarAccent: pillar.accent,
        pillarTarget: pillar.currentTarget || pillar.focusNote,
        hoursSinceTouched: Math.round(hoursSinceTouched),
        ...action
      });
    }
  }

  // Blend in organically learned real-world swaps from the user's actual browsing!
  const learnedSwaps = buildLearnedSwaps(memory, pillars, context, now);
  const allCandidates = [
    ...learnedSwaps.map((s) => ({ ...s, score: s.score + 12 })), // Prefer genuinely learned real activities!
    ...candidates
  ];

  allCandidates.sort((a, b) => b.score - a.score);

  // Pick up to 2 distinct learned swaps + 1 complementary pillar/offline swap (3 distinct topics when possible)
  const picked = [];
  const usedTopics = new Set();
  const usedUrls = new Set();
  let learnedCount = 0;

  for (const c of allCandidates) {
    if (c.learned && learnedCount >= 2) continue;
    if (c.url && usedUrls.has(c.url)) continue;
    if (!usedTopics.has(c.pillarId)) {
      picked.push(c);
      usedTopics.add(c.pillarId);
      if (c.url) usedUrls.add(c.url);
      if (c.learned) learnedCount += 1;
      if (picked.length === 3) break;
    }
  }
  if (picked.length < 3) {
    for (const c of allCandidates) {
      if (picked.some((p) => p.id === c.id)) continue;
      if (c.url && usedUrls.has(c.url)) continue;
      picked.push(c);
      if (c.url) usedUrls.add(c.url);
      if (picked.length === 3) break;
    }
  }
  return picked;
}

/**
 * Determine the primary behavioral trigger so the nudge explains WHY it's checking in.
 */
export function detectTrigger(context, settings = {}, now = new Date()) {
  const timeCtx = getTimeContext(now, settings.lateNightHour ?? 22);

  if (context.intentExpired && context.declaredIntent) {
    return {
      code: "intent_expired",
      chip: `Intent check: "${context.declaredIntent}"`,
      urgency: "medium"
    };
  }
  if (context.snoozeCount >= 1) {
    return {
      code: "snooze_loop",
      chip: `Still on ${context.siteLabel} after snooze`,
      urgency: "high"
    };
  }
  if (context.category === "short_form" && (context.shortsCount >= 3 || context.activeSec >= 55)) {
    const countPart = context.shortsCount >= 2 ? `${context.shortsCount} clips · ` : "";
    return {
      code: "shorts_binge",
      chip: `${countPart}${formatMinutes(context.activeSec)} on ${context.siteLabel}`,
      urgency: "high"
    };
  }
  if (context.isImpulseLoop && context.impulseCount >= (settings.impulseLoopCount || 3)) {
    const domainPart = context.domainImpulseCount >= 2
      ? `${ordinal(context.domainImpulseCount)} time opening ${context.siteLabel} this hour`
      : `${ordinal(context.impulseCount)} distracting tab this hour`;
    return {
      code: "impulse_loop",
      chip: domainPart,
      urgency: "high"
    };
  }
  if (timeCtx.period === "late_night") {
    return {
      code: "late_night",
      chip: `Late night · ${formatMinutes(context.activeSec)} on ${context.siteLabel}`,
      urgency: "medium"
    };
  }
  if (context.scrollBursts >= (settings.scrollBurstThreshold || 14)) {
    return {
      code: "deep_scroll",
      chip: `Heavy scrolling · ${formatMinutes(context.activeSec)} on ${context.siteLabel}`,
      urgency: "medium"
    };
  }
  return {
    code: "time_drift",
    chip: `${formatMinutes(context.activeSec)} on ${context.siteLabel}`,
    urgency: "low"
  };
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function pickFresh(options, recentIds = []) {
  const unseen = options.filter((o) => !recentIds.includes(o.id));
  const pool = unseen.length ? unseen : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

function getNeglectedPillar(pillars, memory) {
  const enabled = (pillars || []).filter((p) => p.enabled);
  if (!enabled.length) return null;
  const last = memory.pillarLastTouched || {};
  let oldest = enabled[0];
  let oldestTs = last[oldest.id] || 0;
  for (const p of enabled) {
    const ts = last[p.id] || 0;
    if (ts < oldestTs) {
      oldest = p;
      oldestTs = ts;
    }
  }
  return oldest;
}

/**
 * Build a personal, non-generic coaching nudge for Stage 1 (pill), Stage 2 (card), or Stage 3 (soft pause).
 */
export function buildLocalCoaching({ stage, context, profile, pillars, settings, memory, now = new Date() }) {
  const trigger = detectTrigger(context, settings, now);
  const swaps = rankSwaps(pillars, memory, { ...context, lateNightHour: settings.lateNightHour }, now);
  const topSwap = swaps[0];
  const neglected = getNeglectedPillar(pillars, memory);
  const today = getTodayStats(memory);
  const voice = profile.voice || "honest_friend";
  const namePrefix = profile.name ? `${profile.name}, ` : "";
  const intention = (profile.dailyIntention || "").trim();
  const recentIds = memory.recentMessageIds || [];

  // Stage 1: concise ambient pill check-in
  if (stage === 1) {
    const pillTemplates = buildStage1Options({ trigger, context, topSwap, intention, voice, namePrefix });
    const chosen = pickFresh(pillTemplates, recentIds);
    return {
      source: "local",
      messageId: chosen.id,
      trigger,
      headline: chosen.headline,
      message: chosen.body,
      swaps
    };
  }

  // Stage 3: calm, honest breathing reset
  if (stage === 3) {
    const pauseTemplates = buildStage3Options({ trigger, context, topSwap, intention, today, voice, namePrefix });
    const chosen = pickFresh(pauseTemplates, recentIds);
    return {
      source: "local",
      messageId: chosen.id,
      trigger,
      headline: chosen.headline,
      message: chosen.body,
      swaps
    };
  }

  // Stage 2: rich personalized companion card
  const learnedSummary = summarizeLearnedContext(memory);
  const cardTemplates = buildStage2Options({
    trigger,
    context,
    topSwap,
    neglected,
    intention,
    today,
    voice,
    namePrefix,
    learnedSummary
  });
  const chosen = pickFresh(cardTemplates, recentIds);
  return {
    source: "local",
    messageId: chosen.id,
    trigger,
    headline: chosen.headline,
    message: chosen.body,
    swaps
  };
}

function buildStage1Options({ trigger, context, topSwap, intention, voice, namePrefix }) {
  const site = context.siteLabel || "this feed";
  const swapHint = topSwap ? topSwap.shortLabel : "something sharper";

  if (trigger.code === "shorts_binge") {
    return [
      {
        id: "s1_shorts_1",
        headline: "Shorts loop check",
        body: `Caught the swipe rhythm on ${site}. Want to jump out into ${swapHint}?`
      },
      {
        id: "s1_shorts_2",
        headline: "Quick tap on the shoulder",
        body: `${site} is built to eat 20 minutes unnoticed. Grab ${swapHint} instead?`
      }
    ];
  }
  if (trigger.code === "impulse_loop") {
    return [
      {
        id: "s1_imp_1",
        headline: "Autopilot check",
        body: `You've drifted back to ${site} a few times this hour. Looking for something specific?`
      },
      {
        id: "s1_imp_2",
        headline: "Familiar reflex",
        body: `${namePrefix}another quick check on ${site}? Set a 2-min intent or swap to ${swapHint}.`
      }
    ];
  }
  if (intention) {
    return [
      {
        id: "s1_int_1",
        headline: "Gentle check-in",
        body: `Quick visit on ${site}, or drifting from "${intention}"?`
      },
      {
        id: "s1_int_2",
        headline: `${formatMinutes(context.activeSec)} on ${site}`,
        body: `Still aiming for "${intention}" today — ready to switch gears?`
      }
    ];
  }
  if (voice === "calm_reflective") {
    return [
      {
        id: "s1_calm_1",
        headline: "Pause & notice",
        body: `Are you getting what you came to ${site} for?`
      },
      {
        id: "s1_calm_2",
        headline: "Brief check",
        body: `A quick peek is fine — just don't let ${site} decide the next 20 minutes.`
      }
    ];
  }
  return [
    {
      id: "s1_gen_1",
      headline: "Quick check-in",
      body: `Here on ${site} for something specific, or just filling a gap?`
    },
    {
      id: "s1_gen_2",
      headline: "Friendly tap",
      body: `Brief visit on ${site} is totally fine — want to swap to ${swapHint} after this?`
    }
  ];
}

function buildStage2Options({ trigger, context, topSwap, neglected, intention, today, voice, namePrefix, learnedSummary }) {
  const site = context.siteLabel || "this feed";
  const mins = formatMinutes(context.activeSec);
  const swapLabel = topSwap ? topSwap.label.toLowerCase() : "something you'll actually feel good about";
  const topLearned = learnedSummary?.topDestinations?.[0];
  const learnedLine = topLearned
    ? `Lately you've been putting real focus into ${topLearned.title} — want to jump back into that?`
    : "";
  const neglectedLine = learnedLine || (neglected
    ? `You haven't spent time on ${neglected.name} lately (${neglected.currentTarget || neglected.focusNote}).`
    : "");
  const momentumLine = today.redirects > 0
    ? `You've already redirected ${today.redirects} ${today.redirects === 1 ? "time" : "times"} today — keep that streak alive.`
    : "";

  const list = [];

  if (trigger.code === "intent_expired") {
    list.push({
      id: "s2_intent_1",
      headline: "That quick check ran over",
      body: `${namePrefix}you came onto ${site} for "${context.declaredIntent}" — and now it's been ${mins}. Easy to slip into the feed once you're here. Want to wrap it up and ${swapLabel}?`
    });
  }

  if (trigger.code === "snooze_loop") {
    list.push({
      id: "s2_snooze_1",
      headline: "Alright, real talk",
      body: `${namePrefix}that extra few minutes on ${site} quietly stretched into another scroll. No guilt — just don't trade the rest of your energy to the algorithm. Pick a 5-minute win below and switch gears.`
    });
  }

  if (trigger.code === "shorts_binge") {
    list.push(
      {
        id: "s2_shorts_1",
        headline: "You won't remember any of these in an hour",
        body: `${namePrefix}${site} is pure fast-food dopamine — it feels effortless while draining the exact focus you want for ${topSwap ? topSwap.pillarName.toLowerCase() : "your goals"}. Trade the next 5 minutes for ${swapLabel}.`
      },
      {
        id: "s2_shorts_2",
        headline: "Break the swipe trance",
        body: `${namePrefix}notice how fast ${mins} vanished on ${site}? Your brain wants stimulation, not numbness. Give it something actually interesting — ${swapLabel}. ${momentumLine}`.trim()
      }
    );
  }

  if (trigger.code === "impulse_loop") {
    list.push(
      {
        id: "s2_imp_1",
        headline: "Your thumb is on autopilot",
        body: `${namePrefix}this is the ${ordinal(context.impulseCount)} distracting tab you've opened in the last hour. Usually that means you're either stuck, slightly bored, or between tasks — not that ${site} has anything new. ${intention ? `Remember your focus today: "${intention}".` : neglectedLine}`
      },
      {
        id: "s2_imp_2",
        headline: "Same feed, nothing new",
        body: `You've bounced back to ${site} multiple times this hour. Every loop chips away at deep focus. Close this tab and take one tiny real step: ${swapLabel}.`
      }
    );
  }

  if (trigger.code === "late_night") {
    list.push(
      {
        id: "s2_night_1",
        headline: "Don't let tonight's scroll tax tomorrow",
        body: `${namePrefix}late-night ${site} feels like relaxing, but it wires your brain up and leaves you groggy tomorrow. If you're winding down, swap to a few quiet pages of reading or a couple calm chess puzzles — or call it a night.`
      },
      {
        id: "s2_night_2",
        headline: "Better way to close out the day",
        body: `You've been on ${site} for ${mins} late tonight. You'll feel way better waking up knowing you read 10 pages or shut the screen instead of scrolling to midnight.`
      }
    );
  }

  if (trigger.code === "deep_scroll") {
    list.push({
      id: "s2_scroll_1",
      headline: "You're hunting for something interesting",
      body: `${namePrefix}you've scrolled deep into ${site} over the last ${mins}. When you're scrolling that fast, your mind is actually craving stimulation — not passive noise. Redirect that curiosity toward ${topSwap ? topSwap.pillarName : "something you want to get better at"}.`
    });
  }

  // If a specific behavioral trigger produced tailored messages, return them so they aren't diluted by generic lines
  if (list.length > 0) {
    return list;
  }

  // Voice-tailored general options for steady time drift
  if (voice === "supportive_coach") {
    list.push(
      {
        id: "s2_coach_1",
        headline: "Let's trade this for real momentum",
        body: `You've had a quick break on ${site} (${mins}). ${intention ? `Today's target is "${intention}" — ` : ""}even 5 focused minutes on ${topSwap ? topSwap.pillarName : "your goals"} right now will flip your whole momentum. ${momentumLine}`.trim()
      },
      {
        id: "s2_coach_2",
        headline: "Small wins stack fast",
        body: `Closing ${site} right now is a rep in itself. ${neglectedLine} Pick one launchpad below and give yourself a clean 5–15 minute win.`
      }
    );
  } else if (voice === "calm_reflective") {
    list.push(
      {
        id: "s2_calm_1",
        headline: "Is this how you want to spend this hour?",
        body: `${mins} on ${site}. Pause for a second: will ten more minutes here leave you sharper, calmer, or closer to what matters to you? ${intention ? `Earlier you chose: "${intention}".` : ""}`.trim()
      },
      {
        id: "s2_calm_2",
        headline: "Choose the next 10 minutes on purpose",
        body: `A brief look at ${site} is fine. Staying on autopilot isn't. ${neglectedLine} What feels genuinely worth your attention right now?`
      }
    );
  } else {
    // Default: honest_friend
    list.push(
      {
        id: "s2_friend_1",
        headline: "Hey — quick reality check",
        body: `${namePrefix}you've been on ${site} for ${mins}, and honestly, you're probably past the point where it's actually adding anything. ${intention ? `You wanted to make progress on "${intention}" today.` : neglectedLine} Want to swap into ${swapLabel}?`
      },
      {
        id: "s2_friend_2",
        headline: "You've got better stuff to build & learn",
        body: `Brief peeks at ${site} are totally fine, but ${mins} is right where the time sink starts. ${momentumLine || neglectedLine} Jump into one of these instead — 5 minutes is enough to break the spell.`
      },
      {
        id: "s2_friend_3",
        headline: "Future you is rooting for a pivot here",
        body: `Nobody ever closes ${site} after 40 minutes thinking "man, glad I stayed." Even 5 minutes of ${topSwap ? topSwap.shortLabel.toLowerCase() : "real practice"} will feel ten times better right now.`
      }
    );
  }

  return list;
}

function buildStage3Options({ trigger, context, topSwap, intention, today, voice, namePrefix }) {
  const site = context.siteLabel || "this feed";
  const mins = formatMinutes(context.activeSec);
  const swapHint = topSwap ? topSwap.label.toLowerCase() : "one small productive action";

  if (voice === "calm_reflective") {
    return [
      {
        id: "s3_calm_1",
        headline: "One slow breath before you keep scrolling",
        body: `${mins} on ${site}. Let the autopilot settle for six seconds. You're free to continue if you genuinely want to — or step into ${swapHint}.`
      }
    ];
  }

  return [
    {
      id: "s3_friend_1",
      headline: "Pause for one breath — break the trance",
      body: `${namePrefix}real friend check: you're ${mins} deep into ${site}${trigger.code === "impulse_loop" ? " after bouncing back repeatedly" : ""}. ${intention ? `You set out today for "${intention}". ` : ""}Your brain is chasing a cheap hit, not actually enjoying this. Take one breath and jump into ${swapHint}.`
    },
    {
      id: "s3_friend_2",
      headline: "Stop the slide right here",
      body: `You can still rescue this block of time. ${today.redirects > 0 ? `You've already made ${today.redirects} good calls today — make this another one. ` : ""}One click below takes you straight out of ${site} and into something that actually sharpens your mind.`
    }
  ];
}

/**
 * Empathetic local response when the user types a quick message inside the Anchor overlay
 * (used when no AI API key is configured, or as instant fallback).
 */
export function respondLocallyToUser(userText, context, profile, pillars, memory) {
  const text = (userText || "").trim().toLowerCase();
  const swaps = rankSwaps(pillars, memory, {
    ...context,
    userEnergy: /(tired|exhausted|fried|drained|burn|sleepy|headache)/.test(text) ? "low" : "normal"
  });
  const easySwap = swaps.find((s) => s.energy === "low") || swaps[0];

  if (/(tired|exhausted|fried|drained|burn|sleepy|done for the day)/.test(text)) {
    return {
      reply: `Totally fair — if your brain is fried, don't force heavy studying or coding. Just remember ${context.siteLabel} doesn't actually recharge you; it keeps your nervous system buzzing. Either grab 5 calm pages of your book, do 2 easy chess puzzles, or step away from screens for 10 minutes.`,
      recommendedSwaps: swaps
    };
  }
  if (/(bored|nothing to do|stuck|don'?t know|idk|procrastinat)/.test(text)) {
    return {
      reply: `Boredom is actually a great signal — it means you have spare mental energy looking for a target. Don't hand it to the feed. Lower the bar to 5 minutes: try "${easySwap ? easySwap.label : "one tiny focus block"}" and give yourself permission to stop after 5 minutes if you're still not into it.`,
      recommendedSwaps: swaps
    };
  }
  if (/(looking|search|check|dm|message|reply|work|research|need|important)/.test(text)) {
    return {
      reply: `Got it — if you're genuinely here for something specific, no stress at all. Take 3 focused minutes, get that one thing done, and bounce right out before the feed hooks you.`,
      allowQuickMinutes: 3,
      recommendedSwaps: swaps
    };
  }
  if (/(stress|anxious|overwhelm|hard|avoid)/.test(text)) {
    return {
      reply: `Sounds like scrolling is acting as a quick escape right now — super normal. Instead of tackling the whole overwhelming thing, shrink it to a tiny 5-minute starter step or reset your head with a quick offline read. Momentum beats perfection.`,
      recommendedSwaps: swaps
    };
  }
  return {
    reply: `Heard you. I'm not here to police you — just to make sure you're choosing on purpose instead of losing an hour on autopilot. If you're ready to pivot, "${easySwap ? easySwap.label : "any swap below"}" is one click away.`,
    recommendedSwaps: swaps
  };
}
