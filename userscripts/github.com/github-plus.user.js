// ==UserScript==
// @name                 GitHub PullRequests Plus
// @author               AZ
// @description          display diff stats next to each pull request in the list view
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/github.com/github-plus.user.js
// @grant                none
// @license              MIT
// @match                https://github.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/github.com/github-plus.user.js
// @version              0.4.6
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

  // src/lib/text.ts
  var escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

  // src/github.com/github-plus.user.ts
  var STYLE_ID = "gh-plus-styles";
  var CSS = `
  .gh-plus-diffstat {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: 6px;
    font-size: 12px;
    font-weight: 600;
    vertical-align: middle;
  }
  .gh-plus-additions { color: var(--fgColor-success, #1a7f37); }
  .gh-plus-deletions { color: var(--fgColor-danger, #d1242f); }
`;
  var BADGE_CLASS = "gh-plus-diffstat";
  var PR_LIST_PATH = /^\/[^/]+\/[^/]+\/pulls(\/|$)/;
  var STATS_MAX_AGE_MS = 5 * 60000;
  var sels = {
    prLinks: 'a[data-testid="listitem-title-link"][href*="/pull/"], ' + 'div.js-issue-row a[href*="/pull/"].js-navigation-open'
  };
  var fetchDiffStats = async (prUrl) => {
    const url = `${prUrl}/page_data/diffstat`;
    const resp = await fetch(url, {
      headers: { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" }
    });
    if (!resp.ok)
      throw new Error(`failed to fetch ${url}: ${resp.status}`);
    const { diffstat } = await resp.json();
    return { additions: diffstat.linesAdded, deletions: diffstat.linesDeleted };
  };
  var recentStats = new Map;
  var getDiffStats = (prUrl) => {
    const recent = recentStats.get(prUrl);
    if (recent && Date.now() - recent.at < STATS_MAX_AGE_MS)
      return recent.stats;
    const stats = fetchDiffStats(prUrl);
    recentStats.set(prUrl, { at: Date.now(), stats });
    stats.catch(() => recentStats.delete(prUrl));
    return stats;
  };
  var formatNum = (n) => escapeHtml(n.toLocaleString());
  var createBadge = (prUrl, { additions, deletions }) => {
    const badge = document.createElement("span");
    badge.className = BADGE_CLASS;
    badge.dataset.pr = prUrl;
    badge.innerHTML = `<span class="gh-plus-additions">+${formatNum(additions)}</span>` + `<span class="gh-plus-deletions">-${formatNum(deletions)}</span>`;
    return badge;
  };
  var handled = new WeakMap;
  var setupPrPage = () => {
    document.querySelectorAll(sels.prLinks).forEach((a) => {
      const prUrl = a.href;
      if (handled.get(a) === prUrl)
        return;
      handled.set(a, prUrl);
      const badge = a.querySelector(`.${BADGE_CLASS}`);
      if (badge?.dataset.pr === prUrl)
        return;
      badge?.remove();
      getDiffStats(prUrl).then((stats) => {
        if (a.href !== prUrl)
          return;
        a.querySelector(`.${BADGE_CLASS}`)?.remove();
        a.append(createBadge(prUrl, stats));
      }).catch(console.error);
    });
  };
  var listObserver = observeDomChanges(setupPrPage, {
    debounceMs: 300,
    observerInit: { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] }
  });
  var syncPage = () => {
    if (!PR_LIST_PATH.test(window.location.pathname)) {
      listObserver.disconnect();
      return;
    }
    injectCSS(STYLE_ID, CSS);
    setupPrPage();
    listObserver.observe(document.documentElement);
  };
  watchLocationChange(syncPage);
  syncPage();
})();
