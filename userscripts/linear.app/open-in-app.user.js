// ==UserScript==
// @name                 Linear: open in desktop app
// @author               Zare
// @description          redirect linear.app workspace URLs to the linear:// desktop scheme. opt out with ?web=1 or #web.
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/linear.app/open-in-app.user.js
// @grant                none
// @license              MIT
// @match                https://linear.app/*
// @namespace            https://latentbyte.com/products
// @run-at               document-start
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/linear.app/open-in-app.user.js
// @version              0.1.2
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

  // src/linear.app/open-in-app.user.ts
  var exports_open_in_app_user = {};

  // src/lib/store.ts
  var SESSION_STORAGE_ADAPTER = {
    name: "sessionStorage",
    readText: (key) => sessionStorage.getItem(key),
    writeText: (key, value) => {
      sessionStorage.setItem(key, value);
    }
  };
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

  // src/linear.app/open-in-app.user.ts
  var SKIP_FIRST_SEG = new Set([
    "homepage",
    "method",
    "about",
    "blog",
    "changelog",
    "customers",
    "integrations",
    "pricing",
    "security",
    "contact",
    "careers",
    "now",
    "docs",
    "login",
    "signup",
    "logout",
    "oauth",
    "onboarding",
    "sign-in",
    "sign-up",
    "auth",
    "invite",
    "join",
    "install",
    "download",
    "desktop"
  ]);
  var SESSION_KEY = "linear-open-in-app:redirected";
  var shouldRedirect = (url) => {
    if (url.searchParams.get("web") === "1")
      return false;
    if (url.hash === "#web")
      return false;
    const segs = url.pathname.split("/").filter(Boolean);
    if (segs.length < 2)
      return false;
    if (SKIP_FIRST_SEG.has(segs[0].toLowerCase()))
      return false;
    return true;
  };
  var toAppUrl = (url) => `linear://${url.host}${url.pathname}${url.search}${url.hash}`;
  var url = new URL(window.location.href);
  if (shouldRedirect(url)) {
    const already = readTextStore(SESSION_KEY, "", { adapters: [SESSION_STORAGE_ADAPTER] }) === url.href;
    const marked = already || writeTextStore(SESSION_KEY, url.href, { adapters: [SESSION_STORAGE_ADAPTER] });
    if (marked && !already) {
      const target = toAppUrl(url);
      console.log("[linear-open-in-app] →", target);
      window.location.replace(target);
    }
  }
})();
