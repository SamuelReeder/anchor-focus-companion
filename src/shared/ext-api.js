/**
 * Cross-browser WebExtension API shim (Zen/Firefox, Safari, Chromium).
 * Normalizes `browser.*` (Promise-based) and `chrome.*` (callback/Promise).
 */

const raw = typeof globalThis.browser !== "undefined" ? globalThis.browser : globalThis.chrome;

function promisify(fn, ctx) {
  return (...args) => {
    try {
      const result = fn.apply(ctx, args);
      if (result && typeof result.then === "function") {
        return result;
      }
      return new Promise((resolve, reject) => {
        fn.apply(ctx, [
          ...args,
          (res) => {
            const err = raw?.runtime?.lastError;
            if (err) reject(new Error(err.message));
            else resolve(res);
          }
        ]);
      });
    } catch (err) {
      return Promise.reject(err);
    }
  };
}

export const ext = {
  raw,
  storage: {
    local: {
      get: (keys) => {
        if (typeof globalThis.browser !== "undefined") {
          return globalThis.browser.storage.local.get(keys);
        }
        return promisify(raw.storage.local.get, raw.storage.local)(keys);
      },
      set: (items) => {
        if (typeof globalThis.browser !== "undefined") {
          return globalThis.browser.storage.local.set(items);
        }
        return promisify(raw.storage.local.set, raw.storage.local)(items);
      },
      remove: (keys) => {
        if (typeof globalThis.browser !== "undefined") {
          return globalThis.browser.storage.local.remove(keys);
        }
        return promisify(raw.storage.local.remove, raw.storage.local)(keys);
      }
    }
  },
  tabs: {
    query: (q) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.tabs.query(q)
      : promisify(raw.tabs.query, raw.tabs)(q)),
    create: (props) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.tabs.create(props)
      : promisify(raw.tabs.create, raw.tabs)(props)),
    update: (tabId, props) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.tabs.update(tabId, props)
      : promisify(raw.tabs.update, raw.tabs)(tabId, props)),
    get: (tabId) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.tabs.get(tabId)
      : promisify(raw.tabs.get, raw.tabs)(tabId)),
    sendMessage: (tabId, msg) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.tabs.sendMessage(tabId, msg)
      : promisify(raw.tabs.sendMessage, raw.tabs)(tabId, msg))
  },
  runtime: {
    sendMessage: (msg) => (typeof globalThis.browser !== "undefined"
      ? globalThis.browser.runtime.sendMessage(msg)
      : promisify(raw.runtime.sendMessage, raw.runtime)(msg)),
    getURL: (path) => raw.runtime.getURL(path),
    openOptionsPage: () => {
      if (raw.runtime.openOptionsPage) {
        return raw.runtime.openOptionsPage();
      }
      return ext.tabs.create({ url: raw.runtime.getURL("src/dashboard/dashboard.html") });
    },
    onMessage: raw?.runtime?.onMessage,
    onInstalled: raw?.runtime?.onInstalled
  },
  action: {
    setBadgeText: (details) => raw?.action?.setBadgeText?.(details),
    setBadgeBackgroundColor: (details) => raw?.action?.setBadgeBackgroundColor?.(details)
  },
  alarms: raw?.alarms,
  idle: raw?.idle,
  permissions: raw?.permissions,
  history: {
    search: (query) => {
      if (!raw?.history?.search) return Promise.resolve([]);
      if (typeof globalThis.browser !== "undefined") {
        return globalThis.browser.history.search(query);
      }
      return promisify(raw.history.search, raw.history)(query);
    }
  }
};
