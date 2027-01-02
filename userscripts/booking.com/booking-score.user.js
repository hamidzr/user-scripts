// ==UserScript==
// @name                 Booking Listing Score
// @author               AZ
// @description          conservative review-count-aware scores for Booking.com list cards and map pins, with score/value sorting, a min-reviews filter, and an exclude-hostels option
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-score.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/searchresults*
// @namespace            https://latentbyte.com/products
// @run-at               document-body
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-score.user.js
// @version              0.7.0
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
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    max-width: calc(100vw - 32px);
    padding: 6px 10px;
    border: 1px solid rgba(0, 0, 0, 0.15);
    border-radius: 18px;
    background: #fff;
    color: #1a1a1a;
    font: 600 12px/1.2 system-ui, sans-serif;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  }

  .lb-listing-sort label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .lb-listing-sort input[type='checkbox'] {
    margin: 0;
    cursor: pointer;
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
  var readListingToggle = (toggleStoreKey) => readTextStore(toggleStoreKey, "") === "1";
  var createToggle = ({ storeKey, label }, onChange) => {
    const wrapper = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = readListingToggle(storeKey);
    input.addEventListener("change", () => {
      writeTextStore(storeKey, input.checked ? "1" : "");
      onChange();
    });
    wrapper.append(input, label);
    return wrapper;
  };
  var ensureListingSortControl = (storeKey, onChange, toggles = []) => {
    const id = `${storeKey}-control`;
    if (document.getElementById(id))
      return;
    injectCSS(CONTROL_STYLE_ID, CONTROL_CSS);
    const control = document.createElement("div");
    control.id = id;
    control.className = "lb-listing-sort";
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
    const sortLabel = document.createElement("label");
    sortLabel.append("Sort by", select);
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
    const minLabel = document.createElement("label");
    minLabel.append("Min reviews", minInput);
    control.append(sortLabel, minLabel, ...toggles.map((toggle) => createToggle(toggle, onChange)), hiddenCount);
    document.body.appendChild(control);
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
  var spacedText = (el) => {
    if (!el)
      return "";
    const pieces = [];
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE)
        pieces.push(node.textContent ?? "");
      if (node.nodeType !== Node.ELEMENT_NODE || /^(?:SCRIPT|STYLE)$/i.test(node.nodeName))
        return;
      pieces.push(" ");
      node.childNodes.forEach(walk);
      pieces.push(" ");
    };
    walk(el);
    return normalizeWhitespace(pieces.join(""));
  };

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
  var toPoint = (value) => {
    if (!isRecord(value))
      return null;
    const lat = value.latitude ?? value.lat;
    const lng = value.longitude ?? value.lng;
    if (typeof lat !== "number" || typeof lng !== "number")
      return null;
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || lat === 0 && lng === 0)
      return null;
    return { lat, lng };
  };
  var findPoint = (...holders) => {
    for (const holder of holders) {
      for (const value of [holder, holder.coordinates, holder.location, holder.position]) {
        const point = toPoint(value);
        if (point)
          return point;
      }
    }
    return null;
  };
  var parseMarkerProperty = (props) => {
    if (!isRecord(props) || !isRecord(props.data) || props.data.type !== "property")
      return null;
    const info = props.data.data;
    if (!isRecord(info) || typeof info.propertyPageUrl !== "string")
      return null;
    const key = hotelKeyFromUrl(info.propertyPageUrl);
    return key ? { key, title: typeof info.title === "string" ? info.title : "" } : null;
  };
  var parseMarkerProps = (props) => {
    const property = parseMarkerProperty(props);
    if (!property)
      return null;
    const { data } = props;
    const info = data.data;
    const { reviewScore, reviewCount } = info;
    if (typeof reviewScore !== "number" || typeof reviewCount !== "number")
      return null;
    if (!(reviewScore > 0) || !(reviewCount > 0))
      return null;
    return {
      ...property,
      href: info.propertyPageUrl,
      point: findPoint(info, data, props),
      rating: reviewScore,
      reviewCount
    };
  };
  var HOSTEL_TYPE_ID = 203;
  var HOSTEL_NAME_RE = /\bhostels?\b/i;
  var collectAccommodationTypes = (root, types, maxDepth) => {
    const seen = new Set;
    const visit = (value, depth) => {
      if (!isRecord(value) || seen.has(value))
        return;
      if ("$$typeof" in value || "nodeType" in value)
        return;
      seen.add(value);
      const { accommodationTypeId, pageName, location: location2 } = value;
      if (typeof accommodationTypeId === "number" && typeof pageName === "string") {
        const country = isRecord(location2) ? location2.countryCode : null;
        if (typeof country === "string") {
          types.set(`/hotel/${country}/${pageName}`.toLowerCase(), accommodationTypeId);
        }
        return;
      }
      if (depth >= maxDepth)
        return;
      Object.values(value).forEach((child) => visit(child, depth + 1));
    };
    visit(root, 0);
  };
  var isHostel = ({ key, title }, types) => {
    const typeId = types.get(key);
    return typeId === undefined ? HOSTEL_NAME_RE.test(title) : typeId === HOSTEL_TYPE_ID;
  };

  // src/booking.com/booking-cards.ts
  var LIST_CARD_SELECTOR = '[data-testid="property-card"]';
  var MAP_CARD_SELECTOR = '[data-testid="property-list-map-card"]';
  var MARKER_SELECTOR = '[data-testid="custom-price-marker"]';
  var getCardTitle = (card) => {
    const titleEl = card.querySelector('[data-testid="title"], [data-testid="header-title"]');
    return normalizeWhitespace(titleEl?.textContent).replace(/\s*Opens in new window\s*/gi, "").trim();
  };
  var getCardHref = (card) => card.querySelector('a[href*="/hotel/"]')?.href || null;
  var SCORED_RE = /Scored\s+(\d+(?:\.\d+)?).*?(\d[\d,]*)\s+reviews?/i;
  var LABELED_RE = /(\d+(?:\.\d+)?)\s+(?:Wonderful|Very Good|Good|Excellent|Pleasant|Review score).*?(\d[\d,]*)\s+reviews?/i;
  var getReviewText = (card) => normalizeWhitespace(card.querySelector('[data-testid="review-score"]')?.textContent);
  var parseRatingText = (text) => {
    const match = text.match(SCORED_RE) ?? text.match(LABELED_RE);
    if (!match)
      return { rating: 0, reviewCount: 0 };
    return {
      rating: Number.parseFloat(match[1]),
      reviewCount: parseReviewCount(match[2])
    };
  };
  var extractRatingData = (card) => parseRatingText(normalizeWhitespace(`${getReviewText(card)} ${card.innerText}`));
  var readShownRating = (card) => {
    const { rating, reviewCount } = parseRatingText(spacedText(card.querySelector('[data-testid="review-score"]')));
    if (!(rating > 0 && rating <= 10) || !(reviewCount > 0)) {
      return { rating: null, reviewCount: null };
    }
    return { rating, reviewCount };
  };
  var getPriceEls = (card) => ({
    rateArea: card.querySelector('[data-testid="availability-rate-wrapper"]') ?? card.querySelector('[data-testid="availability-container"]') ?? card,
    priceEl: card.querySelector('[data-testid="price-and-discounted-price"]')
  });
  var getPriceTexts = (card) => {
    const { rateArea, priceEl } = getPriceEls(card);
    return {
      rateText: normalizeWhitespace(rateArea.innerText || rateArea.textContent),
      priceText: normalizeWhitespace(priceEl?.textContent)
    };
  };
  var getSpacedPriceTexts = (card) => {
    const { rateArea, priceEl } = getPriceEls(card);
    return { rateText: spacedText(rateArea), priceText: spacedText(priceEl) };
  };
  var getStayLengthText = (card) => spacedText(card.querySelector('[data-testid="price-for-x-nights"]'));
  var getUnitText = (card) => spacedText(card.querySelector('[data-testid="recommended-units"]'));
  var FIBER_DEPTH = 10;
  var readFiberProps = (el) => {
    const fiberKey = Object.keys(el).find((key) => key.startsWith("__reactFiber$"));
    if (!fiberKey)
      return [];
    let fiber = el[fiberKey];
    const props = [];
    for (let depth = 0;fiber && depth < FIBER_DEPTH; depth += 1) {
      props.push(fiber.memoizedProps);
      fiber = fiber.return ?? null;
    }
    return props;
  };
  var readMarkerProps = (marker) => {
    for (const props of readFiberProps(marker)) {
      const parsed = parseMarkerProps(props);
      if (parsed)
        return parsed;
    }
    return null;
  };

  // src/lib/stay-listing.ts
  var STAY_KINDS = ["hotel", "entire-place", "private-room", "hostel-bed"];
  var assertLimits = (limits) => {
    const { minReviews, minRating, maxNightly } = limits;
    if (!Number.isInteger(minReviews ?? 0) || (minReviews ?? 0) < 0) {
      throw new Error("stay limits: minReviews must be a whole number from 0");
    }
    if (!Number.isFinite(minRating ?? 0) || (minRating ?? 0) < 0 || (minRating ?? 0) > 10) {
      throw new Error("stay limits: minRating must be from 0 to 10");
    }
    if (!Number.isFinite(maxNightly ?? 1) || (maxNightly ?? 1) <= 0) {
      throw new Error("stay limits: maxNightly must be above 0");
    }
    const kinds = limits.lodgingKinds ?? [];
    if (!Array.isArray(kinds) || kinds.some((kind) => !STAY_KINDS.includes(kind))) {
      throw new Error(`stay limits: lodgingKinds must be a list of ${STAY_KINDS.join(", ")}`);
    }
    if ((maxNightly ?? null) !== null && !/^[A-Z]{3}$/.test(limits.currency ?? "")) {
      throw new Error("stay limits: maxNightly needs an ISO 4217 currency");
    }
  };
  var cents = (amount) => Math.round(amount * 100);
  var isWithinNightly = (price, maxNightly, currency) => {
    if (!price || price.currency !== currency)
      return null;
    if (price.basis === "night")
      return cents(price.amount) <= cents(maxNightly);
    if (price.basis === "stay" && price.nights) {
      return cents(price.amount) <= cents(maxNightly * price.nights);
    }
    return null;
  };
  var checkStayLimits = (listing, limits) => {
    const check = { failed: [], unknown: [] };
    const add = (name, pass) => {
      if (pass === null)
        check.unknown.push(name);
      else if (!pass)
        check.failed.push(name);
    };
    const { minReviews, minRating, lodgingKinds, maxNightly, currency } = limits;
    if (minReviews) {
      add("minReviews", listing.reviewCount === null ? null : listing.reviewCount >= minReviews);
    }
    if (minRating)
      add("minRating", listing.rating === null ? null : listing.rating >= minRating);
    if (lodgingKinds?.length) {
      add("lodgingKinds", listing.kind === null ? null : lodgingKinds.includes(listing.kind));
    }
    if (maxNightly !== null && maxNightly !== undefined && currency) {
      add("maxNightly", isWithinNightly(listing.price, maxNightly, currency));
    }
    return check;
  };
  var filterStayListings = (listings, limits) => {
    assertLimits(limits);
    const result = { passed: [], unsure: [], rejected: [] };
    listings.forEach((listing) => {
      const { failed, unknown } = checkStayLimits(listing, limits);
      if (failed.length)
        result.rejected.push({ listing, failed });
      else if (unknown.length)
        result.unsure.push({ listing, unknown });
      else
        result.passed.push(listing);
    });
    return result;
  };
  var STAY_LISTINGS_KEY = "__lbStayListings__";
  var STAY_FILTER_KEY = "__lbFilterStays__";
  var STAY_LISTINGS_EVENT = "lb-stay-listings-changed";
  var publishPageValue = (key, eventName, read) => {
    Object.defineProperty(window, key, { configurable: true, enumerable: false, get: read });
    let last = null;
    return () => {
      const next = JSON.stringify(read());
      if (next === last)
        return;
      last = next;
      document.dispatchEvent(new Event(eventName));
    };
  };

  // src/booking.com/booking-stay.helpers.ts
  var AMOUNT = String.raw`([A-Z]{0,3}[$£€¥₹]|(?:${CURRENCY_CODES})(?=\s))\s*(\d[\d,]*(?:\.\d{1,2})?)`;
  var PLAIN_AMOUNT_RE = /^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d{1,2})?$/;
  var SYMBOL_CODES = {
    "€": "EUR",
    "£": "GBP",
    "₹": "INR",
    "US$": "USD",
    "CA$": "CAD",
    "C$": "CAD",
    "AU$": "AUD",
    "A$": "AUD",
    "NZ$": "NZD",
    "HK$": "HKD",
    "S$": "SGD",
    "NT$": "TWD",
    "MX$": "MXN",
    "R$": "BRL",
    "CN¥": "CNY",
    "JP¥": "JPY"
  };
  var SHARED_SYMBOLS = {
    "$": ["USD", "CAD", "AUD", "NZD", "SGD", "HKD", "TWD", "MXN"],
    "¥": ["JPY", "CNY"]
  };
  var toCurrencyCode = (text, pageCurrency) => {
    if (/^[A-Z]{3}$/.test(text))
      return text;
    if (Object.hasOwn(SYMBOL_CODES, text))
      return SYMBOL_CODES[text];
    if (!pageCurrency || !Object.hasOwn(SHARED_SYMBOLS, text))
      return null;
    return SHARED_SYMBOLS[text].includes(pageCurrency) ? pageCurrency : null;
  };
  var parseStayNights = (label) => {
    const match = label.match(/\b(\d+)\s+(night|week)s?\b(?:(?:,|\s+and)?\s+(\d+)\s+nights?\b)?/i);
    if (!match)
      return null;
    const count = Number(match[1]) * (match[2].toLowerCase() === "week" ? 7 : 1);
    return count + Number(match[3] ?? 0) || null;
  };
  var PER_NIGHT = String.raw`(?:per|a|\/)\s*night`;
  var PER_NIGHT_RE = new RegExp(String.raw`\bnightly\b|\b(?:per|a)\s+night\b|\/\s*night\b`, "i");
  var PER_NIGHT_NEXT_RE = new RegExp(String.raw`^[\s.]*${PER_NIGHT}\b`, "i");
  var NIGHTLY_AMOUNT_RE = new RegExp(String.raw`${AMOUNT}[\s.]*${PER_NIGHT}\b`, "gi");
  var LENGTH_LABEL_RE = /\b\d+\s+(?:night|week)s?\b[^.]{0,20}?,\s*\d+\s+(?:adult|guest|person|people)/i;
  var parseStayPrice = ({ rateText, priceText, lengthText }, pageCurrency) => {
    const current = new RegExp(String.raw`Current price\s*${AMOUNT}`, "i").exec(rateText);
    const match = current ?? Array.from(priceText.matchAll(new RegExp(AMOUNT, "g"))).at(-1);
    if (!match)
      return null;
    const source = current ? rateText : priceText;
    const after = source.slice(match.index + match[0].length);
    const digits = match[2].replace(/,$/, "");
    if (!PLAIN_AMOUNT_RE.test(digits) || /^(?:[.,'\u2019]?\d|\s\d{3}(?!\d))/.test(after))
      return null;
    const nights = parseStayNights(lengthText || (rateText.match(LENGTH_LABEL_RE)?.[0] ?? ""));
    const saysNight = PER_NIGHT_RE.test(`${rateText} ${priceText}`);
    let basis = null;
    if (PER_NIGHT_NEXT_RE.test(after))
      basis = "night";
    else if (saysNight) {
      const isNightly = Array.from(rateText.matchAll(NIGHTLY_AMOUNT_RE)).some(([, symbol, amount]) => symbol === match[1] && amount === match[2]);
      basis = nights === null && isNightly ? "night" : null;
    } else if (nights !== null)
      basis = "stay";
    return {
      amount: Number.parseFloat(digits.replace(/,/g, "")),
      currency: toCurrencyCode(match[1], pageCurrency),
      currencyText: match[1],
      basis,
      nights
    };
  };
  var parseStayKind = (text) => {
    if (/\bEntire\b/.test(text))
      return "entire-place";
    if (/\bbed in (?:a )?\d+-bed\b|\bdorm(?:itory)?\b/i.test(text))
      return "hostel-bed";
    if (/\bprivate room\b/i.test(text))
      return "private-room";
    if (/\bhotel room\b|^hotel$/i.test(text))
      return "hotel";
    return null;
  };
  var STAY_PARAMS = {
    checkin: /^\d{4}-\d{2}-\d{2}$/,
    checkout: /^\d{4}-\d{2}-\d{2}$/,
    group_adults: /^\d{1,2}$/,
    group_children: /^\d{1,2}$/,
    age: /^\d{1,2}$/,
    no_rooms: /^\d{1,2}$/
  };
  var cleanHotelUrl = (href) => {
    try {
      const { pathname, searchParams } = new URL(href, "https://www.booking.com");
      if (!pathname.startsWith("/hotel/"))
        return null;
      const url = new URL(pathname, "https://www.booking.com");
      Object.entries(STAY_PARAMS).forEach(([name, valid]) => {
        searchParams.getAll(name).forEach((value) => {
          if (valid.test(value))
            url.searchParams.append(name, value);
        });
      });
      return url.href;
    } catch (_e) {
      return null;
    }
  };
  var dayMs = (value) => {
    if (!value || !STAY_PARAMS.checkin.test(value))
      return null;
    const ms = Date.parse(`${value}T00:00:00Z`);
    return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value ? null : ms;
  };
  var getStayDates = (href) => {
    const params = new URL(href).searchParams;
    const from = dayMs(params.get("checkin"));
    const to = dayMs(params.get("checkout"));
    return {
      checkin: from === null ? null : params.get("checkin"),
      checkout: to === null ? null : params.get("checkout"),
      nights: from !== null && to !== null && to > from ? Math.round((to - from) / 86400000) : null
    };
  };
  var COMPARED_STAY_PARAMS = [
    "checkin",
    "checkout",
    "group_adults",
    "group_children",
    "age",
    "no_rooms"
  ];
  var PARAM_DEFAULTS = {
    group_adults: "2",
    group_children: "0",
    no_rooms: "1"
  };
  var paramsOf = (href) => {
    try {
      return new URL(href, "https://www.booking.com").searchParams;
    } catch (_e) {
      return null;
    }
  };
  var stayValue = (params, name) => params.getAll(name).filter(Boolean).sort().join() || null;
  var normalizeFilters = (value) => (value ?? "").split(";").filter(Boolean).sort().join(";");
  var placeParts = (value) => (value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(",").map((part) => part.trim()).filter(Boolean);
  var isSamePlace = (a, b) => {
    const [idA, idB] = [a.get("dest_id"), b.get("dest_id")];
    if (idA && idB)
      return idA === idB;
    const [short, long] = [a, b].map((params) => placeParts(params.get("ss"))).sort((x, y) => x.length - y.length);
    if (!short.length)
      return !long.length && !idA && !idB;
    return short[0] === long[0] && short.every((part) => long.includes(part));
  };
  var changedSearchParams = (prevHref, nextHref) => {
    const prev = paramsOf(prevHref);
    const next = paramsOf(nextHref);
    if (!prev || !next)
      return [];
    const changed = COMPARED_STAY_PARAMS.filter((name) => {
      const [a, b] = [prev, next].map((p) => stayValue(p, name) ?? PARAM_DEFAULTS[name] ?? null);
      return a !== null && a !== b;
    });
    if (!isSamePlace(prev, next))
      changed.push("place");
    if (normalizeFilters(prev.get("nflt")) !== normalizeFilters(next.get("nflt"))) {
      changed.push("nflt");
    }
    return changed;
  };
  var isForOtherStay = (linkHref, pageHref) => {
    const link = paramsOf(linkHref);
    const page = paramsOf(pageHref);
    if (!link || !page)
      return false;
    return COMPARED_STAY_PARAMS.some((name) => {
      if (!page.getAll(name).every((value) => STAY_PARAMS[name].test(value)))
        return false;
      const [a, b] = [stayValue(link, name), stayValue(page, name)];
      return a !== null && b !== null && a !== b;
    });
  };
  var gainsPlaceId = (prevHref, nextHref) => !paramsOf(prevHref)?.get("dest_id") && Boolean(paramsOf(nextHref)?.get("dest_id"));
  var isForOtherPlace = (linkHref, pageHref) => {
    const [a, b] = [linkHref, pageHref].map((href) => paramsOf(href)?.get("dest_id"));
    return Boolean(a && b && a !== b);
  };
  var linkMatchesSearch = (linkHref, pageHref, names) => {
    const link = paramsOf(linkHref);
    const page = paramsOf(pageHref);
    if (!link || !page)
      return null;
    const valuesOf = (name) => {
      if (name === "place")
        return [link.get("dest_id"), page.get("dest_id")];
      if (name === "nflt") {
        const own = link.get("nflt");
        return [own === null ? null : normalizeFilters(own), normalizeFilters(page.get("nflt"))];
      }
      return [stayValue(link, name), stayValue(page, name) ?? PARAM_DEFAULTS[name] ?? null];
    };
    let known = true;
    for (const name of names) {
      const [a, b] = valuesOf(name);
      if (a === null || name === "place" && b === null)
        known = false;
      else if (a !== b)
        return false;
    }
    return known ? true : null;
  };

  // src/booking.com/booking-stay-listings.ts
  var readPageCurrency = () => {
    const shown = normalizeWhitespace(document.querySelector('[data-testid="header-currency-picker-trigger"]')?.textContent).match(/\b[A-Z]{3}\b/)?.[0];
    return shown ?? new URLSearchParams(location.search).get("selected_currency");
  };
  var readCard = (el, pageCurrency) => {
    const href = getCardHref(el);
    const id = href && hotelKeyFromUrl(href);
    const url = href && cleanHotelUrl(href);
    if (!href || !id || !url)
      return null;
    const texts = { ...getSpacedPriceTexts(el), lengthText: getStayLengthText(el) };
    return {
      el,
      href,
      listing: {
        site: "booking",
        id,
        name: getCardTitle(el) || null,
        url,
        price: parseStayPrice(texts, pageCurrency),
        ...readShownRating(el),
        point: null,
        kind: parseStayKind(getUnitText(el))
      }
    };
  };
  var readMarker = (el) => {
    const props = readMarkerProps(el);
    const url = props && cleanHotelUrl(props.href);
    if (!props || !url)
      return null;
    return {
      el,
      href: props.href,
      listing: {
        site: "booking",
        id: props.key,
        name: props.title || null,
        url,
        price: null,
        rating: props.rating,
        reviewCount: props.reviewCount,
        point: props.point,
        kind: null
      }
    };
  };
  var all = (sel) => Array.from(document.querySelectorAll(sel));
  var isResultsPage = () => location.pathname.startsWith("/searchresults");
  var readResults = () => {
    const currency = readPageCurrency();
    return [
      ...[...all(LIST_CARD_SELECTOR), ...all(MAP_CARD_SELECTOR)].map((el) => readCard(el, currency)),
      ...all(MARKER_SELECTOR).map(readMarker)
    ].filter((result) => result !== null);
  };
  var readLinks = () => new Map([
    ...all(`${LIST_CARD_SELECTOR}, ${MAP_CARD_SELECTOR}`).map((el) => [el, getCardHref(el) ?? ""]),
    ...all(MARKER_SELECTOR).map((el) => [el, readMarkerProps(el)?.href ?? ""])
  ]);
  var mergeListings = (listings) => {
    const byId = new Map;
    listings.forEach((listing) => {
      const first = byId.get(listing.id);
      if (!first) {
        byId.set(listing.id, listing);
        return;
      }
      first.name ??= listing.name;
      first.price ??= listing.price;
      first.point ??= listing.point;
      first.kind ??= listing.kind;
      if (first.rating === null) {
        first.rating = listing.rating;
        first.reviewCount = listing.reviewCount;
      }
    });
    return Array.from(byId.values());
  };
  var startStayListings = () => {
    let lastHref = location.href;
    const changedInPlace = new Set;
    let gainedPlaceId = false;
    let heldLinks = new Map;
    const noteSearchChange = () => {
      if (location.href === lastHref)
        return false;
      const changed = isResultsPage() ? changedSearchParams(lastHref, location.href) : [];
      const gained = isResultsPage() && gainsPlaceId(lastHref, location.href);
      gainedPlaceId ||= gained;
      if (isResultsPage())
        lastHref = location.href;
      if (!changed.length)
        return gained;
      changed.forEach((name) => changedInPlace.add(name));
      heldLinks = readLinks();
      return true;
    };
    const isCurrent = ({ el, href, listing }, nights) => {
      if (isForOtherStay(href, location.href))
        return false;
      if (gainedPlaceId && isForOtherPlace(href, location.href))
        return false;
      const pricedNights = listing.price?.nights ?? null;
      if (nights !== null && pricedNights !== null && pricedNights !== nights)
        return false;
      if (!changedInPlace.size)
        return true;
      return linkMatchesSearch(href, location.href, changedInPlace) ?? heldLinks.get(el) !== href;
    };
    const read = () => {
      noteSearchChange();
      const dates = getStayDates(location.href);
      const results = isResultsPage() ? readResults() : [];
      const current = results.filter((result) => isCurrent(result, dates.nights));
      const listings = mergeListings(current.map(({ listing }) => listing));
      const byId = new Map(listings.map((listing) => [listing.id, listing]));
      const held = results.filter(({ listing }) => {
        const shown = byId.get(listing.id);
        return !shown || listing.price !== null && shown.price === null;
      });
      return {
        version: 1,
        site: "booking",
        ...dates,
        listings,
        heldBack: new Set(held.map(({ listing }) => listing.id)).size
      };
    };
    const announce = publishPageValue(STAY_LISTINGS_KEY, STAY_LISTINGS_EVENT, read);
    window[STAY_FILTER_KEY] = (limits) => filterStayListings(read().listings, limits);
    const publish = () => {
      try {
        announce();
      } catch (error) {
        console.warn("[booking-score] could not publish listings", error);
      }
    };
    watchLocationChange(() => {
      if (noteSearchChange() || !isResultsPage())
        publish();
    });
    return publish;
  };

  // src/booking.com/booking-score.user.ts
  var STYLE_ID = "booking-score-style";
  var CARD_SELECTOR = `${LIST_CARD_SELECTOR}, ${MAP_CARD_SELECTOR}`;
  var SORT_STORE_KEY = "lb-sort-booking";
  var EXCLUDE_HOSTELS_STORE_KEY = `${SORT_STORE_KEY}-exclude-hostels`;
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
  var getCardKey = (card, title, priceTotal) => {
    const href = getCardHref(card);
    return href && hotelKeyFromUrl(href) || `${title.toLowerCase()}|${priceTotal ?? ""}`;
  };
  var parsePriceTotal = (card) => {
    const { rateText, priceText } = getPriceTexts(card);
    return parseStayTotal(rateText, priceText);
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
  var parseMarkers = () => {
    const properties = [];
    const rated = [];
    document.querySelectorAll(MARKER_SELECTOR).forEach((marker) => {
      const props = readFiberProps(marker).find((entry) => parseMarkerProperty(entry) !== null);
      const property = parseMarkerProperty(props);
      if (!property)
        return;
      properties.push({ ...property, marker });
      const rating = parseMarkerProps(props);
      if (rating)
        rated.push({ ...rating, marker });
    });
    return { properties, rated };
  };
  var APOLLO_STORE_SELECTOR = 'script[data-capla-store-data="apollo"]';
  var STORE_DEPTH = 12;
  var PROPS_DEPTH = 5;
  var accommodationTypes = new Map;
  var readStores = new WeakSet;
  var readCardKeys = new WeakMap;
  var learnAccommodationTypes = (cards) => {
    document.querySelectorAll(APOLLO_STORE_SELECTOR).forEach((script) => {
      if (readStores.has(script))
        return;
      try {
        collectAccommodationTypes(JSON.parse(script.textContent ?? ""), accommodationTypes, STORE_DEPTH);
        readStores.add(script);
      } catch (_e) {}
    });
    cards.forEach(({ key }, card) => {
      if (accommodationTypes.has(key) || readCardKeys.get(card) === key)
        return;
      const props = readFiberProps(card);
      if (!props.length)
        return;
      readCardKeys.set(card, key);
      for (const entry of props) {
        collectAccommodationTypes(entry, accommodationTypes, PROPS_DEPTH);
        if (accommodationTypes.has(key))
          return;
      }
    });
  };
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
  var publishListings = startStayListings();
  var processCards = () => {
    publishListings();
    injectCSS(STYLE_ID, CSS);
    ensureMinReviewsStyle();
    const cards = Array.from(document.querySelectorAll(CARD_SELECTOR));
    const parsedCards = cards.map(parseCard).filter((entry) => entry !== null);
    const { properties: markerProperties, rated: markers } = parseMarkers();
    const cardProperties = new Map(cards.map((card) => {
      const title = getCardTitle(card);
      return [card, { key: getCardKey(card, title, parsePriceTotal(card)), title }];
    }));
    const pinnedKeys = findExactMatchKeys(Array.from(cardProperties, ([card, { key }]) => ({
      el: card,
      key,
      isListCard: card.matches(LIST_CARD_SELECTOR)
    })), document.querySelector(EXACT_MATCH_BANNER_SELECTOR));
    const minReviews = readMinReviews(SORT_STORE_KEY);
    const excludeHostels = readListingToggle(EXCLUDE_HOSTELS_STORE_KEY);
    if (excludeHostels)
      learnAccommodationTypes(cardProperties);
    const hiddenKeys = new Set;
    if (excludeHostels) {
      [...cardProperties.values(), ...markerProperties].forEach((property) => {
        if (!pinnedKeys.has(property.key) && isHostel(property, accommodationTypes)) {
          hiddenKeys.add(property.key);
        }
      });
    }
    [...parsedCards, ...markers].forEach(({ key, reviewCount }) => {
      if (!pinnedKeys.has(key) && !passesMinReviews(reviewCount, minReviews))
        hiddenKeys.add(key);
    });
    const isVisible = ({ key }) => !hiddenKeys.has(key);
    const visibleCards = parsedCards.filter(isVisible);
    const isHiddenCard = (card) => hiddenKeys.has(cardProperties.get(card)?.key ?? "");
    applyListingCardVisibility(cards.filter((card) => card.matches(LIST_CARD_SELECTOR)).map((card) => ({ card, hidden: isHiddenCard(card) })), LIST_CARD_SELECTOR);
    cards.filter((card) => card.matches(MAP_CARD_SELECTOR)).forEach((card) => setMinReviewsHidden(card, isHiddenCard(card)));
    const visibleMarkers = markers.filter(isVisible);
    const visibleMarkerEls = new Set(visibleMarkers.map((entry) => entry.marker));
    const hiddenMarkerEls = new Set(markerProperties.filter((entry) => !isVisible(entry)).map((entry) => entry.marker));
    document.querySelectorAll(MARKER_SELECTOR).forEach((marker) => {
      setMinReviewsHidden(marker, hiddenMarkerEls.has(marker));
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
    if (parsedCards.length + markers.length + hiddenKeys.size >= 1) {
      ensureListingSortControl(SORT_STORE_KEY, () => processCards(), [
        { storeKey: EXCLUDE_HOSTELS_STORE_KEY, label: "Exclude hostels" }
      ]);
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
