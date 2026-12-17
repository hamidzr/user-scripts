// ==UserScript==
// @name                 Google Meet - Auto Leave on Empty
// @author               AZ
// @description          detects when participants drop and prompts to leave with a countdown
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/meet.google.com/google-meet-auto-leave.user.js
// @grant                none
// @license              MIT
// @match                https://meet.google.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/meet.google.com/google-meet-auto-leave.user.js
// @version              1.1.3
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

  // src/meet.google.com/google-meet-auto-leave.user.ts
  var exports_google_meet_auto_leave_user = {};

  // src/meet.google.com/google-meet-auto-leave.helpers.ts
  var readParticipantCount = (doc) => {
    const peopleSpan = doc.getElementById("DPUxh-nav9Xe");
    const trayMatch = peopleSpan?.parentElement?.textContent?.trim().match(/People(\d+)/);
    if (trayMatch)
      return { count: parseInt(trayMatch[1], 10), source: "total" };
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (walker.currentNode.textContent?.trim() !== "People")
        continue;
      const gp = walker.currentNode.parentElement?.parentElement;
      const m = gp?.textContent?.trim().match(/People(\d+)/);
      if (m)
        return { count: parseInt(m[1], 10), source: "total" };
    }
    const ids = new Set(Array.from(doc.querySelectorAll("[data-participant-id]")).map((e) => e.dataset.participantId));
    if (ids.size > 0)
      return { count: ids.size, source: "tiles" };
    return null;
  };
  var createDropState = () => ({ baseline: {}, last: {}, pendingSource: null });
  var evaluateDrop = (baseline, prev, count) => {
    if (count <= 1 && baseline !== undefined && baseline > 1) {
      return "You're the only one left in this meeting";
    }
    if (baseline !== undefined && baseline >= 6 && prev !== undefined && prev > 1) {
      const dropped = prev - count;
      const dropPercent = dropped / prev;
      if (dropPercent >= 0.5 && dropped >= 2) {
        return `${dropped} of ${prev} participants just left (${Math.round(dropPercent * 100)}% drop)`;
      }
    }
    return null;
  };
  var stepDropDetector = (state, reading) => {
    if (!reading) {
      state.pendingSource = null;
      return null;
    }
    const { count, source } = reading;
    const reason = source === "total" ? evaluateDrop(state.baseline[source], state.last[source], count) : null;
    if (!reason) {
      state.baseline[source] = Math.max(state.baseline[source] ?? 0, count);
      state.last[source] = count;
      state.pendingSource = null;
      return null;
    }
    if (state.pendingSource === source) {
      state.pendingSource = null;
      return reason;
    }
    state.pendingSource = source;
    return null;
  };

  // src/meet.google.com/google-meet-auto-leave.user.ts
  var TAG = "[Meet Leave Detector]";
  var POLL_INTERVAL = 5000;
  var COUNTDOWN_SECONDS = 3;
  var STABILIZE_DELAY = 15000;
  var dropState = createDropState();
  var alerted = false;
  var monitoring = false;
  var pollTimer = null;
  var countdownTimer = null;
  var stabilizeTimer = null;
  var promptOverlay = null;
  var leaveMeeting = () => {
    const btn = document.querySelector('button[aria-label="Leave call"]');
    if (btn) {
      btn.click();
      console.log(TAG, "clicked Leave call");
    } else {
      console.warn(TAG, "could not find Leave call button");
    }
  };
  var promptLeave = (reason) => {
    if (alerted)
      return;
    alerted = true;
    console.log(TAG, "trigger:", reason);
    let remaining = COUNTDOWN_SECONDS;
    const overlay = document.createElement("div");
    promptOverlay = overlay;
    overlay.id = "meet-leave-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "999999",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "rgba(0,0,0,0.6)",
      fontFamily: "Google Sans, Roboto, Arial, sans-serif"
    });
    const card = document.createElement("div");
    Object.assign(card.style, {
      background: "#202124",
      color: "#e8eaed",
      borderRadius: "12px",
      padding: "28px 36px",
      maxWidth: "400px",
      textAlign: "center",
      boxShadow: "0 8px 32px rgba(0,0,0,0.5)"
    });
    const title = document.createElement("div");
    title.textContent = reason;
    Object.assign(title.style, { fontSize: "16px", marginBottom: "12px", color: "#f28b82" });
    const msg = document.createElement("div");
    msg.id = "meet-leave-msg";
    msg.textContent = `Leaving in ${remaining} seconds...`;
    Object.assign(msg.style, { fontSize: "22px", fontWeight: "500", marginBottom: "20px" });
    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "Stay in meeting";
    Object.assign(cancelBtn.style, {
      padding: "10px 28px",
      fontSize: "14px",
      fontWeight: "500",
      border: "none",
      borderRadius: "6px",
      cursor: "pointer",
      background: "#8ab4f8",
      color: "#202124"
    });
    card.append(title, msg, cancelBtn);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    try {
      const ctx = new AudioContext;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 660;
      gain.gain.value = 0.3;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (_e) {}
    countdownTimer = setInterval(() => {
      remaining--;
      const el = document.getElementById("meet-leave-msg");
      if (el)
        el.textContent = `Leaving in ${remaining} second${remaining !== 1 ? "s" : ""}...`;
      if (remaining <= 0) {
        if (countdownTimer)
          clearInterval(countdownTimer);
        countdownTimer = null;
        promptOverlay = null;
        overlay.remove();
        leaveMeeting();
      }
    }, 1000);
    cancelBtn.addEventListener("click", () => {
      if (countdownTimer)
        clearInterval(countdownTimer);
      countdownTimer = null;
      promptOverlay = null;
      overlay.remove();
      console.log(TAG, "user cancelled leave");
      alerted = false;
      dropState = createDropState();
      stepDropDetector(dropState, readParticipantCount(document));
    });
  };
  var poll = () => {
    if (alerted)
      return;
    const reading = readParticipantCount(document);
    const reason = stepDropDetector(dropState, reading);
    console.log(TAG, reading ? `count=${reading.count} (${reading.source})` : "count unknown", `baseline=${JSON.stringify(dropState.baseline)}`);
    if (reason)
      promptLeave(reason);
  };
  var isInMeeting = () => !!document.querySelector('button[aria-label="Leave call"]');
  var startMonitoring = () => {
    if (monitoring)
      return;
    monitoring = true;
    console.log(TAG, `in meeting, waiting ${STABILIZE_DELAY / 1000}s before monitoring`);
    stabilizeTimer = setTimeout(() => {
      stabilizeTimer = null;
      console.log(TAG, "monitoring started");
      dropState = createDropState();
      stepDropDetector(dropState, readParticipantCount(document));
      pollTimer = setInterval(poll, POLL_INTERVAL);
    }, STABILIZE_DELAY);
  };
  var stopMonitoring = () => {
    if (!monitoring)
      return;
    monitoring = false;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (stabilizeTimer) {
      clearTimeout(stabilizeTimer);
      stabilizeTimer = null;
    }
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    promptOverlay?.remove();
    promptOverlay = null;
    dropState = createDropState();
    alerted = false;
    console.log(TAG, "monitoring stopped");
  };
  var meetObserver = new MutationObserver(() => {
    if (isInMeeting() && !monitoring)
      startMonitoring();
    else if (!isInMeeting() && monitoring)
      stopMonitoring();
  });
  meetObserver.observe(document.body, { childList: true, subtree: true });
  setInterval(() => {
    if (isInMeeting() && !monitoring)
      startMonitoring();
    else if (!isInMeeting() && monitoring)
      stopMonitoring();
  }, 3000);
  if (isInMeeting())
    startMonitoring();
  console.log(TAG, "loaded, waiting to join meeting");
})();
