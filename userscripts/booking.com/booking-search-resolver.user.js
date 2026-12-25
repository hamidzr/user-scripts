// ==UserScript==
// @name                 Booking Search Resolver
// @author               AZ
// @description          resolve free-text Booking.com search links (ss without dest_id) to a destination so they keep their dates and find the property
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-search-resolver.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/searchresults*
// @match                https://hotels.lbyte.app/*
// @match                https://utils.lbyte.app/hotel-launcher/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-search-resolver.user.js
// @version              0.1.2
// ==/UserScript==

'use strict';
(() => {

  // src/lib/addon-presence.ts
  var LAUNCHER_PAGES = [
    { hostname: "hotels.lbyte.app", path: "/" },
    { hostname: "utils.lbyte.app", path: "/hotel-launcher/" }
  ];
  var ADDONS_ATTR = "data-lb-addons";
  var CHANGED_EVENT = "lb-addons-changed";
  var isHotelLauncherPage = (loc) => LAUNCHER_PAGES.some(({ hostname, path }) => loc.hostname === hostname && loc.pathname.startsWith(path));
  var announceAddon = (id, doc = document) => {
    const root = doc.documentElement;
    const current = root.getAttribute(ADDONS_ATTR) ?? "";
    const tokens = current.split(/\s+/).filter(Boolean);
    if (!tokens.includes(id)) {
      tokens.push(id);
      root.setAttribute(ADDONS_ATTR, tokens.join(" "));
    }
    doc.dispatchEvent(new Event(CHANGED_EVENT));
  };
  var announceOnHotelLauncher = (id, loc = location, doc = document) => {
    if (!isHotelLauncherPage(loc))
      return false;
    announceAddon(id, doc);
    return true;
  };

  // src/lib/page-lifecycle.ts
  var runWhenReady = (fn) => {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  };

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

  // src/booking.com/booking-search-resolver.helpers.ts
  var AUTOCOMPLETE_HASH = "21e856443a580abf17fb112ee21c6347a4c85ec245a03a0d6692fda5479ac248";
  var unresolvedQuery = (href) => {
    const params = new URL(href).searchParams;
    if (params.get("dest_id"))
      return null;
    if (params.get("latitude") && params.get("longitude"))
      return null;
    const ss = params.get("ss")?.trim() ?? "";
    return ss || null;
  };
  var readCsrfToken = (root) => {
    for (const el of root.querySelectorAll("script[data-capla-application-context]")) {
      const token = /"csrfToken":"([^"\\]+)"/.exec(el.textContent ?? "")?.[1];
      if (token)
        return token;
    }
    return "";
  };
  var buildAutocompleteBody = (query) => JSON.stringify({
    operationName: "AutoComplete",
    variables: { input: { prefixQuery: query, nbSuggestions: 5 } },
    extensions: { persistedQuery: { version: 1, sha256Hash: AUTOCOMPLETE_HASH } }
  });
  var pickDestination = (json) => {
    const results = json?.data?.autoCompleteSuggestions?.results;
    if (!Array.isArray(results))
      return null;
    for (const result of results) {
      const destId = result?.destination?.destId;
      const destType = result?.destination?.destType;
      if (typeof destId !== "string" || !destId || typeof destType !== "string" || !destType) {
        continue;
      }
      const label = result.displayInfo?.label;
      return {
        destId,
        destType: destType.toLowerCase(),
        label: typeof label === "string" ? label : ""
      };
    }
    return null;
  };
  var withDestination = (href, dest) => {
    const url = new URL(href);
    url.searchParams.set("dest_id", dest.destId);
    url.searchParams.set("dest_type", dest.destType);
    return url.toString();
  };

  // src/booking.com/booking-search-resolver.user.ts
  var TRIED_KEY = "lb-booking-search-resolver-tried";
  var sels = {
    card: '[data-testid="property-card"]'
  };
  var resolve = async (query) => {
    const csrfToken = readCsrfToken(document);
    const resp = await fetch("/dml/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...csrfToken ? { "x-booking-csrf-token": csrfToken } : {}
      },
      body: buildAutocompleteBody(query)
    });
    if (!resp.ok)
      throw new Error(`autocomplete returned ${resp.status}`);
    const dest = pickDestination(await resp.json());
    if (!dest) {
      console.warn("[booking-search-resolver] no destination for", query);
      return;
    }
    location.replace(withDestination(location.href, dest));
  };
  var main = () => {
    if (announceOnHotelLauncher("booking-search-resolver"))
      return;
    const query = unresolvedQuery(location.href);
    if (!query)
      return;
    if (document.querySelector(sels.card))
      return;
    if (readTextStore(TRIED_KEY, "", { adapters: [SESSION_STORAGE_ADAPTER] }) === location.href)
      return;
    writeTextStore(TRIED_KEY, location.href, { adapters: [SESSION_STORAGE_ADAPTER] });
    resolve(query).catch((err) => console.warn("[booking-search-resolver]", err));
  };
  runWhenReady(main);
})();
