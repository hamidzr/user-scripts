// ==UserScript==
// @name                 Zoom link upgrader
// @author               AZ
// @description          swap http Zoom meeting links to zoommtg:// links
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/calendar.google.com/zoom-links.user.js
// @grant                none
// @license              MIT
// @match                https://calendar.google.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/calendar.google.com/zoom-links.user.js
// @version              0.2.3
// ==/UserScript==

'use strict';
(() => {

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

  // src/calendar.google.com/zoom-links.helpers.ts
  var meetingNumberRe = /zoom\.us\/j\/(\d+)/i;
  var unwrapRedirect = (href) => {
    try {
      const { hostname, pathname, searchParams } = new URL(href);
      if (hostname !== "www.google.com" || pathname !== "/url")
        return href;
      return searchParams.get("q") ?? href;
    } catch (_e) {
      return href;
    }
  };
  var readPasscode = (href) => {
    try {
      return new URL(href).searchParams.get("pwd");
    } catch (_e) {
      return null;
    }
  };
  var toZoomAppHref = (href) => {
    const target = unwrapRedirect(href);
    const meetingNumber = meetingNumberRe.exec(target)?.[1];
    if (!meetingNumber)
      return null;
    const app = `zoommtg://zoom.us/join?action=join&confno=${meetingNumber}`;
    const pwd = readPasscode(target);
    return pwd ? `${app}&pwd=${encodeURIComponent(pwd)}` : app;
  };

  // src/calendar.google.com/zoom-links.user.ts
  var sels = {
    zoomLinks: 'a[href*="zoom.us/j/"]'
  };
  var upgradeZoomLinks = () => {
    const zooms = Array.from(document.querySelectorAll(sels.zoomLinks));
    for (const zoomA of zooms) {
      if (zoomA.href.startsWith("zoommtg://"))
        continue;
      const appHref = toZoomAppHref(zoomA.href);
      if (appHref)
        zoomA.href = appHref;
    }
  };
  upgradeZoomLinks();
  var observer = observeDomChanges(upgradeZoomLinks, { debounceMs: 300 });
  observer.observe(document.body, { childList: true, subtree: true });
})();
