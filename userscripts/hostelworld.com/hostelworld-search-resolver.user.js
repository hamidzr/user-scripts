// ==UserScript==
// @name                 Hostelworld Search Resolver
// @author               AZ
// @connect              prod.apigee.hostelworld.com
// @description          turn a search_keywords handoff (hotel launcher, quick links) into a resolved Hostelworld results page that keeps the dates and guests
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/hostelworld.com/hostelworld-search-resolver.user.js
// @grant                none
// @license              MIT
// @match                https://www.hostelworld.com/*
// @match                https://hotels.lbyte.app/*
// @match                https://utils.lbyte.app/hotel-launcher/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/hostelworld.com/hostelworld-search-resolver.user.js
// @version              0.2.4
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

  // src/hostelworld.com/hostelworld-search-resolver.helpers.ts
  var CITY_TYPE = "city";
  var POPULAR_PLACE_TYPE = "popular places";
  var MIN_SHORT_NAME_CHARS = 5;
  var MAX_NEAR_NAMES = 6;
  var ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var isIsoDay = (value) => {
    const m = ISO_DATE.exec(value);
    if (!m)
      return false;
    const date = new Date(0);
    date.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return date.getUTCFullYear() === Number(m[1]) && date.getUTCMonth() === Number(m[2]) - 1 && date.getUTCDate() === Number(m[3]);
  };
  var cleanPart = (value) => (value ?? "").replace(/\s+/g, " ").trim();
  var parseHandoff = (href) => {
    const params = new URL(href).searchParams;
    const query = cleanPart(params.get("search_keywords"));
    if (!query)
      return null;
    const validDate = (value) => value && isIsoDay(value) ? value : "";
    const guests = Number.parseInt(params.get("guests") ?? "", 10);
    const from = validDate(params.get("from"));
    const toValue = validDate(params.get("to"));
    const to = from && toValue && toValue <= from ? "" : toValue;
    return {
      query,
      near: params.getAll("near").map(cleanPart).filter(Boolean).slice(0, MAX_NEAR_NAMES),
      from,
      to,
      guests: Number.isFinite(guests) && guests > 0 ? String(guests) : ""
    };
  };
  var isResultsPath = (pathname) => pathname.startsWith("/pwa/s");
  var getCityQuery = (query) => cleanPart(query.split(",")[0]);
  var getShorterQueries = (query) => {
    const parts = query.split(",").map(cleanPart).filter(Boolean);
    const country = parts.length > 1 ? parts.at(-1) : "";
    if (!country)
      return [];
    const words = (parts[0] ?? "").split(" ");
    return words.slice(1).map((_word, index) => words.slice(0, words.length - 1 - index).join(" ")).filter((name) => name.length >= MIN_SHORT_NAME_CHARS).map((name) => `${name}, ${country}`);
  };
  var getNearQueries = (handoff) => {
    const parts = handoff.query.split(",").map(cleanPart).filter(Boolean);
    const country = parts.length > 1 ? parts.at(-1) : "";
    if (!country || handoff.near.length === 0)
      return [];
    const names = [...handoff.near, parts[0] ?? ""].map((name) => `${name}, ${country}`);
    return [...new Set(names)];
  };
  var buildCityPropertiesUrl = (cityId, handoff) => {
    const url = new URL(`https://prod.apigee.hostelworld.com/legacy-hwapi-service/2.2/cities/${encodeURIComponent(cityId)}/properties/`);
    if (handoff.from && handoff.to) {
      const nights = Math.round((Date.parse(handoff.to) - Date.parse(handoff.from)) / 86400000);
      url.searchParams.set("date-start", handoff.from);
      url.searchParams.set("num-nights", String(nights));
      if (handoff.guests)
        url.searchParams.set("guests", handoff.guests);
    }
    url.searchParams.set("page", "1");
    url.searchParams.set("per-page", "1");
    return url.toString();
  };
  var buildAutocompleteUrl = (query) => {
    const url = new URL("https://prod.apigee.hostelworld.com/autocomplete-service/v1/autocomplete/web/");
    url.searchParams.set("text", cleanPart(query));
    url.searchParams.set("v", "control");
    return url.toString();
  };
  var parseSuggestions = (payload) => {
    if (!Array.isArray(payload))
      return [];
    const placeId = (value) => typeof value === "number" && value > 0 ? String(value) : typeof value === "string" && value.trim() && value.trim() !== "0" ? value.trim() : "";
    return payload.flatMap((row) => {
      const raw = row;
      const id = placeId(raw?.id);
      const type = typeof raw?.type === "string" ? raw.type.trim().toLowerCase() : "";
      const name = typeof raw?.name === "string" ? cleanPart(raw.name) : "";
      if (!id || !type || !name)
        return [];
      const cityId = placeId(raw?.city?.id);
      const cityName = typeof raw?.city?.name === "string" ? cleanPart(raw.city.name) : "";
      const cityCountry = typeof raw?.city?.country === "string" ? cleanPart(raw.city.country) : "";
      const city = cityId && cityName ? { id: cityId, name: cityName, country: cityCountry } : undefined;
      return [{ id, type, name, ...city ? { city } : {} }];
    });
  };
  var labelKey = (value) => cleanPart(value).toLowerCase();
  var suggestionCity = (suggestion) => cleanPart(suggestion.name.split(",")[0]);
  var pickSuggestion = (suggestions, query) => {
    const usable = suggestions.filter((suggestion) => suggestion.type === CITY_TYPE);
    const parts = query.split(",").map((part) => cleanPart(part)).filter(Boolean);
    const wanted = labelKey(parts[0] ?? "");
    const country = parts.length > 1 ? labelKey(parts.at(-1) ?? "") : "";
    const named = wanted ? usable.filter((suggestion) => labelKey(suggestionCity(suggestion)) === wanted) : [];
    const matchesCountry = (suggestion) => suggestion.name.split(",").some((part) => labelKey(part) === country);
    const namedInCountry = country ? named.filter(matchesCountry) : named;
    const inCountry = country ? usable.filter(matchesCountry) : [];
    if (namedInCountry.length > 0)
      return namedInCountry[0] ?? null;
    const namedPopular = wanted ? suggestions.filter((suggestion) => suggestion.type === POPULAR_PLACE_TYPE && suggestion.city && labelKey(suggestionCity(suggestion)).includes(wanted) && (!country || !suggestion.city.country || labelKey(suggestion.city.country) === country)) : [];
    const popular = namedPopular[0];
    if (popular?.city) {
      return {
        id: popular.city.id,
        type: CITY_TYPE,
        name: popular.city.country ? `${popular.city.name}, ${popular.city.country}` : popular.city.name
      };
    }
    if (inCountry.length > 0)
      return inCountry[0] ?? null;
    if (named.length > 0)
      return country ? null : named[0] ?? null;
    return country ? null : usable[0] ?? null;
  };
  var pickExactSuggestion = (suggestions, query) => {
    const wanted = labelKey(getCityQuery(query));
    return pickSuggestion(suggestions.filter((suggestion) => labelKey(suggestionCity(suggestion)) === wanted), query);
  };
  var buildResultsUrl = (suggestion, handoff) => {
    const url = new URL("https://www.hostelworld.com/pwa/s");
    if (suggestion.name)
      url.searchParams.set("q", suggestion.name);
    url.searchParams.set("type", suggestion.type);
    url.searchParams.set("id", suggestion.id);
    if (handoff.from)
      url.searchParams.set("from", handoff.from);
    if (handoff.to)
      url.searchParams.set("to", handoff.to);
    if (handoff.guests)
      url.searchParams.set("guests", handoff.guests);
    url.searchParams.set("page", "1");
    return url.toString();
  };

  // src/hostelworld.com/hostelworld-search-resolver.user.ts
  var TRIED_KEY = "lb-hw-search-resolver-tried";
  var KEY_TIMEOUT_MS = 15000;
  var COUNT_TIMEOUT_MS = 6000;
  var readApiKey = () => {
    const nuxt = window.__NUXT__;
    const fromNuxt = nuxt?.config?.public?.APIGEE_KEY;
    if (typeof fromNuxt === "string" && fromNuxt)
      return fromNuxt;
    const app = window.useNuxtApp?.();
    const fromApp = app?.$config?.public?.APIGEE_KEY;
    return typeof fromApp === "string" ? fromApp : "";
  };
  var fetchSuggestions = async (apiKey, text) => {
    const response = await fetch(buildAutocompleteUrl(text), {
      headers: { "api-key": apiKey }
    });
    if (!response.ok)
      throw new Error(`autocomplete returned ${response.status}`);
    return parseSuggestions(await response.json().catch(() => null));
  };
  var hasHostels = async (apiKey, cityId, handoff) => {
    try {
      const response = await fetch(buildCityPropertiesUrl(cityId, handoff), {
        headers: { "api-key": apiKey },
        signal: AbortSignal.timeout(COUNT_TIMEOUT_MS)
      });
      if (!response.ok)
        return true;
      const { properties } = await response.json();
      return !Array.isArray(properties) || properties.length > 0;
    } catch (_e) {
      return true;
    }
  };
  var findNearPin = async (apiKey, handoff) => {
    const matches = await Promise.all(getNearQueries(handoff).map((query) => fetchSuggestions(apiKey, getCityQuery(query)).then((suggestions) => pickExactSuggestion(suggestions, query), () => null)));
    const places = new Map;
    for (const match of matches)
      if (match && !places.has(match.id))
        places.set(match.id, match);
    for (const place of places.values())
      if (await hasHostels(apiKey, place.id, handoff))
        return place;
    return places.values().next().value ?? null;
  };
  var resolve = async (handoff) => {
    const apiKey = await pollUntil(readApiKey, KEY_TIMEOUT_MS).catch(() => "");
    if (!apiKey) {
      console.warn("[hostelworld-search-resolver] no site api key on this page");
      return;
    }
    const nearby = await findNearPin(apiKey, handoff);
    if (nearby) {
      location.replace(buildResultsUrl(nearby, handoff));
      return;
    }
    const cityQuery = getCityQuery(handoff.query);
    for (const text of [handoff.query, cityQuery].filter((value, index, all) => value && all.indexOf(value) === index)) {
      let suggestion = null;
      try {
        suggestion = pickSuggestion(await fetchSuggestions(apiKey, text), handoff.query);
      } catch (_e) {}
      if (suggestion) {
        location.replace(buildResultsUrl(suggestion, handoff));
        return;
      }
    }
    for (const query of getShorterQueries(handoff.query)) {
      let suggestion = null;
      try {
        suggestion = pickExactSuggestion(await fetchSuggestions(apiKey, getCityQuery(query)), query);
      } catch (_e) {}
      if (suggestion) {
        location.replace(buildResultsUrl(suggestion, handoff));
        return;
      }
    }
    console.warn("[hostelworld-search-resolver] no suggestion for", handoff.query);
  };
  var main = () => {
    if (announceOnHotelLauncher("hostelworld-search-resolver"))
      return;
    if (isResultsPath(location.pathname))
      return;
    const handoff = parseHandoff(location.href);
    if (!handoff)
      return;
    if (readTextStore(TRIED_KEY, "", { adapters: [SESSION_STORAGE_ADAPTER] }) === location.href)
      return;
    writeTextStore(TRIED_KEY, location.href, { adapters: [SESSION_STORAGE_ADAPTER] });
    resolve(handoff).catch((error) => console.warn("[hostelworld-search-resolver]", error));
  };
  runWhenReady(main);
})();
