// ==UserScript==
// @name                 Google Meet - Auto Mute on Join
// @author               AZ
// @description          automatically disables microphone and camera on the Google Meet join screen
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/meet.google.com/google-meet-auto-mute.user.js
// @grant                none
// @license              MIT
// @match                https://meet.google.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/meet.google.com/google-meet-auto-mute.user.js
// @version              1.1.4
// ==/UserScript==

'use strict';
(() => {

  // src/lib/dom.ts
  var POLL_INTERVAL = 100;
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

  // src/meet.google.com/google-meet-auto-mute.user.ts
  var MAX_RUNTIME_MS = 30000;
  var TOGGLE_SEL = 'div[role="button"][data-tooltip], button[aria-label]';
  var NEW_MEETING_DELAY_MS = 500;
  var LABEL_LAG_MS = 3000;
  var IS_MAC = /mac/i.test(navigator.platform);
  var SHORTCUT_DEVICES = { d: "microphone", e: "camera" };
  var DEVICES = ["microphone", "camera"];
  var done = new Map;
  var switchedAt = new WeakMap;
  var clicking = false;
  var runId = 0;
  var lastPath = window.location.pathname;
  var getToggleLabel = (btn) => btn.getAttribute(btn.tagName === "BUTTON" ? "aria-label" : "data-tooltip") ?? "";
  var markDone = (device, btn) => {
    done.set(device, btn);
    switchedAt.set(btn, performance.now());
  };
  var tryMute = () => {
    for (const btn of document.querySelectorAll(TOGGLE_SEL)) {
      const label = getToggleLabel(btn);
      const device = DEVICES.find((d) => !done.has(d) && label.startsWith(`Turn off ${d}`));
      if (!device)
        continue;
      if (performance.now() - (switchedAt.get(btn) ?? -Infinity) < LABEL_LAG_MS)
        continue;
      markDone(device, btn);
      clicking = true;
      btn.click();
      clicking = false;
      console.log(`[Meet Auto-Mute] ${device} muted`);
    }
    return done.size === DEVICES.length ? true : null;
  };
  var getToggleDevice = (btn) => {
    const label = getToggleLabel(btn);
    return DEVICES.find((d) => new RegExp(`^Turn (on|off) ${d}`).test(label)) ?? null;
  };
  var muteOnJoin = () => {
    const id = ++runId;
    done.forEach((btn, device) => {
      if (!btn.isConnected)
        done.delete(device);
    });
    pollUntil(() => id === runId ? tryMute() : true, MAX_RUNTIME_MS).catch(() => console.log("[Meet Auto-Mute] timed out, handled:", [...done.keys()].join(", ") || "none"));
  };
  document.addEventListener("click", (e) => {
    if (clicking)
      return;
    const btn = e.target?.closest?.(TOGGLE_SEL);
    if (!btn)
      return;
    const device = getToggleDevice(btn);
    if (device)
      markDone(device, btn);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.shiftKey || e.altKey || e.metaKey !== IS_MAC || e.ctrlKey === IS_MAC)
      return;
    const device = SHORTCUT_DEVICES[e.key.toLowerCase()];
    if (!device)
      return;
    const toggles = Array.from(document.querySelectorAll(TOGGLE_SEL));
    const btn = toggles.find((el) => getToggleDevice(el) === device);
    if (btn)
      markDone(device, btn);
  }, true);
  muteOnJoin();
  watchLocationChange(() => {
    if (window.location.pathname === lastPath)
      return;
    lastPath = window.location.pathname;
    const id = ++runId;
    done.clear();
    window.setTimeout(() => {
      if (id === runId)
        muteOnJoin();
    }, NEW_MEETING_DELAY_MS);
  });
})();
