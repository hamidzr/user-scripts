// ==UserScript==
// @name                 GitHub Status Checks
// @author               AZ
// @description          reorder GitHub PR status checks so failures appear first
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/github.com/github.user.js
// @grant                none
// @license              MIT
// @match                https://github.com/*/*/pull/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/github.com/github.user.js
// @version              0.1.5
// ==/UserScript==

'use strict';
(() => {

  // src/lib/dom.ts
  var findAll = (selector) => {
    return Array.from(document.querySelectorAll(selector)).filter((el) => el instanceof HTMLElement);
  };
  var POLL_INTERVAL = 100;
  var DEFAULT_TIMEOUT = 2000;
  var pollUntil = (fn, timeoutMs) => {
    const endTime = Date.now() + timeoutMs;
    return new Promise((resolve, reject) => {
      const check = async () => {
        try {
          const result = await fn();
          if (result !== null && result !== undefined) {
            resolve(result);
          } else if (Date.now() > endTime) {
            reject(new Error("timeout"));
          } else {
            setTimeout(check, POLL_INTERVAL);
          }
        } catch (error) {
          reject(error);
        }
      };
      check();
    });
  };
  var timeoutToNull = async (lookup) => {
    try {
      return await lookup;
    } catch (error) {
      if (error instanceof Error && error.message === "timeout")
        return null;
      throw error;
    }
  };
  var find = async (selector, opts) => {
    const timeout = opts?.timeout ?? DEFAULT_TIMEOUT;
    if (timeout) {
      return timeoutToNull(pollUntil(() => find(selector, { ...opts, timeout: 0 }), timeout));
    }
    if (opts?.text) {
      return findAll(selector).find((el) => el.innerText.includes(opts.text)) ?? null;
    }
    const el = document.querySelector(selector);
    return el instanceof HTMLElement ? el : null;
  };

  // src/lib/poll.ts
  var addInterval = (fn, intervalMs) => {
    const id = setInterval(() => {
      try {
        fn();
      } catch (_e) {}
    }, intervalMs);
    return () => clearInterval(id);
  };

  // src/github.com/github-checks.helpers.ts
  var waitForChecksToSettle = async (countChecks, opts = {}) => {
    const readyCount = opts.readyCount ?? 5;
    const intervalMs = opts.intervalMs ?? 100;
    const maxAttempts = opts.maxAttempts ?? 100;
    for (let attempt = 0;attempt < maxAttempts; attempt++) {
      if (countChecks() > readyCount)
        return;
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
    }
  };

  // src/github.com/github.user.ts
  var sels = {
    statusParent: ".merge-status-list.js-updatable-content-preserve-scroll-position",
    status: ".merge-status-item"
  };
  var STATUS_ORDER = {
    failed: 1,
    "in-progress": 2,
    unknown: 3,
    pending: 4,
    skipped: 5,
    completed: 5.5,
    passed: 6
  };
  var getStatus = (el) => {
    if (el.querySelector(".octicon-check"))
      return "passed";
    if (el.querySelector(".octicon-square-fill"))
      return "completed";
    if (el.querySelector(".octicon-x"))
      return "failed";
    if (el.querySelector(".anim-rotate"))
      return "in-progress";
    if (el.querySelector(".octicon-skip"))
      return "skipped";
    if (el.querySelector(".octicon-dot-fill"))
      return "pending";
    console.warn("failed to identify status:", el);
    return "unknown";
  };
  var reorderStatusChecks = async () => {
    const parent = document.querySelector(sels.statusParent);
    if (!parent)
      return;
    const items = Array.from(parent.children);
    const sorted = [...items].sort((a, b) => STATUS_ORDER[getStatus(a)] - STATUS_ORDER[getStatus(b)]);
    const needsReorder = sorted.some((item, i) => item !== items[i]);
    if (!needsReorder)
      return;
    console.log("reordering statuses");
    for (const item of items)
      parent.removeChild(item);
    for (const item of sorted)
      parent.appendChild(item);
  };
  var main = async () => {
    const parent = await find(sels.statusParent, { timeout: 1e4 });
    if (!parent)
      return;
    await waitForChecksToSettle(() => findAll(sels.statusParent + " " + sels.status).length);
    await reorderStatusChecks();
    addInterval(reorderStatusChecks, 3000);
  };
  main();
})();
