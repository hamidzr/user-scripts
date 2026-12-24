// ==UserScript==
// @name                 Booking Listing Score
// @author               AZ
// @description          conservative review-count-aware scores for Booking.com list cards and map pins, with score/value sorting and a min-reviews filter
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-score.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/searchresults*
// @namespace            https://latentbyte.com/products
// @run-at               document-body
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-score.user.js
// @version              0.5.1
// ==/UserScript==

'use strict';
(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  function __accessProp(key) {
    return this[key];
  }
  var __toCommonJS = (from) => {
    var entry = (__moduleCache ??= new WeakMap).get(from), desc;
    if (entry)
      return entry;
    entry = __defProp({}, "__esModule", { value: true });
    if (from && typeof from === "object" || typeof from === "function") {
      for (var key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(entry, key))
          __defProp(entry, key, {
            get: __accessProp.bind(from, key),
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
          });
    }
    __moduleCache.set(from, entry);
    return entry;
  };
  var __moduleCache;

  // src/booking.com/booking-score.user.ts
  var exports_booking_score_user = {};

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

  // src/lib/dom-observe.ts
  var DEFAULT_INIT = {
    childList: true,
    subtree: true
  };
  var observeDomChanges = (run, opts) => {
    let timer = null;
    let disconnectTimer = null;
    let currentTarget = opts?.root ?? null;
    let currentInit = opts?.observerInit ?? DEFAULT_INIT;
    let pendingReady = false;
    const disconnect = () => {
      if (pendingReady) {
        pendingReady = false;
        document.removeEventListener("DOMContentLoaded", onReady);
      }
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (disconnectTimer) {
        window.clearTimeout(disconnectTimer);
        disconnectTimer = null;
      }
      observer.disconnect();
    };
    const refreshDisconnectTimer = () => {
      if (disconnectTimer)
        window.clearTimeout(disconnectTimer);
      if (!opts?.disconnectAfterMs)
        return;
      disconnectTimer = window.setTimeout(() => {
        disconnect();
      }, opts.disconnectAfterMs);
    };
    const scheduleRun = () => {
      if (timer)
        window.clearTimeout(timer);
      const debounceMs = opts?.debounceMs ?? 0;
      if (debounceMs <= 0) {
        run();
        refreshDisconnectTimer();
        return;
      }
      timer = window.setTimeout(() => {
        timer = null;
        run();
        refreshDisconnectTimer();
      }, debounceMs);
    };
    const observer = new MutationObserver((mutations) => {
      if (opts?.shouldRun && !opts.shouldRun(mutations))
        return;
      scheduleRun();
    });
    const onReady = () => {
      pendingReady = false;
      observe();
    };
    const observe = (target, options) => {
      const nextTarget = target ?? currentTarget ?? document.body;
      if (!nextTarget) {
        if (!pendingReady) {
          pendingReady = true;
          if (options)
            currentInit = options;
          document.addEventListener("DOMContentLoaded", onReady, { once: true });
        }
        return;
      }
      currentTarget = nextTarget;
      currentInit = options ?? currentInit;
      observer.disconnect();
      observer.observe(nextTarget, currentInit);
      refreshDisconnectTimer();
    };
    if (opts?.runImmediately)
      scheduleRun();
    return {
      disconnect,
      observe
    };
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
  var readTextStore = (key, fallback, opts) => {
    const value = readRawStore(key, opts);
    return value === null ? fallback : value;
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

  // src/lib/min-reviews.ts
  var MIN_REVIEWS_HIDDEN_CLASS = "lb-min-reviews-hidden";
  var MIN_REVIEWS_STYLE_ID = "lb-min-reviews-style";
  var parseMinReviews = (value) => {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  };
  var minReviewsStoreKey = (sortStoreKey) => `${sortStoreKey}-min-reviews`;
  var readMinReviews = (sortStoreKey) => parseMinReviews(readTextStore(minReviewsStoreKey(sortStoreKey), ""));
  var writeMinReviews = (sortStoreKey, minReviews) => {
    writeTextStore(minReviewsStoreKey(sortStoreKey), minReviews > 0 ? String(minReviews) : "");
  };
  var passesMinReviews = (reviewCount, minReviews) => minReviews <= 0 || reviewCount === null || reviewCount >= minReviews;
  var ensureMinReviewsStyle = () => {
    injectCSS(MIN_REVIEWS_STYLE_ID, `.${MIN_REVIEWS_HIDDEN_CLASS} { display: none !important; }`);
  };
  var setMinReviewsHidden = (el, hidden) => {
    el.classList.toggle(MIN_REVIEWS_HIDDEN_CLASS, hidden);
  };

  // src/lib/scoring.ts
  var clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  var boundedMeanLB = (mean, reviewCount, lo, hi, z = 1.645) => {
    if (!mean || !reviewCount)
      return 0;
    const p = clip((mean - lo) / (hi - lo), 0, 1);
    const n = reviewCount;
    const z2 = z * z;
    const numerator = p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
    return numerator / (1 + z2 / n);
  };
  var avgRanks = (values) => {
    const N = values.length;
    if (N === 0)
      return [];
    if (N === 1)
      return [0];
    const indexed = values.map((v, i) => ({ v, i }));
    indexed.sort((a, b) => a.v - b.v);
    const ranks = new Array(N);
    let pos = 0;
    while (pos < N) {
      let end = pos + 1;
      while (end < N && indexed[end].v === indexed[pos].v)
        end++;
      const avg = (pos + end - 1) / 2;
      for (let k = pos;k < end; k++)
        ranks[indexed[k].i] = avg;
      pos = end;
    }
    return ranks;
  };
  var scoreToScale = (score, lo, hi) => lo + (hi - lo) * score;
  var scoreToStars = (score) => scoreToScale(score, 1, 5);
  var computeReviewFinalScore = (lb, rel) => 0.75 * lb + 0.25 * rel;
  var scoreLowerBoundEntries = (entries) => {
    if (!entries.length)
      return [];
    const ranks = avgRanks(entries.map((entry) => entry.lb));
    const total = entries.length;
    return entries.map((entry, index) => {
      const rel = total <= 1 ? 0.5 : ranks[index] / (total - 1);
      const final = computeReviewFinalScore(entry.lb, rel);
      return {
        ...entry,
        rel,
        final,
        finalStars: scoreToStars(final)
      };
    });
  };
  var scoreScaledRatingEntries = (entries, lo, hi) => scoreLowerBoundEntries(entries.map((entry) => ({
    ...entry,
    lb: boundedMeanLB(entry.rating, entry.reviewCount, lo, hi)
  })));
  var median = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  var PRICE_SHIFT_PER_DOUBLING = 0.0375;
  var PRICE_SHIFT_CAP = 0.125;
  var priceShift = (ratio) => {
    if (ratio === null || ratio <= 0)
      return 0;
    const shift = -PRICE_SHIFT_PER_DOUBLING * Math.log2(ratio);
    return clip(shift, -PRICE_SHIFT_CAP, PRICE_SHIFT_CAP);
  };
  var medianPriceRatios = (prices, minPeers = 3) => {
    const known = prices.filter((price) => price !== null && price > 0);
    if (known.length < minPeers)
      return prices.map(() => null);
    const mid = median(known);
    return prices.map((price) => price !== null && price > 0 ? price / mid : null);
  };
  var getColorForScore = (score, maxChannel = 255) => {
    const max = Number.isFinite(maxChannel) ? Math.round(clip(maxChannel, 0, 255)) : 255;
    const s = Number.isNaN(score) ? 0 : clip(score, 0, 1);
    let r, g;
    if (s < 0.5) {
      r = max;
      g = Math.round(s * 2 * max);
    } else {
      r = Math.round((1 - (s - 0.5) * 2) * max);
      g = max;
    }
    return `rgb(${r}, ${g}, 0)`;
  };
  var parseReviewCount = (str) => {
    if (!str)
      return 0;
    const trimmed = str.trim();
    const multiplier = /m/i.test(trimmed) ? 1e6 : /k/i.test(trimmed) ? 1000 : 1;
    return Math.round(parseFloat(trimmed.replace(/[,kKmM]/g, "")) * multiplier);
  };

  // src/lib/listing-sort.ts
  var LISTING_SORT_MODES = [
    { id: "site", label: "Site order" },
    { id: "score", label: "Score" },
    { id: "value", label: "Score + price" }
  ];
  var parseListingSortMode = (value) => LISTING_SORT_MODES.find((mode) => mode.id === value)?.id ?? "site";
  var readListingSortMode = (storeKey) => parseListingSortMode(readTextStore(storeKey, "site"));
  var listingSortValue = (lb, priceRatio, mode) => {
    if (lb === null)
      return null;
    return mode === "value" ? lb + priceShift(priceRatio) : lb;
  };
  var computeChildOrder = (children) => {
    const sortableIndexes = children.flatMap((child, i) => child.isRow && !child.pinned ? [i] : []);
    const firstSortable = sortableIndexes[0] ?? children.length;
    const ranked = sortableIndexes.slice().sort((a, b) => {
      const va = children[a].value;
      const vb = children[b].value;
      if (va === null || vb === null)
        return va === vb ? a - b : va === null ? 1 : -1;
      return vb - va || a - b;
    });
    const sortableSet = new Set(sortableIndexes);
    const sequence = [
      ...children.flatMap((_, i) => i < firstSortable ? [i] : []),
      ...ranked,
      ...children.flatMap((_, i) => i >= firstSortable && !sortableSet.has(i) ? [i] : [])
    ];
    const orders = new Array(children.length);
    sequence.forEach((index, position) => {
      orders[index] = position;
    });
    return orders;
  };
  var ORDER_ATTR = "data-lb-sort";
  var FLEX_ATTR = "data-lb-sort-flex";
  var CONTROL_STYLE_ID = "lb-listing-sort-style";
  var CONTROL_CSS = `
  .lb-listing-sort {
    position: fixed;
    left: 16px;
    bottom: 16px;
    z-index: 2147483000;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid rgba(0, 0, 0, 0.15);
    border-radius: 999px;
    background: #fff;
    color: #1a1a1a;
    font: 600 12px/1.2 system-ui, sans-serif;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  }

  .lb-listing-sort select {
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .lb-listing-sort input[type='number'] {
    width: 64px;
    padding: 2px 4px;
    border: 1px solid rgba(0, 0, 0, 0.2);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .lb-listing-sort .lb-listing-hidden {
    color: #666;
    font-weight: 600;
    white-space: nowrap;
  }
`;
  var containsCard = (el, cardSel) => el.matches(cardSel) || el.querySelector(cardSel) !== null;
  var findRow = (card, cardSel) => {
    let el = card;
    while (el.parentElement && el.parentElement !== document.body) {
      const parent = el.parentElement;
      let cardChildren = 0;
      for (const child of Array.from(parent.children)) {
        if (containsCard(child, cardSel) && ++cardChildren >= 2)
          return el;
      }
      el = parent;
    }
    return null;
  };
  var setOrder = (el, order) => {
    if (el.style.order !== order)
      el.style.order = order;
    if (!el.hasAttribute(ORDER_ATTR))
      el.setAttribute(ORDER_ATTR, "");
  };
  var clearOrder = () => {
    document.querySelectorAll(`[${ORDER_ATTR}]`).forEach((el) => {
      el.style.order = "";
      el.removeAttribute(ORDER_ATTR);
    });
    document.querySelectorAll(`[${FLEX_ATTR}]`).forEach((el) => {
      el.style.display = "";
      el.style.flexDirection = "";
      el.removeAttribute(FLEX_ATTR);
    });
  };
  var ensureOrderable = (container) => {
    if (container.hasAttribute(FLEX_ATTR))
      return true;
    const display = getComputedStyle(container).display;
    if (/flex|grid/.test(display))
      return true;
    if (display !== "block")
      return false;
    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.setAttribute(FLEX_ATTR, "");
    return true;
  };
  var applyListingOrder = (cards, cardSel, mode) => {
    if (mode === "site") {
      clearOrder();
      return;
    }
    const rowValues = new Map;
    const pinnedRows = new Set;
    cards.forEach(({ card, value, pinned }) => {
      const row = findRow(card, cardSel);
      if (!row)
        return;
      if (pinned)
        pinnedRows.add(row);
      const prev = rowValues.get(row);
      rowValues.set(row, prev === undefined || prev === null ? value : Math.max(prev, value ?? prev));
    });
    const containers = new Set(Array.from(rowValues.keys()).flatMap((row) => row.parentElement ? [row.parentElement] : []));
    containers.forEach((container) => {
      if (!ensureOrderable(container))
        return;
      const children = Array.from(container.children);
      const orders = computeChildOrder(children.map((child) => ({
        isRow: rowValues.has(child),
        value: rowValues.get(child) ?? null,
        pinned: pinnedRows.has(child)
      })));
      children.forEach((child, i) => setOrder(child, String(orders[i])));
    });
  };
  var applyListingCardVisibility = (cards, cardSel) => {
    document.querySelectorAll(`.${MIN_REVIEWS_HIDDEN_CLASS}`).forEach((el) => el.classList.remove(MIN_REVIEWS_HIDDEN_CLASS));
    const hiddenCards = new Set(cards.filter((entry) => entry.hidden).map((entry) => entry.card));
    const rowsToHide = new Set;
    cards.forEach(({ card, hidden }) => {
      if (!hidden)
        return;
      const row = findRow(card, cardSel);
      if (row) {
        const rowCards = [
          ...row.matches(cardSel) ? [row] : [],
          ...Array.from(row.querySelectorAll(cardSel))
        ];
        const onlyHiddenCards = rowCards.length > 0 && rowCards.every((rowCard) => hiddenCards.has(rowCard)) && Array.from(row.children).every((child) => rowCards.some((rowCard) => child === rowCard || child.contains(rowCard)));
        if (onlyHiddenCards) {
          rowsToHide.add(row);
          return;
        }
      }
      setMinReviewsHidden(card, true);
    });
    rowsToHide.forEach((row) => setMinReviewsHidden(row, true));
  };
  var ensureListingSortControl = (storeKey, onChange) => {
    const id = `${storeKey}-control`;
    if (document.getElementById(id))
      return;
    injectCSS(CONTROL_STYLE_ID, CONTROL_CSS);
    const label = document.createElement("label");
    label.id = id;
    label.className = "lb-listing-sort";
    label.append("Sort by");
    const select = document.createElement("select");
    LISTING_SORT_MODES.forEach((mode) => {
      const option = document.createElement("option");
      option.value = mode.id;
      option.textContent = mode.label;
      select.appendChild(option);
    });
    select.value = readListingSortMode(storeKey);
    select.addEventListener("change", () => {
      writeTextStore(storeKey, select.value);
      onChange();
    });
    label.appendChild(select);
    const minInput = document.createElement("input");
    minInput.type = "number";
    minInput.id = `${id}-min-reviews`;
    minInput.min = "0";
    minInput.step = "10";
    minInput.placeholder = "Any";
    minInput.setAttribute("aria-label", "Minimum reviews");
    const savedMin = readMinReviews(storeKey);
    minInput.value = savedMin > 0 ? String(savedMin) : "";
    minInput.addEventListener("change", () => {
      const minReviews = parseMinReviews(minInput.value);
      minInput.value = minReviews > 0 ? String(minReviews) : "";
      writeMinReviews(storeKey, minReviews);
      onChange();
    });
    const hiddenCount = document.createElement("span");
    hiddenCount.id = `${id}-min-reviews-hidden`;
    hiddenCount.className = "lb-listing-hidden";
    label.append("Min reviews", minInput, hiddenCount);
    document.body.appendChild(label);
  };
  var setListingHiddenCount = (storeKey, count) => {
    const el = document.getElementById(`${storeKey}-control-min-reviews-hidden`);
    if (!el)
      return;
    const text = count > 0 ? `(${count} hidden)` : "";
    if (el.textContent !== text)
      el.textContent = text;
  };

  // src/lib/score-pill.ts
  var setTextIfChanged = (el, text) => {
    if (el.textContent !== text)
      el.textContent = text;
  };
  var setAttrIfChanged = (el, name, value) => {
    if (el.getAttribute(name) !== value)
      el.setAttribute(name, value);
  };
  var upsertScorePill = (container, insert, opts) => {
    let pill = container.querySelector(`.${opts.className}`);
    if (!pill) {
      pill = document.createElement("span");
      pill.className = opts.className;
      insert(pill);
    }
    setTextIfChanged(pill, opts.text);
    setAttrIfChanged(pill, "title", opts.title);
    setAttrIfChanged(pill, "style", `background: ${getColorForScore(opts.rel)}`);
    return pill;
  };

  // src/lib/text.ts
  var normalizeWhitespace = (value) => (value ?? "").replace(/\s+/g, " ").trim();

  // src/booking.com/booking-score.helpers.ts
  var CURRENCY_CODES = "USD|EUR|GBP|CHF|AUD|CAD|NZD|JPY|CNY|HKD|SGD|MYR|IDR|THB|INR|KRW|PHP|VND|TWD|AED|SEK|NOK|DKK|PLN|CZK|HUF|TRY|ZAR|MXN|BRL|ILS";
  var MONEY = String.raw`(?:[A-Z]{0,3}[$£€¥₹]|(?:${CURRENCY_CODES})\s)\s*([\d,]+(?:\.\d{1,2})?)`;
  var MONEY_RE = new RegExp(MONEY, "g");
  var CURRENT_PRICE_RE = new RegExp(String.raw`Current price\s*${MONEY}`, "i");
  var parseMoney = (value) => {
    const parsed = Number.parseFloat(value.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  };
  var hotelKeyFromUrl = (href) => {
    try {
      const { pathname } = new URL(href, "https://www.booking.com");
      if (!pathname.startsWith("/hotel/"))
        return null;
      return pathname.replace(/(\.[a-z]{2}(-[a-z]{2})?)?\.html$/i, "").toLowerCase();
    } catch (_e) {
      return null;
    }
  };
  var parseStayTotal = (rateText, priceText) => {
    const current = rateText.match(CURRENT_PRICE_RE);
    if (current)
      return parseMoney(current[1]);
    const amounts = Array.from(priceText.matchAll(MONEY_RE), (match) => parseMoney(match[1])).filter((value) => value !== null);
    return amounts.length ? amounts[amounts.length - 1] : null;
  };
  var isRecord = (value) => typeof value === "object" && value !== null;
  var EXACT_MATCH_BANNER_SELECTOR = '[data-testid="recovery-hub-banner-only"]';
  var findExactMatchKeys = (candidates, banner) => {
    if (!banner)
      return new Set;
    return new Set(candidates.filter((candidate) => candidate.isListCard && (candidate.el.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).map((candidate) => candidate.key));
  };
  var parseMarkerProps = (props) => {
    if (!isRecord(props) || !isRecord(props.data) || props.data.type !== "property")
      return null;
    const info = props.data.data;
    if (!isRecord(info))
      return null;
    const { title, reviewScore, reviewCount, propertyPageUrl } = info;
    if (typeof reviewScore !== "number" || typeof reviewCount !== "number")
      return null;
    if (!(reviewScore > 0) || !(reviewCount > 0) || typeof propertyPageUrl !== "string")
      return null;
    const key = hotelKeyFromUrl(propertyPageUrl);
    if (!key)
      return null;
    return {
      key,
      title: typeof title === "string" ? title : "",
      rating: reviewScore,
      reviewCount
    };
  };

  // src/booking.com/booking-score.user.ts
  var STYLE_ID = "booking-score-style";
  var LIST_CARD_SELECTOR = '[data-testid="property-card"]';
  var MAP_CARD_SELECTOR = '[data-testid="property-list-map-card"]';
  var CARD_SELECTOR = `${LIST_CARD_SELECTOR}, ${MAP_CARD_SELECTOR}`;
  var MARKER_SELECTOR = '[data-testid="custom-price-marker"]';
  var SORT_STORE_KEY = "lb-sort-booking";
  var CSS = `
  .bk-score-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: max-content;
    min-height: 22px;
    margin: 4px 0 2px;
    padding: 2px 8px;
    border-radius: 999px;
    color: #000;
    font-size: 12px;
    font-weight: 800;
    line-height: 1.2;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    white-space: nowrap;
  }

  [data-testid='header-title'] + .bk-score-pill {
    margin-top: 6px;
  }

  .bk-score-marker {
    position: relative !important;
    overflow: visible !important;
  }

  .bk-score-pin-pill {
    position: absolute;
    top: -18px;
    left: 50%;
    z-index: 2;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 32px;
    height: 16px;
    padding: 0 5px;
    border: 1px solid rgba(255, 255, 255, 0.9);
    border-radius: 999px;
    color: #000;
    font-size: 10px;
    font-weight: 800;
    line-height: 1;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
    pointer-events: none;
    white-space: nowrap;
  }
`;
  var getCardTitle = (card) => {
    const titleEl = card.querySelector('[data-testid="title"], [data-testid="header-title"]');
    return normalizeWhitespace(titleEl?.textContent).replace(/\s*Opens in new window\s*/gi, "").trim();
  };
  var getCardKey = (card, title, priceTotal) => {
    const href = card.querySelector('a[href*="/hotel/"]')?.href;
    return href && hotelKeyFromUrl(href) || `${title.toLowerCase()}|${priceTotal ?? ""}`;
  };
  var extractRatingData = (card) => {
    const reviewText = normalizeWhitespace(card.querySelector('[data-testid="review-score"]')?.textContent);
    const text = normalizeWhitespace(`${reviewText} ${card.innerText}`);
    const scoredMatch = text.match(/Scored\s+(\d+(?:\.\d+)?).*?(\d[\d,]*)\s+reviews?/i);
    const reviewMatch = scoredMatch ?? text.match(/(\d+(?:\.\d+)?)\s+(?:Wonderful|Very Good|Good|Excellent|Pleasant|Review score).*?(\d[\d,]*)\s+reviews?/i);
    if (!reviewMatch)
      return { rating: 0, reviewCount: 0 };
    return {
      rating: Number.parseFloat(reviewMatch[1]),
      reviewCount: parseReviewCount(reviewMatch[2])
    };
  };
  var parsePriceTotal = (card) => {
    const rateArea = card.querySelector('[data-testid="availability-rate-wrapper"]') ?? card.querySelector('[data-testid="availability-container"]') ?? card;
    const priceEl = card.querySelector('[data-testid="price-and-discounted-price"]');
    return parseStayTotal(normalizeWhitespace(rateArea.innerText || rateArea.textContent), normalizeWhitespace(priceEl?.textContent));
  };
  var parseCard = (card) => {
    const title = getCardTitle(card);
    const { rating, reviewCount } = extractRatingData(card);
    if (!title || !rating || !reviewCount)
      return null;
    const priceTotal = parsePriceTotal(card);
    return {
      card,
      key: getCardKey(card, title, priceTotal),
      title,
      rating,
      reviewCount,
      priceTotal
    };
  };
  var scoreEntries = (entries) => {
    const deduped = new Map;
    entries.forEach((entry) => {
      if (!deduped.has(entry.key))
        deduped.set(entry.key, entry);
    });
    return scoreScaledRatingEntries(Array.from(deduped.values()), 1, 10);
  };
  var toRating = (lb) => scoreToScale(lb, 1, 10).toFixed(1);
  var getBadgeAnchor = (card) => {
    return card.querySelector('[data-testid="title"], [data-testid="header-title"]');
  };
  var upsertCardScore = (card, score, priceRatio) => {
    const anchor = getBadgeAnchor(card);
    if (!anchor)
      return;
    upsertScorePill(card, (pill) => anchor.insertAdjacentElement("afterend", pill), {
      className: "bk-score-pill",
      text: `Score ${toRating(score.lb)}`,
      title: `${score.rating.toFixed(1)} Booking rating | ${score.reviewCount.toLocaleString()} reviews | ` + `95% lower bound: ${toRating(score.lb)} | page rank: ${score.rel.toFixed(3)}` + (priceRatio === null ? "" : ` | price: ${priceRatio.toFixed(2)}x page median`),
      rel: score.rel
    });
    card.dataset.bkScore = score.lb.toFixed(6);
    card.dataset.bkScoreRel = score.rel.toFixed(6);
  };
  var FIBER_DEPTH = 10;
  var readMarkerProps = (marker) => {
    const fiberKey = Object.keys(marker).find((key) => key.startsWith("__reactFiber$"));
    if (!fiberKey)
      return null;
    let fiber = marker[fiberKey];
    for (let depth = 0;fiber && depth < FIBER_DEPTH; depth += 1) {
      const parsed = parseMarkerProps(fiber.memoizedProps);
      if (parsed)
        return parsed;
      fiber = fiber.return ?? null;
    }
    return null;
  };
  var parseMarkers = () => Array.from(document.querySelectorAll(MARKER_SELECTOR)).flatMap((marker) => {
    const parsed = readMarkerProps(marker);
    return parsed ? [{ ...parsed, marker }] : [];
  });
  var upsertPinScore = (marker, score) => {
    if (!score) {
      marker.querySelector(".bk-score-pin-pill")?.remove();
      marker.classList.remove("bk-score-marker");
      return;
    }
    if (!marker.classList.contains("bk-score-marker"))
      marker.classList.add("bk-score-marker");
    upsertScorePill(marker, (pill) => marker.appendChild(pill), {
      className: "bk-score-pin-pill",
      text: toRating(score.lb),
      title: `Score ${toRating(score.lb)} | ${score.rating.toFixed(1)} Booking rating | ` + `${score.reviewCount.toLocaleString()} reviews`,
      rel: score.rel
    });
  };
  var processCards = () => {
    injectCSS(STYLE_ID, CSS);
    ensureMinReviewsStyle();
    const cards = Array.from(document.querySelectorAll(CARD_SELECTOR));
    const parsedCards = cards.map(parseCard).filter((entry) => entry !== null);
    const markers = parseMarkers();
    const pinnedKeys = findExactMatchKeys(parsedCards.map((entry) => ({
      el: entry.card,
      key: entry.key,
      isListCard: entry.card.matches(LIST_CARD_SELECTOR)
    })), document.querySelector(EXACT_MATCH_BANNER_SELECTOR));
    const minReviews = readMinReviews(SORT_STORE_KEY);
    const hiddenKeys = new Set;
    const isVisible = (entry) => {
      const pass = pinnedKeys.has(entry.key) || passesMinReviews(entry.reviewCount, minReviews);
      if (!pass)
        hiddenKeys.add(entry.key);
      return pass;
    };
    const visibleCards = parsedCards.filter(isVisible);
    const visibleCardEls = new Set(visibleCards.map((entry) => entry.card));
    const parsedCardEls = new Set(parsedCards.map((entry) => entry.card));
    const isHiddenCard = (card) => parsedCardEls.has(card) && !visibleCardEls.has(card);
    applyListingCardVisibility(cards.filter((card) => card.matches(LIST_CARD_SELECTOR)).map((card) => ({ card, hidden: isHiddenCard(card) })), LIST_CARD_SELECTOR);
    cards.filter((card) => card.matches(MAP_CARD_SELECTOR)).forEach((card) => setMinReviewsHidden(card, isHiddenCard(card)));
    const visibleMarkers = markers.filter(isVisible);
    const visibleMarkerEls = new Set(visibleMarkers.map((entry) => entry.marker));
    const parsedMarkerEls = new Set(markers.map((entry) => entry.marker));
    document.querySelectorAll(MARKER_SELECTOR).forEach((marker) => {
      setMinReviewsHidden(marker, parsedMarkerEls.has(marker) && !visibleMarkerEls.has(marker));
    });
    const scores = scoreEntries([
      ...visibleCards,
      ...visibleMarkers.map((entry) => ({ ...entry, priceTotal: null }))
    ]);
    const scoresByKey = new Map(scores.map((score) => [score.key, score]));
    const ratios = medianPriceRatios(scores.map((score) => score.priceTotal));
    const ratioByKey = new Map(scores.map((score, i) => [score.key, ratios[i]]));
    visibleCards.forEach((entry) => {
      const score = scoresByKey.get(entry.key);
      if (score)
        upsertCardScore(entry.card, score, ratioByKey.get(entry.key) ?? null);
    });
    markers.forEach((entry) => upsertPinScore(entry.marker, visibleMarkerEls.has(entry.marker) ? scoresByKey.get(entry.key) : undefined));
    if (parsedCards.length + markers.length >= 1) {
      ensureListingSortControl(SORT_STORE_KEY, () => processCards());
      setListingHiddenCount(SORT_STORE_KEY, hiddenKeys.size);
    }
    sortListCards(visibleCards, scoresByKey, ratioByKey, pinnedKeys);
  };
  var sortListCards = (parsedCards, scoresByKey, ratioByKey, pinnedKeys) => {
    if (scoresByKey.size < 2)
      return;
    const mode = readListingSortMode(SORT_STORE_KEY);
    const keyByCard = new Map(parsedCards.map((entry) => [entry.card, entry.key]));
    const cards = Array.from(document.querySelectorAll(LIST_CARD_SELECTOR));
    const sortable = cards.map((card) => {
      const key = keyByCard.get(card);
      const lb = key ? scoresByKey.get(key)?.lb ?? null : null;
      return {
        card,
        value: listingSortValue(lb, key ? ratioByKey.get(key) ?? null : null, mode),
        pinned: key !== undefined && pinnedKeys.has(key)
      };
    });
    applyListingOrder(sortable, LIST_CARD_SELECTOR, mode);
  };
  var observer = observeDomChanges(processCards, {
    root: document.body,
    debounceMs: 250
  });
  var main = () => {
    processCards();
    observer.observe(document.body, { childList: true, subtree: true });
  };
  runWhenReady(main);
  watchLocationChange(() => {
    window.setTimeout(processCards, 250);
  }, { debounceMs: 250 });
})();
