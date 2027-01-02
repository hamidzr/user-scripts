// ==UserScript==
// @name                 Expedia Price & Score
// @author               AZ
// @description          all-in nightly prices, review-count-aware scores, score/value sorting, and a min-reviews filter on Expedia hotel pages
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/expedia.com/expedia-price-score.user.js
// @grant                none
// @license              MIT
// @match                https://www.expedia.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/expedia.com/expedia-price-score.user.js
// @version              0.3.2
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
  var removeListingSortControl = (storeKey) => {
    document.getElementById(`${storeKey}-control`)?.remove();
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

  // src/expedia.com/expedia-price-score.helpers.ts
  var MONEY = String.raw`([^\d\s]{1,4})\s?(\d[\d,]*(?:\.\d{1,2})?)`;
  var NIGHTLY_RE = new RegExp(`${MONEY}\\s+nightly`, "i");
  var TOTAL_RE = new RegExp(`${MONEY}\\s+total`, "i");
  var RATING_RE = /(\d+(?:\.\d+)?)\s+out of 10/i;
  var REVIEWS_RE = /(\d[\d,.]*\s*[kK]?)\s+reviews?/i;
  var toMoney = (match) => {
    if (!match)
      return null;
    const amount = Number.parseFloat(match[2].replace(/,/g, ""));
    return Number.isFinite(amount) ? { currency: match[1], amount } : null;
  };
  var parsePriceSummary = (text) => {
    const total = toMoney(text.match(TOTAL_RE));
    if (!total)
      return null;
    return { nightly: toMoney(text.match(NIGHTLY_RE)), total };
  };
  var DAY_MS = 24 * 60 * 60 * 1000;
  var utcDay = (year, month, day) => {
    const ms = Date.UTC(year, month - 1, day);
    const date = new Date(ms);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? ms : null;
  };
  var parseStayDate = (value) => {
    if (!value)
      return null;
    const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso)
      return utcDay(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (us)
      return utcDay(Number(us[3]), Number(us[1]), Number(us[2]));
    return null;
  };
  var nightsFromParams = (params) => {
    const pairs = [
      ["chkin", "chkout"],
      ["startDate", "endDate"]
    ];
    for (const [inKey, outKey] of pairs) {
      const checkin = parseStayDate(params.get(inKey));
      const checkout = parseStayDate(params.get(outKey));
      if (checkin === null || checkout === null)
        continue;
      const nights = Math.round((checkout - checkin) / DAY_MS);
      if (nights > 0)
        return nights;
    }
    return null;
  };
  var formatMoney = (money) => `${money.currency}${Math.round(money.amount).toLocaleString("en-US")}`;
  var allInNightly = (total, nights) => ({
    currency: total.currency,
    amount: total.amount / nights
  });
  var parseRating = (text) => {
    const rating = text.match(RATING_RE);
    const reviews = text.match(REVIEWS_RE);
    if (!rating || !reviews)
      return null;
    const reviewCount = parseReviewCount(reviews[1].replace(/\s/g, ""));
    const value = Number.parseFloat(rating[1]);
    if (!value || !reviewCount)
      return null;
    return { rating: value, reviewCount };
  };

  // src/expedia.com/expedia-price-score.user.ts
  var STYLE_ID = "exp-price-score-style";
  var ALLIN_CLASS = "exp-allin";
  var PRETAX_CLASS = "exp-pretax";
  var PILL_CLASS = "exp-score-pill";
  var SORT_STORE_KEY = "lb-sort-expedia";
  var sels = {
    card: '[data-stid="lodging-card-responsive"]',
    priceSummary: '[data-stid="product-price-summary"]',
    dateLink: 'a[href*="chkin="]'
  };
  var CSS = `
  .${ALLIN_CLASS} {
    font-size: 1.125rem;
    font-weight: 700;
    color: #1a1a1a;
    white-space: nowrap;
  }

  .${PRETAX_CLASS} {
    color: #6b6b6b !important;
    font-size: 0.8125rem !important;
  }

  .${PRETAX_CLASS}::after {
    content: ' before taxes';
  }

  .${PILL_CLASS} {
    display: inline-flex;
    align-items: center;
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    color: #000;
    font-size: 12px;
    font-weight: 800;
    line-height: 1.4;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    white-space: nowrap;
  }
`;
  var isHotelPage = () => /Hotel-Search|Hotel-Information/.test(window.location.pathname);
  var leaves = (root) => Array.from(root.querySelectorAll("*")).filter((el) => el.children.length === 0);
  var getNights = (summary) => {
    const href = summary.closest(sels.card)?.querySelector(sels.dateLink)?.href;
    if (href) {
      try {
        const nights = nightsFromParams(new URL(href).searchParams);
        if (nights)
          return nights;
      } catch (_e) {}
    }
    return nightsFromParams(new URLSearchParams(window.location.search));
  };
  var summaryText = (summary) => leaves(summary).filter((el) => !el.classList.contains(ALLIN_CLASS)).map((el) => el.textContent ?? "").join(`
`);
  var allInAmount = (summary) => {
    const price = parsePriceSummary(summaryText(summary));
    const nights = getNights(summary);
    return price && nights ? allInNightly(price.total, nights).amount : null;
  };
  var upsertAllIn = (summary) => {
    const price = parsePriceSummary(summaryText(summary));
    const nights = getNights(summary);
    let allInEl = summary.querySelector(`.${ALLIN_CLASS}`);
    if (!price || !nights) {
      allInEl?.remove();
      return;
    }
    const nightlyLeaf = leaves(summary).find((el) => !el.classList.contains(ALLIN_CLASS) && /\bnightly$/i.test(el.textContent?.trim() ?? ""));
    if (nightlyLeaf && !nightlyLeaf.classList.contains(PRETAX_CLASS)) {
      nightlyLeaf.classList.add(PRETAX_CLASS);
    }
    if (!allInEl) {
      allInEl = document.createElement("div");
      allInEl.className = ALLIN_CLASS;
      if (nightlyLeaf)
        nightlyLeaf.insertAdjacentElement("afterend", allInEl);
      else
        summary.prepend(allInEl);
    }
    const perNight = formatMoney(allInNightly(price.total, nights));
    setTextIfChanged(allInEl, `${perNight} per night`);
    const pretax = price.nightly ? ` | ${formatMoney(price.nightly)} nightly before taxes` : "";
    setAttrIfChanged(allInEl, "title", `${formatMoney(price.total)} total with taxes and fees / ${nights} night${nights === 1 ? "" : "s"}${pretax}`);
  };
  var getCardKey = (card) => {
    const href = card.querySelector('a[href*="Hotel-Information"]')?.href ?? "";
    return href.match(/\.h(\d+)\./)?.[1] ?? null;
  };
  var parseCardRating = (card, key) => {
    const ratingLeaf = leaves(card).find((el) => /out of 10/i.test(el.textContent ?? ""));
    const anchor = ratingLeaf?.closest("section") ?? null;
    if (!anchor)
      return null;
    const text = leaves(anchor).filter((el) => !el.classList.contains(PILL_CLASS)).map((el) => el.textContent ?? "").join(`
`);
    const rating = parseRating(text);
    return rating ? { ...rating, key, anchors: [anchor] } : null;
  };
  var cardPrice = (cards) => {
    for (const card of cards) {
      const summary = card.querySelector(sels.priceSummary);
      const amount = summary ? allInAmount(summary) : null;
      if (amount !== null)
        return amount;
    }
    return null;
  };
  var toRating = (lb) => scoreToScale(lb, 1, 10).toFixed(1);
  var priceNote = (ratio) => ratio === null ? "" : ` | all-in price: ${ratio.toFixed(2)}x page median`;
  var upsertScores = () => {
    const cardsByKey = new Map;
    const byKey = new Map;
    document.querySelectorAll(sels.card).forEach((card) => {
      const key = getCardKey(card);
      if (!key)
        return;
      cardsByKey.set(key, [...cardsByKey.get(key) ?? [], card]);
      const entry = parseCardRating(card, key);
      if (!entry)
        return;
      const existing = byKey.get(entry.key);
      if (existing)
        existing.anchors.push(...entry.anchors);
      else
        byKey.set(entry.key, entry);
    });
    const keys = Array.from(cardsByKey.keys());
    const minReviews = readMinReviews(SORT_STORE_KEY);
    const failingKeys = new Set(keys.filter((key) => {
      const entry = byKey.get(key);
      return entry !== undefined && !passesMinReviews(entry.reviewCount, minReviews);
    }));
    applyListingCardVisibility(Array.from(cardsByKey.entries()).flatMap(([key, keyCards]) => keyCards.map((card) => ({ card, hidden: failingKeys.has(key) }))), sels.card);
    const consideredKeys = keys.filter((key) => !failingKeys.has(key));
    const ratios = medianPriceRatios(consideredKeys.map((key) => cardPrice(cardsByKey.get(key) ?? [])));
    const ratioByKey = new Map(consideredKeys.map((key, i) => [key, ratios[i]]));
    const scores = scoreScaledRatingEntries(Array.from(byKey.values()).filter((entry) => !failingKeys.has(entry.key)), 1, 10);
    const lbByKey = new Map(scores.map((score) => [score.key, score.lb]));
    scores.forEach((score) => {
      const title = `${score.rating.toFixed(1)} Expedia rating | ${score.reviewCount.toLocaleString()} reviews | ` + `95% lower bound: ${toRating(score.lb)} | page rank: ${score.rel.toFixed(3)}` + priceNote(ratioByKey.get(score.key) ?? null);
      score.anchors.forEach((anchor) => {
        upsertScorePill(anchor, (pill) => anchor.appendChild(pill), {
          className: PILL_CLASS,
          text: `Score ${toRating(score.lb)}`,
          title,
          rel: score.rel
        });
      });
    });
    if (byKey.size >= 1) {
      ensureListingSortControl(SORT_STORE_KEY, () => processPage());
      setListingHiddenCount(SORT_STORE_KEY, failingKeys.size);
    } else {
      removeListingSortControl(SORT_STORE_KEY);
    }
    if (scores.length < 2)
      return;
    const mode = readListingSortMode(SORT_STORE_KEY);
    const sortable = consideredKeys.flatMap((key) => {
      const value = listingSortValue(lbByKey.get(key) ?? null, ratioByKey.get(key) ?? null, mode);
      return (cardsByKey.get(key) ?? []).map((card) => ({ card, value }));
    });
    applyListingOrder(sortable, sels.card, mode);
  };
  var processPage = () => {
    if (!isHotelPage()) {
      removeListingSortControl(SORT_STORE_KEY);
      return;
    }
    injectCSS(STYLE_ID, CSS);
    ensureMinReviewsStyle();
    document.querySelectorAll(sels.priceSummary).forEach(upsertAllIn);
    upsertScores();
  };
  var observer = observeDomChanges(processPage, { root: document.body, debounceMs: 300 });
  runWhenReady(() => {
    processPage();
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  watchLocationChange(() => window.setTimeout(processPage, 300), { debounceMs: 300 });
})();
