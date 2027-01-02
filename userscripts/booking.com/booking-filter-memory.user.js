// ==UserScript==
// @name                 Booking Filter Memory
// @author               AZ
// @description          remember your Booking.com search filters and offer to reapply them after a new search drops them
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-filter-memory.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/searchresults*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-filter-memory.user.js
// @version              0.1.0
// ==/UserScript==

'use strict';
(() => {

  // src/lib/dom.ts
  var injectCSS = (id, css) => {
    let style = document.getElementById(id);
    if (style) {
      style.textContent = css;
      return style;
    }
    style = document.createElement("style");
    style.id = id;
    style.textContent = css;
    (document.head ?? document.documentElement).appendChild(style);
    return style;
  };

  // src/lib/page-lifecycle.ts
  var runWhenReady = (fn) => {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  };
  var KEY = "__lbLocationChangeController__";
  var scheduleListener = (listener) => {
    const nextHref = window.location.href;
    if (nextHref === listener.lastHref)
      return;
    listener.lastHref = nextHref;
    if (listener.timer)
      window.clearTimeout(listener.timer);
    const run = () => {
      try {
        listener.callback();
      } catch (error) {
        console.warn("[lib/page-lifecycle] location-change listener threw", error);
      }
    };
    if (listener.debounceMs <= 0) {
      run();
      return;
    }
    listener.timer = window.setTimeout(() => {
      listener.timer = null;
      run();
    }, listener.debounceMs);
  };
  var ensureController = () => {
    const existing = window[KEY];
    if (existing)
      return existing;
    const pushState = history.pushState.bind(history);
    const replaceState = history.replaceState.bind(history);
    const controller = {
      listeners: new Set,
      pushState,
      replaceState,
      notify: () => {
        controller.listeners.forEach((listener) => {
          scheduleListener(listener);
        });
      },
      restore: () => {
        if (window[KEY] !== controller)
          return;
        history.pushState = pushState;
        history.replaceState = replaceState;
        window.removeEventListener("popstate", controller.onPopState);
        if ("navigation" in window) {
          window.navigation.removeEventListener("navigatesuccess", controller.onPopState);
        }
        delete window[KEY];
      },
      onPopState: () => {
        controller.notify();
      }
    };
    history.pushState = (...args) => {
      pushState(...args);
      controller.notify();
    };
    history.replaceState = (...args) => {
      replaceState(...args);
      controller.notify();
    };
    window.addEventListener("popstate", controller.onPopState);
    if ("navigation" in window) {
      window.navigation.addEventListener("navigatesuccess", controller.onPopState);
    }
    window[KEY] = controller;
    return controller;
  };
  var watchLocationChange = (callback, opts) => {
    const controller = ensureController();
    const listener = {
      callback,
      debounceMs: opts?.debounceMs ?? 0,
      lastHref: window.location.href,
      timer: null
    };
    controller.listeners.add(listener);
    return () => {
      if (!controller.listeners.delete(listener))
        return;
      if (listener.timer) {
        window.clearTimeout(listener.timer);
        listener.timer = null;
      }
      if (controller.listeners.size === 0)
        controller.restore();
    };
  };

  // src/lib/store.ts
  var LOCAL_STORAGE_ADAPTER = {
    name: "localStorage",
    readText: (key) => {
      return localStorage.getItem(key);
    },
    writeText: (key, value) => {
      localStorage.setItem(key, value);
    }
  };
  var getAdapters = (adapters) => {
    return adapters?.length ? adapters : [LOCAL_STORAGE_ADAPTER];
  };
  var reportError = (opts, error, ctx) => {
    opts?.onError?.(error, ctx);
  };
  var readRawStore = (key, opts) => {
    for (const adapter of getAdapters(opts?.adapters)) {
      try {
        const value = adapter.readText(key);
        if (value !== null)
          return value;
      } catch (error) {
        reportError(opts, error, {
          action: "read",
          adapterName: adapter.name,
          key
        });
      }
    }
    return null;
  };
  var writeTextStore = (key, value, opts) => {
    for (const adapter of getAdapters(opts?.adapters)) {
      try {
        adapter.writeText(key, value);
        return true;
      } catch (error) {
        reportError(opts, error, {
          action: "write",
          adapterName: adapter.name,
          key
        });
      }
    }
    return false;
  };
  var readJsonStore = (key, fallback, opts) => {
    const raw = readRawStore(key, opts);
    if (raw === null)
      return fallback;
    try {
      const parsed = JSON.parse(raw);
      return opts?.parse ? opts.parse(parsed) : parsed;
    } catch (error) {
      reportError(opts, error, { action: "parse", key });
      return fallback;
    }
  };
  var writeJsonStore = (key, value, opts) => {
    try {
      return writeTextStore(key, JSON.stringify(value), opts);
    } catch (error) {
      reportError(opts, error, { action: "stringify", key });
      return false;
    }
  };

  // src/booking.com/booking-filter-memory.helpers.ts
  var VOLATILE_PARAMS = new Set([
    "nflt",
    "order",
    "offset",
    "rows",
    "map",
    "label",
    "aid",
    "sid",
    "srpvid",
    "srepoch",
    "sb",
    "src",
    "src_elem",
    "ssne",
    "ssne_untouched",
    "search_pageview_id",
    "search_selected",
    "efdco",
    "lang",
    "sb_travel_purpose",
    "nflt_source"
  ]);
  var parseFilterTokens = (href) => {
    const nflt = new URL(href).searchParams.get("nflt") ?? "";
    return nflt.split(";").map((token) => token.trim()).filter(Boolean);
  };
  var tokenGroup = (token) => token.split("=")[0];
  var searchSignature = (href) => {
    const params = Array.from(new URL(href).searchParams.entries()).filter(([key]) => !VOLATILE_PARAMS.has(key) && !key.startsWith("ac_")).map(([key, value]) => `${key}=${value}`).sort();
    return params.join("&");
  };
  var missingTokens = (saved, current) => {
    const currentGroups = new Set(current.map(tokenGroup));
    return saved.filter((token) => !currentGroups.has(tokenGroup(token)));
  };
  var withFilterTokens = (href, tokens) => {
    const url = new URL(href);
    const merged = [...parseFilterTokens(href), ...tokens];
    url.searchParams.set("nflt", Array.from(new Set(merged)).join(";"));
    url.searchParams.delete("offset");
    return url.toString();
  };
  var CURRENCY_SYMBOLS = { USD: "US$", EUR: "€", GBP: "£" };
  var fallbackLabel = (token) => {
    const price = token.match(/^price=([A-Z]{3})-(min|\d+)-(max|\d+)-\d+$/);
    if (price) {
      const [, currency, lo, hi] = price;
      const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
      const from = lo === "min" ? "0" : lo;
      return hi === "max" ? `${sym}${from}+ per night` : `${sym}${from}-${hi} per night`;
    }
    return token.replace("=", " ").replace(/_/g, " ");
  };
  var parseSavedFilters = (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    const raw = value;
    if (!Array.isArray(raw.tokens))
      return null;
    const tokens = raw.tokens.filter((token) => typeof token === "string" && !!token);
    if (!tokens.length)
      return null;
    const labels = raw.labels && typeof raw.labels === "object" && !Array.isArray(raw.labels) ? Object.fromEntries(Object.entries(raw.labels).filter((entry) => typeof entry[1] === "string")) : {};
    return { tokens, labels };
  };
  var cleanFilterLabel = (text) => text.split(`
`).map((line) => line.trim()).find((line) => line && !/^\d[\d,]*$/.test(line)) ?? "";
  var nextSavedFilters = (tokens, pageLabels, prev) => {
    const labels = {};
    tokens.forEach((token) => {
      const pageLabel = Object.hasOwn(pageLabels, token) ? pageLabels[token] : undefined;
      const savedLabel = prev && Object.hasOwn(prev.labels, token) ? prev.labels[token] : undefined;
      const label = pageLabel || savedLabel;
      if (label)
        labels[token] = label;
    });
    return { tokens, labels };
  };

  // src/booking.com/booking-filter-memory.user.ts
  var STORE_KEY = "lb-booking-filters";
  var DISMISSED_KEY = "lb-booking-filters-dismissed";
  var STYLE_ID = "lb-booking-filters-style";
  var OFFER_ID = "lb-booking-filters-offer";
  var LABEL_READ_DELAYS_MS = [2000, 6000, 15000];
  var OFFER_CSS = `
  #${OFFER_ID} {
    position: fixed;
    left: 16px;
    bottom: 60px;
    z-index: 2147483000;
    max-width: 340px;
    padding: 10px 12px;
    border: 1px solid rgba(0, 0, 0, 0.15);
    border-radius: 12px;
    background: #fff;
    color: #1a1a1a;
    font: 13px/1.35 system-ui, sans-serif;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2);
  }

  #${OFFER_ID} .lb-bf-title {
    font-weight: 700;
    margin-bottom: 6px;
  }

  #${OFFER_ID} .lb-bf-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 8px;
  }

  #${OFFER_ID} .lb-bf-chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: #ebf3ff;
    color: #003b95;
    font-size: 12px;
    font-weight: 600;
  }

  #${OFFER_ID} .lb-bf-actions {
    display: flex;
    gap: 6px;
  }

  #${OFFER_ID} button {
    padding: 5px 12px;
    border: 1px solid #006ce4;
    border-radius: 6px;
    background: #fff;
    color: #006ce4;
    font: 600 12px/1.2 system-ui, sans-serif;
    cursor: pointer;
  }

  #${OFFER_ID} button.lb-bf-apply {
    background: #006ce4;
    color: #fff;
  }
`;
  var readSaved = () => readJsonStore(STORE_KEY, null, { parse: parseSavedFilters });
  var readDismissed = () => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((sig) => typeof sig === "string") : [];
    } catch (_e) {
      return [];
    }
  };
  var addDismissed = (signature) => {
    try {
      const next = [...readDismissed().filter((sig) => sig !== signature), signature].slice(-20);
      sessionStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch (_e) {}
  };
  var readPageLabels = () => {
    const labels = {};
    document.querySelectorAll('input[type="checkbox"]:checked').forEach((input) => {
      if (!input.name.includes("=") || labels[input.name])
        return;
      const labelEl = input.closest("label") ?? (input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`) : null);
      const label = cleanFilterLabel(labelEl?.innerText ?? "");
      if (label)
        labels[input.name] = label;
    });
    return labels;
  };
  var saveCurrentFilters = () => {
    if (document.getElementById(OFFER_ID))
      return;
    const tokens = parseFilterTokens(location.href);
    if (!tokens.length)
      return;
    const prev = readSaved();
    const next = nextSavedFilters(tokens, readPageLabels(), prev);
    if (JSON.stringify(next) !== JSON.stringify(prev))
      writeJsonStore(STORE_KEY, next);
  };
  var removeOffer = () => document.getElementById(OFFER_ID)?.remove();
  var renderOffer = (tokens, saved, signature) => {
    removeOffer();
    injectCSS(STYLE_ID, OFFER_CSS);
    const box = document.createElement("div");
    box.id = OFFER_ID;
    const title = document.createElement("div");
    title.className = "lb-bf-title";
    title.textContent = "Reapply your filters?";
    const chips = document.createElement("div");
    chips.className = "lb-bf-chips";
    tokens.forEach((token) => {
      const chip = document.createElement("span");
      chip.className = "lb-bf-chip";
      const label = Object.hasOwn(saved.labels, token) ? saved.labels[token] : undefined;
      chip.textContent = label ?? fallbackLabel(token);
      chip.title = token;
      chips.appendChild(chip);
    });
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "lb-bf-apply";
    apply.textContent = "Apply";
    apply.addEventListener("click", () => {
      location.assign(withFilterTokens(location.href, tokens));
    });
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "Not now";
    dismiss.addEventListener("click", () => {
      addDismissed(signature);
      removeOffer();
    });
    const actions = document.createElement("div");
    actions.className = "lb-bf-actions";
    actions.append(apply, dismiss);
    box.append(title, chips, actions);
    document.body.appendChild(box);
  };
  var maybeOffer = () => {
    const saved = readSaved();
    const signature = searchSignature(location.href);
    const tokens = saved ? missingTokens(saved.tokens, parseFilterTokens(location.href)) : [];
    if (!saved || !tokens.length || readDismissed().includes(signature)) {
      removeOffer();
      return;
    }
    renderOffer(tokens, saved, signature);
  };
  var lastSignature = "";
  var labelTimers = [];
  var scheduleLabelReads = () => {
    labelTimers.forEach((timer) => window.clearTimeout(timer));
    labelTimers = LABEL_READ_DELAYS_MS.map((ms) => window.setTimeout(saveCurrentFilters, ms));
  };
  var onPage = () => {
    const signature = searchSignature(location.href);
    const isNewSearch = signature !== lastSignature;
    lastSignature = signature;
    if (isNewSearch)
      maybeOffer();
    else if (document.getElementById(OFFER_ID))
      maybeOffer();
    saveCurrentFilters();
    scheduleLabelReads();
  };
  runWhenReady(onPage);
  watchLocationChange(onPage, { debounceMs: 300 });
})();
