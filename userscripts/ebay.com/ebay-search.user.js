// ==UserScript==
// @name                 eBay Search Enhancer
// @author               AZ
// @description          preserve filters on search, add reset button, highlight keywords including negative keywords in red
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/ebay.com/ebay-search.user.js
// @grant                none
// @license              MIT
// @match                https://www.ebay.com/*
// @match                https://www.ebay.com.au/*
// @match                https://www.ebay.co.uk/*
// @match                https://www.ebay.ca/*
// @namespace            https://latentbyte.com/products
// @run-at               document-end
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/ebay.com/ebay-search.user.js
// @version              1.3.7
// ==/UserScript==

'use strict';
(() => {

  // src/lib/dom.ts
  var waitForEl = (selector, timeoutMs = 5000) => {
    return new Promise((resolve, reject) => {
      const el = document.querySelector(selector);
      if (el)
        return resolve(el);
      const endTime = Date.now() + timeoutMs;
      const fail = () => reject(new Error(`waitForEl("${selector}") timed out after ${timeoutMs}ms`));
      const timer = setTimeout(() => {
        observer.disconnect();
        const el = document.querySelector(selector);
        if (el)
          resolve(el);
        else
          fail();
      }, timeoutMs);
      const settle = (found) => {
        clearTimeout(timer);
        observer.disconnect();
        resolve(found);
      };
      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          settle(el);
        } else if (Date.now() > endTime) {
          clearTimeout(timer);
          observer.disconnect();
          fail();
        }
      });
      observer.observe(document.body ?? document.documentElement, { childList: true, subtree: true });
    });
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

  // src/lib/text.ts
  var escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  var escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // src/ebay.com/ebay-search.helpers.ts
  var shouldPreserveSearchFilters = (pathname) => pathname === "/sch/i.html";
  var NEG_OPEN = '<span style="background-color: #ff6b6b; color: white; padding: 2px 4px; border-radius: 2px; font-weight: bold;">';
  var POS_OPEN = '<span style="background-color: #ffeb3b; color: #000; padding: 2px 4px; border-radius: 2px;">';
  var NEW_SEARCH_DROP_PARAMS = ["_pgn", "_skc"];
  var buildNewSearchUrl = (href, query) => {
    const url = new URL(href);
    const params = new URLSearchParams(url.search);
    params.set("_nkw", query);
    NEW_SEARCH_DROP_PARAMS.forEach((key) => params.delete(key));
    return `${url.pathname}?${params.toString()}`;
  };
  var findRanges = (text, keywords) => {
    const ranges = [];
    keywords.forEach((keyword) => {
      if (!keyword)
        return;
      for (const m of text.matchAll(new RegExp(escapeRegExp(keyword), "gi"))) {
        const start = m.index ?? 0;
        ranges.push({ start, end: start + m[0].length });
      }
    });
    ranges.sort((a, b) => a.start - b.start || a.end - b.end);
    const merged = [];
    for (const r of ranges) {
      const last = merged[merged.length - 1];
      if (last && r.start <= last.end)
        last.end = Math.max(last.end, r.end);
      else
        merged.push({ ...r });
    }
    return merged;
  };
  var overlaps = (a, b) => a.start < b.end && b.start < a.end;
  var buildHighlightedHtml = (text, positiveKeywords, negativeKeywords) => {
    const negRanges = findRanges(text, negativeKeywords);
    const posRanges = findRanges(text, positiveKeywords).filter((pos) => !negRanges.some((neg) => overlaps(pos, neg)));
    const ranges = [
      ...negRanges.map((r) => ({ ...r, open: NEG_OPEN })),
      ...posRanges.map((r) => ({ ...r, open: POS_OPEN }))
    ].sort((a, b) => a.start - b.start);
    let html = "";
    let last = 0;
    for (const r of ranges) {
      html += escapeHtml(text.slice(last, r.start));
      html += `${r.open}${escapeHtml(text.slice(r.start, r.end))}</span>`;
      last = r.end;
    }
    return html + escapeHtml(text.slice(last));
  };

  // src/ebay.com/ebay-search.user.ts
  var hasInitialized = false;
  var highlightingApplied = false;
  var init = () => {
    if (hasInitialized)
      return;
    hasInitialized = true;
    console.log("eBay Search Enhancer: Initializing");
    interceptSearchForm();
    addResetSearchButton();
    highlightKeywords();
    watchForDynamicContent();
  };
  var watchForDynamicContent = () => {
    const resultsContainer = document.querySelector(".srp-results");
    if (!resultsContainer)
      return;
    const observer = observeDomChanges(() => {
      if (!highlightingApplied || document.querySelector(".s-card__title .su-styled-text:not([data-highlighted])")) {
        highlightKeywords();
      }
    }, { root: resultsContainer });
    observer.observe(resultsContainer, { childList: true, subtree: true });
  };
  var interceptSearchForm = () => {
    if (!shouldPreserveSearchFilters(window.location.pathname))
      return;
    const searchForm = document.querySelector("#gh-f");
    const searchInput = document.querySelector("#gh-ac");
    if (!searchForm || !searchInput) {
      console.log("eBay Search Enhancer: Could not find search form or input");
      return;
    }
    searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.location.href = buildNewSearchUrl(window.location.href, searchInput.value);
    }, true);
  };
  var addResetSearchButton = () => {
    const searchButton = document.querySelector("#gh-search-btn");
    const searchInput = document.querySelector("#gh-ac");
    if (!searchButton || !searchInput)
      return;
    if (document.querySelector("#reset-search-btn"))
      return;
    const resetButton = document.createElement("button");
    resetButton.id = "reset-search-btn";
    resetButton.type = "button";
    resetButton.textContent = "Reset & Search";
    resetButton.style.cssText = `
    margin-left: 5px;
    padding: 8px 14px;
    background-color: #e74c3c;
    color: white;
    border: none;
    border-radius: 20px;
    cursor: pointer;
    font-size: 14px;
    font-weight: bold;
  `;
    resetButton.addEventListener("click", (e) => {
      e.preventDefault();
      const searchQuery = searchInput.value;
      const domain = window.location.hostname;
      window.location.href = `https://${domain}/sch/i.html?_nkw=${encodeURIComponent(searchQuery)}`;
    });
    searchButton.parentNode?.insertBefore(resetButton, searchButton.nextSibling);
  };
  var highlightKeywords = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const searchQuery = urlParams.get("_nkw");
    if (!searchQuery)
      return;
    const words = searchQuery.split(/\s+/);
    const positiveKeywords = [];
    const negativeKeywords = [];
    words.forEach((word) => {
      if (word.startsWith("-") && word.length > 1) {
        negativeKeywords.push(word.substring(1));
      } else if (word.length > 0) {
        positiveKeywords.push(word);
      }
    });
    const titleSpans = document.querySelectorAll(".s-card__title .su-styled-text");
    let highlightedCount = 0;
    titleSpans.forEach((titleSpan) => {
      if (!titleSpan.textContent || titleSpan.classList.contains("clipped") || titleSpan.hasAttribute("data-highlighted")) {
        return;
      }
      const text = titleSpan.textContent;
      const html = buildHighlightedHtml(text, positiveKeywords, negativeKeywords);
      if (html !== text) {
        titleSpan.innerHTML = html;
        titleSpan.setAttribute("data-highlighted", "true");
        highlightedCount++;
      }
    });
    if (highlightedCount > 0) {
      highlightingApplied = true;
    }
  };
  waitForEl(".srp-results, .s-card__title", 5000).then(init).catch(() => {
    init();
  });
})();
