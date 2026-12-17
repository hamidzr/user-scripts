// ==UserScript==
// @name                 Google Flights Roamline Climate
// @author               AZ
// @connect              roamline.lbyte.app
// @description          shows Roamline's usual weather for the travel month on Google Flights Explore destinations
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-flights-roamline.user.js
// @grant                GM_xmlhttpRequest
// @grant                GM_getValue
// @grant                GM_setValue
// @license              MIT
// @match                https://www.google.com/travel/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-flights-roamline.user.js
// @version              0.4.2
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

  // src/google.com/google-flights-roamline.helpers.ts
  var normalizePlaceName = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  var buildCityIndex = (cities) => {
    const index = new Map;
    for (const city of cities) {
      const key = normalizePlaceName(city.name);
      const bucket = index.get(key) ?? [];
      bucket.push(city);
      index.set(key, bucket);
    }
    return index;
  };
  var matchCity = (index, name) => {
    const found = index.get(normalizePlaceName(name));
    return found?.length === 1 ? found[0] : null;
  };
  var RAD = Math.PI / 180;
  var EARTH_KM = 6371;
  var MAX_LAT = 85.0511287798;
  var ANCHOR_TOLERANCE_PX = 4;
  var ANCHOR_TOLERANCE_KM = 8;
  var MIN_ANCHORS = 3;
  var mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD / 2));
  var fitOnce = (anchors) => {
    const n = anchors.length;
    const us = anchors.map((a) => a.lon * RAD);
    const vs = anchors.map((a) => -mercator(a.lat));
    const mean = (values) => values.reduce((sum, v) => sum + v, 0) / n;
    const [mu, mv, mx, my] = [
      mean(us),
      mean(vs),
      mean(anchors.map((a) => a.x)),
      mean(anchors.map((a) => a.y))
    ];
    let num = 0;
    let den = 0;
    anchors.forEach((a, i) => {
      num += (us[i] - mu) * (a.x - mx) + (vs[i] - mv) * (a.y - my);
      den += (us[i] - mu) ** 2 + (vs[i] - mv) ** 2;
    });
    if (den === 0 || num <= 0)
      return null;
    const scale = num / den;
    return { scale, x0: mx - scale * mu, y0: my - scale * mv };
  };
  var residualPx = (projection, anchor) => Math.hypot(anchor.x - projection.x0 - projection.scale * anchor.lon * RAD, anchor.y - projection.y0 + projection.scale * mercator(anchor.lat));
  var fitsAnchor = (projection, anchor) => residualPx(projection, anchor) <= Math.max(ANCHOR_TOLERANCE_PX, ANCHOR_TOLERANCE_KM / kmPerPx(projection, anchor.lat));
  var fitMapProjection = (anchors) => {
    let best = [];
    for (let i = 0;i < anchors.length; i++) {
      for (let j = i + 1;j < anchors.length; j++) {
        const projection = fitOnce([anchors[i], anchors[j]]);
        if (!projection)
          continue;
        const agree = anchors.filter((anchor) => fitsAnchor(projection, anchor));
        if (agree.length > best.length)
          best = agree;
      }
    }
    if (best.length < MIN_ANCHORS || best.length * 2 <= anchors.length)
      return null;
    const projection = fitOnce(best);
    return projection && best.every((anchor) => fitsAnchor(projection, anchor)) ? projection : null;
  };
  var unproject = (projection, x, y) => {
    const lon = (x - projection.x0) / projection.scale / RAD;
    const lat = (2 * Math.atan(Math.exp((projection.y0 - y) / projection.scale)) - Math.PI / 2) / RAD;
    return { lat, lon };
  };
  var kmPerPx = (projection, lat) => EARTH_KM * Math.cos(lat * RAD) / projection.scale;
  var distanceKm = (a, b) => {
    const dLat = (b.lat - a.lat) * RAD;
    const dLon = (b.lon - a.lon) * RAD;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  };
  var SAME_NAME_KM = 100;
  var NEARBY_KM = 25;
  var MAX_SLACK_KM = 15;
  var slackKm = (kmPerPixel) => Math.min(1.5 * kmPerPixel, MAX_SLACK_KM);
  var nearestCity = (cities, point, maxKm, blurKm) => {
    let best = null;
    for (const city of cities) {
      const km = distanceKm(point, city);
      if (km > maxKm)
        continue;
      const key = Math.max(km, blurKm);
      const rank = city.rank ?? Number.MAX_SAFE_INTEGER;
      if (!best || key < best.key || key === best.key && rank < best.rank)
        best = { city, key, rank };
    }
    return best?.city ?? null;
  };
  var sameNameNear = (cities, name, point, slack) => {
    const key = normalizePlaceName(name);
    const named = cities.filter((city) => normalizePlaceName(city.name) === key);
    return nearestCity(named, point, SAME_NAME_KM + slack, slack);
  };
  var anyNameNear = (cities, point, slack) => nearestCity(cities, point, NEARBY_KM + slack, slack);
  var TILE_ZOOM = 7;
  var tilesAround = (point, z = TILE_ZOOM) => {
    const n = 2 ** z;
    const fx = (point.lon + 180) / 360 * n;
    const fy = (1 - mercator(point.lat) / Math.PI) / 2 * n;
    const pair = (f) => {
      const at = Math.floor(f);
      const next = f - at < 0.5 ? at - 1 : at + 1;
      return [at, next];
    };
    const columns = pair(fx).map((v) => (v % n + n) % n);
    const rows = pair(fy).filter((v) => v >= 0 && v < n);
    const tiles = columns.flatMap((x) => rows.map((y) => `${z}/${x}/${y}`));
    return [...new Set(tiles)];
  };
  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  var parseTripStartMonth = (label) => {
    const match = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b/i.exec(label);
    if (!match)
      return null;
    return MONTHS.indexOf(match[1].toLowerCase()) + 1;
  };
  var conditionsOf = (month) => {
    if (month.snowDays >= 5)
      return "snow";
    if (month.rainDays >= 15)
      return "rain";
    const sunShare = month.daylightH > 0 ? month.sunshineH / month.daylightH : 0;
    if (sunShare >= 0.6 && month.rainDays < 8)
      return "sun";
    if (sunShare < 0.35)
      return "cloud";
    return "partly";
  };
  var CONDITION_LABELS = {
    sun: { icon: "☀️", label: "Mostly sunny" },
    partly: { icon: "⛅", label: "Sun and cloud" },
    cloud: { icon: "☁️", label: "Mostly cloudy" },
    rain: { icon: "\uD83C\uDF27️", label: "Rainy" },
    snow: { icon: "❄️", label: "Snowy" }
  };
  var toUnit = (celsius, unit) => Math.round(unit === "F" ? celsius * 9 / 5 + 32 : celsius);
  var buildClimateNugget = (month, unit) => {
    const { icon, label } = CONDITION_LABELS[conditionsOf(month)];
    const rainDays = Math.round(month.rainDays);
    return {
      icon,
      conditions: label,
      temps: `${toUnit(month.tempMinC, unit)}-${toUnit(month.tempMaxC, unit)}°${unit}`,
      rain: `${rainDays} rain day${rainDays === 1 ? "" : "s"}`,
      sun: `${Math.round(month.sunshineH)}h sun`
    };
  };
  var MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];

  // src/google.com/google-flights-roamline.user.ts
  var ROAMLINE = "https://roamline.lbyte.app";
  var STYLE_ID = "roamline-climate-style";
  var NUGGET_CLASS = "roamline-climate";
  var DAY_MS = 24 * 60 * 60000;
  var CITIES_TTL_MS = DAY_MS;
  var READY_TTL_MS = 30 * DAY_MS;
  var MISSING_TTL_MS = DAY_MS;
  var MAX_PATHS = 50;
  var CITIES_KEY = "roamline-cities";
  var CLIMATE_KEY = "roamline-climate";
  var sels = {
    card: "li[data-code]",
    name: "h3",
    marker: "div[data-mid]",
    markerPrice: '[jsname="qCDwBb"]'
  };
  var CSS = `
.${NUGGET_CLASS} {
  display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px;
  margin-top: 4px; font-size: 12px; line-height: 16px; color: inherit; opacity: 0.85;
}
.${NUGGET_CLASS} a { color: #8ab4f8; text-decoration: none; white-space: nowrap; }
.${NUGGET_CLASS} a:hover { text-decoration: underline; }
.${NUGGET_CLASS}.is-compact {
  display: block; margin-top: 1px; font-size: 11px; line-height: 14px; white-space: nowrap;
}
`;
  var UNIT = /^en-(US|LR|MM)\b/i.test(navigator.language) ? "F" : "C";
  var readJson = (key, fallback) => {
    try {
      const raw = GM_getValue(key, "");
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  };
  var writeJson = (key, value) => {
    try {
      GM_setValue(key, JSON.stringify(value));
    } catch (_e) {}
  };
  var FAILURE_PAUSE_MS = 10 * 60000;
  var blockedUntil = 0;
  var pauseAfterFailure = () => {
    blockedUntil = Date.now() + FAILURE_PAUSE_MS;
  };
  var getJson = (path) => {
    if (Date.now() < blockedUntil)
      return Promise.resolve(null);
    return new Promise((resolve) => {
      GM_xmlhttpRequest({
        method: "GET",
        url: `${ROAMLINE}${path}`,
        headers: { accept: "application/json" },
        timeout: 15000,
        onload: (resp) => {
          if (resp.status === 429) {
            const retry = /^retry-after:\s*(\d+)/im.exec(resp.responseHeaders);
            blockedUntil = Date.now() + Number(retry?.[1] ?? 600) * 1000;
            console.warn(`[roamline] rate limited, pausing ${retry?.[1] ?? 600}s`);
            resolve(null);
            return;
          }
          if (resp.status !== 200) {
            console.warn(`[roamline] ${path} answered ${resp.status}`);
            pauseAfterFailure();
            resolve(null);
            return;
          }
          try {
            resolve(JSON.parse(resp.responseText));
          } catch (_e) {
            pauseAfterFailure();
            resolve(null);
          }
        },
        onerror: () => {
          pauseAfterFailure();
          resolve(null);
        },
        ontimeout: () => {
          pauseAfterFailure();
          resolve(null);
        }
      });
    });
  };
  var citiesOf = (list) => ({ index: buildCityIndex(list), list });
  var cities = null;
  var loadCities = () => {
    cities ??= (async () => {
      const cached = readJson(CITIES_KEY, null);
      if (cached && cached.until > Date.now())
        return citiesOf(cached.value);
      const fresh = await getJson("/api/public/places/map");
      if (!fresh) {
        cities = null;
        return cached ? citiesOf(cached.value) : null;
      }
      writeJson(CITIES_KEY, { until: Date.now() + CITIES_TTL_MS, value: fresh.cities });
      return citiesOf(fresh.cities);
    })();
    return cities;
  };
  var tileCities = new Map;
  var fetchTiles = async (keys) => {
    const results = await Promise.all(keys.filter((key) => !tileCities.has(key)).map(async (key) => {
      const body = await getJson(`/api/public/places/map/tiles/${key}`);
      if (body)
        tileCities.set(key, body.cities);
      return !!body;
    }));
    return results.some(Boolean);
  };
  var climateCache = readJson(CLIMATE_KEY, {});
  var ttlOf = (climate) => {
    if (climate.status === "ready")
      return READY_TTL_MS;
    if (climate.status === "pending")
      return climate.retryAfterSeconds * 1000;
    return MISSING_TTL_MS;
  };
  var cachedClimate = (path) => {
    const hit = climateCache[path];
    return hit && hit.until > Date.now() ? hit.value : null;
  };
  var inFlight = new Set;
  var retryTimer = null;
  var fetchClimate = async (paths) => {
    const wanted = paths.filter((path) => !cachedClimate(path) && !inFlight.has(path));
    if (wanted.length === 0)
      return false;
    for (const path of wanted)
      inFlight.add(path);
    try {
      for (let i = 0;i < wanted.length; i += MAX_PATHS) {
        const batch = wanted.slice(i, i + MAX_PATHS);
        const query = batch.map(encodeURIComponent).join(",");
        const body = await getJson(`/api/public/places/climate?paths=${query}`);
        if (!body)
          return false;
        climateCache = readJson(CLIMATE_KEY, climateCache);
        const now = Date.now();
        for (const [path, value] of Object.entries(body.places)) {
          climateCache[path] = { until: now + ttlOf(value), value };
          if (value.status === "pending")
            scheduleRetry(value.retryAfterSeconds);
        }
        for (const [path, hit] of Object.entries(climateCache)) {
          if (hit.until <= now)
            delete climateCache[path];
        }
        writeJson(CLIMATE_KEY, climateCache);
      }
      return true;
    } finally {
      for (const path of wanted)
        inFlight.delete(path);
    }
  };
  var renderNugget = ({ host, mount, name, city, month, compact }) => {
    const key = `${city.path}|${month}`;
    const existing = host.querySelector(`.${NUGGET_CLASS}`);
    if (existing?.dataset.key === key)
      return;
    const climate = cachedClimate(city.path);
    const row = climate?.status === "ready" ? climate.months[month - 1] : undefined;
    if (climate?.status !== "ready" || !row) {
      existing?.remove();
      return;
    }
    const nugget = buildClimateNugget(row, UNIT);
    const el = existing ?? document.createElement("div");
    el.className = compact ? `${NUGGET_CLASS} is-compact` : NUGGET_CLASS;
    el.dataset.key = key;
    el.title = `${nugget.conditions}, ${nugget.rain}, ${nugget.sun}: usual ${MONTH_NAMES[month - 1]} in ${city.name}, ${climate.period} averages (Roamline, Open-Meteo, ERA5)`;
    el.replaceChildren();
    const sameName = normalizePlaceName(name) === normalizePlaceName(city.name);
    if (compact) {
      const approx = sameName ? "" : "≈ ";
      el.textContent = `${approx}${nugget.icon} ${nugget.temps} · \uD83D\uDCA7${Math.round(row.rainDays)}d`;
    } else {
      const text = document.createElement("span");
      text.textContent = `${nugget.icon} ${nugget.temps} · ${nugget.rain} · ${nugget.sun}`;
      const link = document.createElement("a");
      link.href = `${ROAMLINE}${city.path}`;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = sameName ? "Roamline ↗" : `${city.name} on Roamline ↗`;
      link.addEventListener("click", (event) => event.stopPropagation());
      el.append(text, link);
    }
    if (!existing)
      mount.append(el);
  };
  var formTripMonth = () => {
    for (const input of document.querySelectorAll("input")) {
      if (!input.value || !input.checkVisibility())
        continue;
      const month = parseTripStartMonth(input.value);
      if (month)
        return month;
    }
    return null;
  };
  var markerParts = (marker) => {
    const priceBox = marker.querySelector(sels.markerPrice)?.parentElement;
    return {
      mount: priceBox?.parentElement,
      name: priceBox?.previousElementSibling?.textContent?.trim()
    };
  };
  var pointsByMid = (index) => {
    const labels = [];
    for (const marker of document.querySelectorAll(sels.marker)) {
      const { name } = markerParts(marker);
      const x = Number.parseFloat(marker.style.left);
      const y = Number.parseFloat(marker.style.top);
      if (name && marker.dataset.mid && Number.isFinite(x) && Number.isFinite(y)) {
        labels.push({ mid: marker.dataset.mid, name, x, y });
      }
    }
    const anchors = [];
    for (const label of labels) {
      const city = matchCity(index, label.name);
      if (city)
        anchors.push({ x: label.x, y: label.y, lat: city.lat, lon: city.lon });
    }
    const projection = fitMapProjection(anchors);
    const points = new Map;
    if (!projection)
      return points;
    for (const label of labels) {
      const point = unproject(projection, label.x, label.y);
      points.set(label.mid, { ...point, slackKm: slackKm(kmPerPx(projection, point.lat)) });
    }
    return points;
  };
  var collectTargets = ({ index, list }, wantTiles) => {
    const targets = [];
    const monthByMid = new Map;
    const dropNugget = (host) => host.querySelector(`.${NUGGET_CLASS}`)?.remove();
    const formMonth = formTripMonth();
    const points = pointsByMid(index);
    const cityOf = (name, mid) => {
      if (!name)
        return null;
      const point = mid ? points.get(mid) : undefined;
      if (!point)
        return matchCity(index, name);
      const known = sameNameNear(index.get(normalizePlaceName(name)) ?? [], name, point, point.slackKm);
      if (known)
        return known;
      const keys = tilesAround(point);
      const missing = keys.filter((key) => !tileCities.has(key));
      if (missing.length > 0) {
        for (const key of missing)
          wantTiles.add(key);
        return null;
      }
      const tiled = keys.flatMap((key) => tileCities.get(key));
      return sameNameNear(tiled, name, point, point.slackKm) ?? anyNameNear([...list, ...tiled], point, point.slackKm);
    };
    for (const card of document.querySelectorAll(sels.card)) {
      const nameEl = card.querySelector(sels.name);
      const mount = nameEl?.parentElement;
      const name = nameEl?.textContent?.trim();
      const city = cityOf(name, card.dataset.code);
      const month = parseTripStartMonth(nameEl?.nextElementSibling?.textContent ?? "") ?? formMonth;
      if (month && card.dataset.code)
        monthByMid.set(card.dataset.code, month);
      if (city && month && mount)
        targets.push({ host: card, mount, name, city, month, compact: false });
      else
        dropNugget(card);
    }
    for (const marker of document.querySelectorAll(sels.marker)) {
      const { mount, name } = markerParts(marker);
      const city = cityOf(name, marker.dataset.mid);
      const month = monthByMid.get(marker.dataset.mid ?? "") ?? formMonth;
      if (city && month && mount)
        targets.push({ host: marker, mount, name, city, month, compact: true });
      else
        dropNugget(marker);
    }
    return targets;
  };
  var scheduleRetry = (seconds) => {
    if (retryTimer)
      return;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      run();
    }, Math.max(5, seconds) * 1000);
  };
  var running = false;
  var runAgain = false;
  var run = async () => {
    if (!location.pathname.startsWith("/travel/explore"))
      return;
    if (running) {
      runAgain = true;
      return;
    }
    if (!document.querySelector(sels.card))
      return;
    running = true;
    try {
      const loaded = await loadCities();
      if (!loaded)
        return;
      const wantTiles = new Set;
      const refresh = () => {
        const targets = collectTargets(loaded, wantTiles);
        for (const target of targets)
          renderNugget(target);
        return targets;
      };
      const pathsOf = (targets) => [...new Set(targets.map((target) => target.city.path))];
      if (await fetchClimate(pathsOf(refresh())))
        refresh();
      if (wantTiles.size > 0 && await fetchTiles([...wantTiles])) {
        if (await fetchClimate(pathsOf(refresh())))
          refresh();
      }
    } finally {
      running = false;
      if (runAgain) {
        runAgain = false;
        run();
      }
    }
  };
  var WATCHED = `${sels.card}, ${sels.marker}`;
  var touchesDestinations = (mutation) => {
    const target = mutation.target instanceof Element ? mutation.target : null;
    if (target?.closest(WATCHED))
      return true;
    return [...mutation.addedNodes].some((node) => node instanceof Element && (node.matches(WATCHED) || !!node.querySelector(WATCHED)));
  };
  var main = () => {
    injectCSS(STYLE_ID, CSS);
    observeDomChanges(() => void run(), {
      debounceMs: 400,
      runImmediately: true,
      shouldRun: (mutations) => mutations.some(touchesDestinations)
    }).observe(document.body);
  };
  main();
})();
