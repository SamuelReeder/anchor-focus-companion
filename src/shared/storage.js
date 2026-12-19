/**
 * Persistent storage layer for Anchor's profile, pillars, sites, AI config, and memory.
 */

import { ext } from "./ext-api.js";
import {
  STORAGE_KEYS,
  DEFAULT_PROFILE,
  DEFAULT_PILLARS,
  DEFAULT_SITES,
  DEFAULT_SETTINGS,
  DEFAULT_AI,
  DEFAULT_MEMORY,
  todayKey,
  createEmptyDayStats
} from "./defaults.js";

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export async function loadAllState() {
  const raw = await ext.storage.local.get(Object.values(STORAGE_KEYS));

  const profile = { ...deepClone(DEFAULT_PROFILE), ...(raw[STORAGE_KEYS.PROFILE] || {}) };
  const pillars = Array.isArray(raw[STORAGE_KEYS.PILLARS]) && raw[STORAGE_KEYS.PILLARS].length
    ? raw[STORAGE_KEYS.PILLARS]
    : deepClone(DEFAULT_PILLARS);
  const sites = Array.isArray(raw[STORAGE_KEYS.SITES]) && raw[STORAGE_KEYS.SITES].length
    ? raw[STORAGE_KEYS.SITES]
    : deepClone(DEFAULT_SITES);
  const settings = { ...deepClone(DEFAULT_SETTINGS), ...(raw[STORAGE_KEYS.SETTINGS] || {}) };
  const ai = { ...deepClone(DEFAULT_AI), ...(raw[STORAGE_KEYS.AI] || {}) };
  const memory = { ...deepClone(DEFAULT_MEMORY), ...(raw[STORAGE_KEYS.MEMORY] || {}) };

  const key = todayKey();
  if (!memory.days) memory.days = {};
  if (!memory.days[key]) memory.days[key] = createEmptyDayStats(key);
  if (!memory.learned) memory.learned = deepClone(DEFAULT_MEMORY.learned);
  memory.learned = { ...deepClone(DEFAULT_MEMORY.learned), ...memory.learned };

  // Reset daily intention if from a previous day (keep history clean)
  if (profile.dailyIntentionDate && profile.dailyIntentionDate !== key) {
    profile.dailyIntention = "";
    profile.dailyIntentionDate = key;
  }

  return { profile, pillars, sites, settings, ai, memory };
}

export async function initializeDefaultsIfMissing() {
  const existing = await ext.storage.local.get(Object.values(STORAGE_KEYS));
  const toSet = {};
  if (!existing[STORAGE_KEYS.PROFILE]) toSet[STORAGE_KEYS.PROFILE] = deepClone(DEFAULT_PROFILE);
  if (!existing[STORAGE_KEYS.PILLARS]) toSet[STORAGE_KEYS.PILLARS] = deepClone(DEFAULT_PILLARS);
  if (!existing[STORAGE_KEYS.SITES]) toSet[STORAGE_KEYS.SITES] = deepClone(DEFAULT_SITES);
  if (!existing[STORAGE_KEYS.SETTINGS]) toSet[STORAGE_KEYS.SETTINGS] = deepClone(DEFAULT_SETTINGS);
  if (!existing[STORAGE_KEYS.AI]) toSet[STORAGE_KEYS.AI] = deepClone(DEFAULT_AI);
  if (!existing[STORAGE_KEYS.MEMORY]) {
    const mem = deepClone(DEFAULT_MEMORY);
    const key = todayKey();
    mem.days[key] = createEmptyDayStats(key);
    toSet[STORAGE_KEYS.MEMORY] = mem;
  }
  if (Object.keys(toSet).length > 0) {
    await ext.storage.local.set(toSet);
  }
}

export async function saveProfile(profile) {
  await ext.storage.local.set({ [STORAGE_KEYS.PROFILE]: profile });
}

export async function savePillars(pillars) {
  await ext.storage.local.set({ [STORAGE_KEYS.PILLARS]: pillars });
}

export async function saveSites(sites) {
  await ext.storage.local.set({ [STORAGE_KEYS.SITES]: sites });
}

export async function saveSettings(settings) {
  await ext.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

export async function saveAI(ai) {
  await ext.storage.local.set({ [STORAGE_KEYS.AI]: ai });
}

export async function saveMemory(memory) {
  // Prune days older than 30 days & keep recentVisits bounded to last 3 hours
  const now = Date.now();
  const cutoffMs = now - 3 * 60 * 60 * 1000;
  memory.recentVisits = (memory.recentVisits || [])
    .filter((v) => v && v.at >= cutoffMs)
    .slice(-60);
  memory.recentMessageIds = (memory.recentMessageIds || []).slice(-30);
  memory.personalNotes = (memory.personalNotes || []).slice(-25);

  const dayKeys = Object.keys(memory.days || {}).sort();
  if (dayKeys.length > 35) {
    for (const oldKey of dayKeys.slice(0, dayKeys.length - 35)) {
      delete memory.days[oldKey];
    }
  }

  await ext.storage.local.set({ [STORAGE_KEYS.MEMORY]: memory });
}

export function getTodayStats(memory) {
  const key = todayKey();
  if (!memory.days) memory.days = {};
  if (!memory.days[key]) memory.days[key] = createEmptyDayStats(key);
  return memory.days[key];
}

export function updateStreakOnRedirect(memory) {
  const key = todayKey();
  if (memory.lastRedirectDay === key) return;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yKey = todayKey(yesterday);

  if (memory.lastRedirectDay === yKey) {
    memory.streakDays = (memory.streakDays || 0) + 1;
  } else {
    memory.streakDays = 1;
  }
  memory.lastRedirectDay = key;
}

export async function exportAllData() {
  const state = await loadAllState();
  // Never accidentally leak API keys in plain backups unless user explicitly wants it; redact apiKey
  const safeAi = { ...state.ai, apiKey: "" };
  return {
    anchorVersion: "1.0.0",
    exportedAt: new Date().toISOString(),
    profile: state.profile,
    pillars: state.pillars,
    sites: state.sites,
    settings: state.settings,
    ai: safeAi,
    memory: state.memory
  };
}

export async function importAllData(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid backup JSON");
  }
  const updates = {};
  if (payload.profile) updates[STORAGE_KEYS.PROFILE] = { ...deepClone(DEFAULT_PROFILE), ...payload.profile };
  if (Array.isArray(payload.pillars) && payload.pillars.length) updates[STORAGE_KEYS.PILLARS] = payload.pillars;
  if (Array.isArray(payload.sites) && payload.sites.length) updates[STORAGE_KEYS.SITES] = payload.sites;
  if (payload.settings) updates[STORAGE_KEYS.SETTINGS] = { ...deepClone(DEFAULT_SETTINGS), ...payload.settings };
  if (payload.memory) updates[STORAGE_KEYS.MEMORY] = { ...deepClone(DEFAULT_MEMORY), ...payload.memory };
  await ext.storage.local.set(updates);
}
