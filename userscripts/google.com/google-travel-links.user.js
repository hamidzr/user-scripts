// ==UserScript==
// @name                 Google Travel Links
// @author               AZ
// @description          adds Booking, Expedia, and Super shortcuts to Google Travel hotel pages
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-travel-links.user.js
// @grant                none
// @license              MIT
// @match                https://www.google.com/travel/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-travel-links.user.js
// @version              0.1.13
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

  // src/google.com/google-travel-links.user.ts
  var exports_google_travel_links_user = {};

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

  // src/lib/text.ts
  var normalizeWhitespace = (value) => (value ?? "").replace(/\s+/g, " ").trim();

  // src/lib/hotel-search.ts
  var cleanPart = (value) => normalizeWhitespace(value);
  var uniqueParts = (parts) => {
    const seen = new Set;
    const out = [];
    parts.forEach((part) => {
      const cleaned = cleanPart(part);
      const key = cleaned.toLowerCase();
      if (!cleaned || seen.has(key))
        return;
      seen.add(key);
      out.push(cleaned);
    });
    return out;
  };
  var joinParts = (parts, sep) => {
    return uniqueParts(parts).join(sep);
  };
  var getFallbackDestination = (ctx) => {
    return joinParts([ctx.city, ctx.country], ", ");
  };
  var getPreferredSearchLocationText = (ctx) => {
    const city = cleanPart(ctx.city);
    if (city) {
      return joinParts([city, ctx.country], ", ");
    }
    return getBestLocationText(ctx);
  };
  var normalizeLocationPart = (value) => {
    return cleanPart(value).toLowerCase();
  };
  var isAddressCoveringLocationPart = (address, part) => {
    const normalizedAddress = normalizeLocationPart(address);
    const normalizedPart = normalizeLocationPart(part);
    if (!normalizedAddress || !normalizedPart)
      return false;
    return normalizedAddress.split(",").map((segment) => segment.trim()).some((segment) => {
      if (segment === normalizedPart)
        return true;
      const rest = segment.startsWith(`${normalizedPart} `) ? segment.slice(normalizedPart.length) : segment.endsWith(` ${normalizedPart}`) ? segment.slice(0, -normalizedPart.length) : null;
      return rest !== null && /^[\d\s-]+$/.test(rest);
    });
  };
  var getBestLocationText = (ctx) => {
    const locationParts = [];
    const address = cleanPart(ctx.address);
    if (address)
      locationParts.push(address);
    [ctx.neighborhood, ctx.city, ctx.country].forEach((part) => {
      const cleaned = cleanPart(part);
      if (!cleaned || isAddressCoveringLocationPart(address, cleaned))
        return;
      locationParts.push(cleaned);
    });
    return uniqueParts(locationParts).join(", ");
  };
  var getPrimarySearchText = (ctx) => {
    return joinParts([ctx.propertyName, getPreferredSearchLocationText(ctx)], ", ");
  };
  var getDestinationSearchText = (ctx) => {
    return joinParts([ctx.propertyName, ctx.city, ctx.country], " ");
  };
  var getGoogleMapsText = (ctx) => {
    if (Number.isFinite(ctx.lat) && Number.isFinite(ctx.lng)) {
      const propertyName = cleanPart(ctx.propertyName);
      if (!propertyName)
        return `${ctx.lat},${ctx.lng}`;
      const location2 = getBestLocationText(ctx);
      return joinParts([propertyName, location2], ", ") || `${ctx.lat},${ctx.lng}`;
    }
    return getPrimarySearchText(ctx) || getDestinationSearchText(ctx) || getFallbackDestination(ctx);
  };
  var parseTravelDate = (value) => {
    const match = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/.exec(value ?? "");
    if (!match?.groups)
      return null;
    const year = Number.parseInt(match.groups.year, 10);
    const month = Number.parseInt(match.groups.month, 10);
    const day = Number.parseInt(match.groups.day, 10);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day))
      return null;
    const roundTrip = new Date(0);
    roundTrip.setUTCFullYear(year, month - 1, day);
    const utcMs = roundTrip.getTime();
    if (roundTrip.getUTCFullYear() !== year || roundTrip.getUTCMonth() !== month - 1 || roundTrip.getUTCDate() !== day) {
      return null;
    }
    return { year, month, day, utcMs };
  };
  var getStayDateRange = (ctx) => {
    const checkin = parseTravelDate(ctx.checkin);
    const checkout = parseTravelDate(ctx.checkout);
    if (!checkin || !checkout)
      return null;
    const nights = Math.round((checkout.utcMs - checkin.utcMs) / 86400000);
    if (!Number.isInteger(nights) || nights <= 0)
      return null;
    return { checkin, checkout, nights };
  };
  var encodeVarint = (value) => {
    const bytes = [];
    let next = value;
    while (next >= 128) {
      bytes.push(next & 127 | 128);
      next >>= 7;
    }
    bytes.push(next);
    return bytes;
  };
  var encodeFieldVarint = (fieldNumber, value) => {
    return [...encodeVarint(fieldNumber << 3 | 0), ...encodeVarint(value)];
  };
  var encodeFieldBytes = (fieldNumber, payload) => {
    return [...encodeVarint(fieldNumber << 3 | 2), ...encodeVarint(payload.length), ...payload];
  };
  var encodeTravelDateMessage = (date) => {
    return [
      ...encodeFieldVarint(1, date.year),
      ...encodeFieldVarint(2, date.month),
      ...encodeFieldVarint(3, date.day)
    ];
  };
  var encodeBase64Url = (bytes) => {
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  };
  var buildGoogleTravelTs = (ctx) => {
    const dateRange = getStayDateRange(ctx);
    if (!dateRange)
      return null;
    const travelDates = [
      ...encodeFieldBytes(1, encodeTravelDateMessage(dateRange.checkin)),
      ...encodeFieldBytes(2, encodeTravelDateMessage(dateRange.checkout)),
      ...encodeFieldVarint(3, dateRange.nights)
    ];
    const stayConfig = [
      ...encodeFieldBytes(2, travelDates),
      ...encodeFieldBytes(6, encodeFieldVarint(1, 1))
    ];
    const payload = [
      ...encodeFieldBytes(1, encodeFieldBytes(3, [])),
      ...encodeFieldBytes(2, stayConfig)
    ];
    const occupants = Number.isFinite(ctx.guests) && (ctx.guests ?? 0) > 0 ? Array.from({ length: getPositiveGuestCount(ctx.guests) }, () => encodeFieldBytes(1, encodeFieldVarint(1, 3))).flat() : [];
    return encodeBase64Url([
      ...encodeFieldVarint(1, 1),
      ...occupants.length ? encodeFieldBytes(2, occupants) : [],
      ...encodeFieldBytes(3, payload)
    ]);
  };
  var buildGoogleTravelUrl = (ctx) => {
    const query = getPrimarySearchText(ctx) || getDestinationSearchText(ctx) || getFallbackDestination(ctx);
    const params = new URLSearchParams({ q: query });
    const travelTs = buildGoogleTravelTs(ctx);
    if (travelTs) {
      params.set("qs", "CAE4AA");
      params.set("ts", travelTs);
      params.set("ap", "MAE");
    }
    return `https://www.google.com/travel/search?${params.toString()}`;
  };
  var getTripAdvisorText = (ctx) => {
    const base = getPrimarySearchText(ctx) || getDestinationSearchText(ctx);
    if (!base)
      return "";
    if (/\b(hostel|hotel|resort|apartment|apartments|villa|inn|lodge|suite|suites)\b/i.test(base)) {
      return base;
    }
    if (ctx.source === "airbnb")
      return base;
    const hint = ctx.source === "hostelworld" ? "hostel" : "hotel";
    return `${base} ${hint}`.trim();
  };
  var getPositiveGuestCount = (guests) => {
    return Number.isFinite(guests) && (guests ?? 0) > 0 ? Math.max(1, Math.floor(guests)) : 2;
  };
  var buildSuperSearchUrl = (ctx) => {
    const destination = getDestinationSearchText(ctx) || getFallbackDestination(ctx);
    const query = joinParts([ctx.propertyName, ctx.city], " ") || destination;
    const params = new URLSearchParams({
      destination,
      super_lookup: "1",
      super_query: query,
      super_name: cleanPart(ctx.propertyName),
      super_city: cleanPart(ctx.city),
      super_country: cleanPart(ctx.country),
      num_adults: String(getPositiveGuestCount(ctx.guests)),
      children: "[]",
      expand_params: "false"
    });
    const checkin = parseTravelDate(ctx.checkin);
    const checkout = parseTravelDate(ctx.checkout);
    if (checkin)
      params.set("checkin_at", ctx.checkin);
    if (checkin && checkout && checkout.utcMs > checkin.utcMs)
      params.set("checkout_at", ctx.checkout);
    return `https://www.super.com/home/travel?${params.toString()}`;
  };
  var getExpediaHotelName = (propertyName) => {
    const cleaned = cleanPart(propertyName);
    return cleanPart(cleaned.split(/\s[-\u2013\u2014|]\s|\s*[(,]/)[0]) || cleaned;
  };
  var buildExpediaSearchUrl = (ctx) => {
    const destination = getPreferredSearchLocationText(ctx) || getDestinationSearchText(ctx);
    const params = new URLSearchParams({ destination });
    const propertyName = getExpediaHotelName(ctx.propertyName);
    if (propertyName && destination !== propertyName)
      params.set("hotelName", propertyName);
    if (getStayDateRange(ctx)) {
      params.set("startDate", ctx.checkin);
      params.set("endDate", ctx.checkout);
    }
    params.set("adults", String(getPositiveGuestCount(ctx.guests)));
    return `https://www.expedia.com/Hotel-Search?${params.toString()}`;
  };
  var HOTEL_LAUNCHER_BASE = "https://utils.lbyte.app/hotel-launcher/";
  var buildHotelLauncherUrl = (ctx) => {
    const params = new URLSearchParams;
    const propertyName = ctx.source === "airbnb" ? "" : cleanPart(ctx.propertyName);
    if (propertyName) {
      params.set("tab", "property");
      params.set("property", propertyName);
    }
    const destination = getPreferredSearchLocationText(ctx) || getDestinationSearchText(ctx) || getFallbackDestination(ctx);
    if (destination)
      params.set("destination", destination);
    const range = getStayDateRange(ctx);
    if (range) {
      params.set("checkin", ctx.checkin);
      params.set("checkout", ctx.checkout);
    } else if (ctx.checkin && parseTravelDate(ctx.checkin)) {
      params.set("checkin", ctx.checkin);
    }
    if (Number.isFinite(ctx.guests) && (ctx.guests ?? 0) > 0) {
      params.set("guests", String(getPositiveGuestCount(ctx.guests)));
    }
    const query = params.toString();
    return query ? `${HOTEL_LAUNCHER_BASE}?${query}` : HOTEL_LAUNCHER_BASE;
  };
  var buildBookingSearchUrl = (ctx) => {
    const text = getPrimarySearchText(ctx) || getDestinationSearchText(ctx) || getFallbackDestination(ctx);
    const params = new URLSearchParams({ ss: text });
    if (getStayDateRange(ctx)) {
      params.set("checkin", ctx.checkin);
      params.set("checkout", ctx.checkout);
    }
    params.set("group_adults", String(getPositiveGuestCount(ctx.guests)));
    params.set("no_rooms", "1");
    params.set("group_children", "0");
    return `https://www.booking.com/searchresults.html?${params.toString()}`;
  };
  var buildTripAdvisorLuckyUrl = (text) => {
    const params = new URLSearchParams({ q: `site:tripadvisor.com ${text}`, btnI: "1" });
    return `https://www.google.com/search?${params.toString()}`;
  };
  var getAreaSearchText = (ctx) => {
    if (cleanPart(ctx.city))
      return getFallbackDestination(ctx);
    if (cleanPart(ctx.country)) {
      return joinParts([cleanPart(ctx.neighborhood) || ctx.propertyName, ctx.country], ", ");
    }
    return cleanPart(ctx.neighborhood) || cleanPart(ctx.address);
  };
  var slugifyAirbnbDestination = (destination) => {
    const slug = destination.split(",").map((part) => part.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-")).filter(Boolean).join("--");
    return slug || "search";
  };
  var buildHostelworldSearchUrl = (ctx) => {
    const destination = getAreaSearchText(ctx);
    if (!destination)
      return null;
    const params = new URLSearchParams({
      search_keywords: destination,
      guests: String(getPositiveGuestCount(ctx.guests))
    });
    if (getStayDateRange(ctx)) {
      params.set("from", ctx.checkin);
      params.set("to", ctx.checkout);
    }
    return `https://www.hostelworld.com/hostels/?${params.toString()}`;
  };
  var AIRBNB_BOX_DEG = 0.02;
  var buildAirbnbAreaUrl = (ctx) => {
    const destination = getAreaSearchText(ctx);
    if (!destination)
      return null;
    const params = new URLSearchParams({ query: destination });
    if (getStayDateRange(ctx)) {
      params.set("check_in", ctx.checkin);
      params.set("check_out", ctx.checkout);
    }
    params.set("adults", String(getPositiveGuestCount(ctx.guests)));
    if (Number.isFinite(ctx.lat) && Number.isFinite(ctx.lng) && !ctx.isApproximateLocation) {
      const lat = ctx.lat;
      const lng = ctx.lng;
      params.set("search_by_map", "true");
      params.set("ne_lat", (lat + AIRBNB_BOX_DEG).toFixed(6));
      params.set("ne_lng", (lng + AIRBNB_BOX_DEG).toFixed(6));
      params.set("sw_lat", (lat - AIRBNB_BOX_DEG).toFixed(6));
      params.set("sw_lng", (lng - AIRBNB_BOX_DEG).toFixed(6));
    }
    return `https://www.airbnb.com/s/${slugifyAirbnbDestination(destination)}/homes?${params.toString()}`;
  };
  var buildHotelSearchLinks = (ctx) => {
    const primary = getPrimarySearchText(ctx) || getDestinationSearchText(ctx);
    const maps = getGoogleMapsText(ctx);
    const tripAdvisor = getTripAdvisorText(ctx) || primary;
    const googleTravel = buildGoogleTravelUrl(ctx);
    const booking = buildBookingSearchUrl(ctx);
    const encodedPrimary = encodeURIComponent(primary);
    const encodedMaps = encodeURIComponent(maps);
    const propertyLabel = cleanPart(ctx.propertyName) || cleanPart(ctx.city) || "property";
    const areaLabel = getAreaSearchText(ctx);
    const hostelworld = buildHostelworldSearchUrl(ctx);
    const airbnb = buildAirbnbAreaUrl(ctx);
    const areaLinks = [];
    if (hostelworld) {
      areaLinks.push({
        service: "hostelworld",
        label: "Hostelworld",
        href: hostelworld,
        title: `Hostels in ${areaLabel} on Hostelworld`
      });
    }
    if (airbnb) {
      areaLinks.push({
        service: "airbnb",
        label: "Airbnb",
        href: airbnb,
        title: `Airbnb stays near ${propertyLabel}`
      });
    }
    return [
      {
        service: "hotel-launcher",
        label: "Launcher",
        href: buildHotelLauncherUrl(ctx),
        title: `Search everywhere with Hotel Launcher: ${propertyLabel}`
      },
      {
        service: "google",
        label: "Google",
        href: `https://www.google.com/search?q=${encodedPrimary}`,
        title: `Search Google: ${propertyLabel}`
      },
      {
        service: "google-travel",
        label: "Travel",
        href: googleTravel,
        title: `Search Google Travel: ${propertyLabel}`
      },
      {
        service: "google-maps",
        label: "Maps",
        href: `https://www.google.com/maps/search/?api=1&query=${encodedMaps}`,
        title: `Open in Google Maps: ${propertyLabel}`
      },
      {
        service: "booking",
        label: "Booking",
        href: booking,
        title: `Search Booking.com: ${propertyLabel}`
      },
      {
        service: "expedia",
        label: "Expedia",
        href: buildExpediaSearchUrl(ctx),
        title: `Search Expedia: ${propertyLabel}`
      },
      {
        service: "tripadvisor",
        label: "TripAdvisor",
        href: buildTripAdvisorLuckyUrl(tripAdvisor),
        title: `Search TripAdvisor: ${propertyLabel}`
      },
      {
        service: "super",
        label: "Super",
        href: buildSuperSearchUrl(ctx),
        title: `Search Super.com: ${propertyLabel}`
      },
      ...areaLinks
    ];
  };

  // src/lib/link-icons.ts
  var SVG_NS = "http://www.w3.org/2000/svg";
  var svgEl = (tag, attrs) => {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  var GLYPHS = {
    apps: "M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z",
    bed: "M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z",
    flight: "M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z",
    pin: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z",
    search: "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
  };
  var createLinkIcon = (spec, opts = {}) => {
    const size = String(opts.size ?? 14);
    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      "aria-hidden": "true",
      focusable: "false",
      style: "flex: none; display: block;"
    });
    if (spec.kind === "glyph") {
      svg.appendChild(svgEl("path", { d: spec.path, fill: opts.mono ? "currentColor" : spec.color }));
      return svg;
    }
    const rect = opts.mono ? { fill: "none", stroke: "currentColor", "stroke-width": "2" } : { fill: spec.color };
    svg.appendChild(svgEl("rect", { x: "1", y: "1", width: "22", height: "22", rx: "6", ...rect }));
    const text = svgEl("text", {
      x: "12",
      y: "12",
      "text-anchor": "middle",
      "dominant-baseline": "central",
      "font-family": "Arial, Helvetica, sans-serif",
      "font-size": spec.letter.length > 1 ? "11" : "15",
      "font-weight": "700",
      fill: opts.mono ? "currentColor" : spec.letterColor ?? "#fff"
    });
    text.textContent = spec.letter;
    svg.appendChild(text);
    return svg;
  };

  // src/lib/hotel-search-ui.ts
  var HOTEL_LINK_ICONS = {
    "hotel-launcher": { kind: "glyph", color: "#c46a2f", path: GLYPHS.apps },
    google: { kind: "glyph", color: "#4285f4", path: GLYPHS.search },
    "google-travel": { kind: "glyph", color: "#1a73e8", path: GLYPHS.bed },
    "google-maps": { kind: "glyph", color: "#ea4335", path: GLYPHS.pin },
    booking: { kind: "badge", color: "#003580", letter: "B" },
    expedia: { kind: "badge", color: "#ffc72c", letter: "E", letterColor: "#191e3b" },
    tripadvisor: { kind: "badge", color: "#00aa6c", letter: "T" },
    super: { kind: "badge", color: "#1f6fff", letter: "S" },
    hostelworld: { kind: "badge", color: "#f25621", letter: "H" },
    airbnb: { kind: "badge", color: "#ff385c", letter: "A" }
  };
  var createHotelLinkIcon = (service, opts) => createLinkIcon(HOTEL_LINK_ICONS[service], opts);
  var buildHotelSearchBarCss = (barSelector, opts = {}) => {
    const border = opts.border ?? "1px solid rgba(26, 26, 26, 0.14)";
    const boxShadow = opts.boxShadow ? `box-shadow: ${opts.boxShadow};` : "";
    const color = opts.color ?? "#1a1a1a";
    const fontSize = opts.fontSize ?? "12px";
    const fontWeight = opts.fontWeight ?? 700;
    const gap = opts.gap ?? "8px";
    const hoverBackground = opts.hoverBackground ?? "#f3f8ff";
    const hoverBorder = opts.hoverBorder ?? "#006ce4";
    const hoverColor = opts.hoverColor ?? "#006ce4";
    const linkGap = opts.linkGap ?? "6px";
    const marginTop = opts.marginTop ?? "12px";
    const minHeight = opts.minHeight ?? "34px";
    const padding = opts.padding ?? "0 12px";
    const transition = opts.transition ? `transition: ${opts.transition};` : "";
    return `
  ${barSelector} {
    display: flex;
    flex-wrap: wrap;
    gap: ${gap};
    margin-top: ${marginTop};
  }

  ${barSelector} a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: ${linkGap};
    min-height: ${minHeight};
    padding: ${padding};
    border-radius: 999px;
    border: ${border};
    background: #fff;
    color: ${color};
    font-size: ${fontSize};
    font-weight: ${fontWeight};
    line-height: 1;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    ${boxShadow}
    ${transition}
  }

  ${barSelector} a:hover {
    border-color: ${hoverBorder};
    color: ${hoverColor};
    background: ${hoverBackground};
  }
`;
  };
  var buildSignature = (links, getLinkText) => {
    return links.map((link) => `${link.service}:${getLinkText(link)}:${link.title}:${link.href}`).join("|");
  };
  var setCompact = (bar, on) => {
    bar.dataset.compact = String(on);
    bar.querySelectorAll(":scope > a").forEach((a) => {
      const label = a.querySelector(":scope > span");
      if (label)
        label.style.display = on ? "none" : "";
      if (on)
        a.setAttribute("aria-label", a.dataset.hsbLabel ?? "");
      else
        a.removeAttribute("aria-label");
    });
  };
  var getLinks = (bar) => Array.from(bar.querySelectorAll(":scope > a"));
  var isWrapping = (bar) => {
    const links = getLinks(bar);
    if (links.length < 2 || !bar.clientWidth)
      return false;
    if (!getComputedStyle(bar).flexDirection.startsWith("row"))
      return false;
    return links[links.length - 1].offsetTop > links[0].offsetTop + 2;
  };
  var getFullWidth = (bar) => {
    const links = getLinks(bar);
    const gap = Number.parseFloat(getComputedStyle(bar).columnGap) || 0;
    return links.reduce((sum, a) => sum + a.offsetWidth, 0) + gap * (links.length - 1);
  };
  var BAR_CLASS = "hotel-search-bar";
  var sweepStrayLinks = (bar, links) => {
    const hrefs = new Set;
    links.forEach((link) => {
      hrefs.add(link.href);
      hrefs.add(new URL(link.href, location.href).href);
    });
    document.querySelectorAll("a[data-hsb-label]").forEach((a) => {
      if (bar.contains(a) || a.closest(`.${BAR_CLASS}`))
        return;
      if (hrefs.has(a.href) || hrefs.has(a.getAttribute("href") ?? ""))
        a.remove();
    });
  };
  var removeDuplicateBars = (bar) => {
    document.querySelectorAll(`[id="${bar.id}"]`).forEach((el) => {
      if (el !== bar)
        el.remove();
    });
  };
  var hasStrayHotelSearchBarLinks = (barId) => {
    if (document.querySelectorAll(`[id="${barId}"]`).length > 1)
      return true;
    return Array.from(document.querySelectorAll("a[data-hsb-label]")).some((a) => !a.closest(`.${BAR_CLASS}`));
  };
  var observedBars = new WeakSet;
  var fitBar = (bar) => {
    const mode = bar.dataset.compactMode;
    if (mode === "true") {
      setCompact(bar, true);
      return;
    }
    if (mode !== "auto")
      return;
    if (!observedBars.has(bar) && typeof ResizeObserver !== "undefined") {
      observedBars.add(bar);
      new ResizeObserver(() => fitBar(bar)).observe(bar);
    }
    if (bar.dataset.compact === "true") {
      if (bar.clientWidth < Number(bar.dataset.fullWidth ?? Infinity))
        return;
      setCompact(bar, false);
    }
    if (isWrapping(bar)) {
      bar.dataset.fullWidth = String(Math.ceil(getFullWidth(bar)));
      setCompact(bar, true);
    }
  };
  var renderHotelSearchBar = (opts) => {
    const existing = document.getElementById(opts.barId);
    const placement = opts.placement ?? "append";
    const getLinkText = opts.getLinkText ?? ((link) => link.label);
    if (!opts.anchor || !opts.links.length) {
      document.querySelectorAll(`[id="${opts.barId}"]`).forEach((el) => el.remove());
      return null;
    }
    let bar = existing;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = opts.barId;
    }
    if (opts.barClassName)
      bar.className = opts.barClassName;
    bar.classList.add(BAR_CLASS);
    bar.style.display = "flex";
    bar.style.flexWrap = "wrap";
    removeDuplicateBars(bar);
    sweepStrayLinks(bar, opts.links);
    if (opts.barAttrs) {
      Object.entries(opts.barAttrs).forEach(([key, value]) => {
        bar.setAttribute(key, value);
      });
    }
    const mode = `${opts.icons ?? "color"}:${opts.compact ?? "auto"}`;
    const signature = `${mode}|${buildSignature(opts.links, getLinkText)}`;
    const expectedParent = placement === "append" ? opts.anchor : opts.anchor.parentElement;
    const isMounted = placement === "append" ? bar.parentElement === opts.anchor : bar.previousElementSibling === opts.anchor && bar.parentElement === expectedParent;
    if (bar.dataset.signature === signature && isMounted) {
      return bar;
    }
    bar.textContent = "";
    bar.dataset.signature = signature;
    const icons = opts.icons ?? "color";
    opts.links.forEach((link) => {
      const a = document.createElement("a");
      a.href = link.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = link.title;
      a.dataset.hsbLabel = getLinkText(link);
      const linkClassName = opts.getLinkClassName?.(link);
      if (linkClassName)
        a.className = linkClassName;
      a.style.display = "inline-flex";
      a.style.alignItems = "center";
      a.style.justifyContent = "center";
      if (icons)
        a.appendChild(createHotelLinkIcon(link.service, { mono: icons === "mono" }));
      const label = document.createElement("span");
      label.textContent = getLinkText(link);
      a.appendChild(label);
      bar.appendChild(a);
    });
    bar.dataset.compactMode = String(icons ? opts.compact ?? "auto" : false);
    setCompact(bar, false);
    if (placement === "append") {
      if (bar.parentElement !== opts.anchor)
        opts.anchor.appendChild(bar);
      fitBar(bar);
      return bar;
    }
    if (!opts.anchor.parentElement) {
      bar.remove();
      return null;
    }
    if (bar.previousElementSibling !== opts.anchor || bar.parentElement !== opts.anchor.parentElement) {
      opts.anchor.parentElement.insertBefore(bar, opts.anchor.nextSibling);
    }
    fitBar(bar);
    return bar;
  };

  // src/lib/page-lifecycle.ts
  var runWhenReady = (fn) => {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  };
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

  // src/lib/postcode.ts
  var CODES = [
    "[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}",
    "[A-Z]\\d[A-Z] ?\\d[A-Z]\\d",
    "[A-Z]\\d[\\dW] ?[A-Z\\d]{4}",
    "[A-Z]{1,2}-\\d{4,5}",
    "\\d{4} ?[A-Z]{2}",
    "\\d{5}-\\d{3,4}",
    "\\d{4}-\\d{3}",
    "\\d{3}-\\d{4}",
    "\\d{2}-\\d{3}",
    "\\d{3} \\d{3}",
    "\\d{3} \\d{2}",
    "\\d{4,7}"
  ].join("|");
  var LEADING = new RegExp(`^(${CODES})(?: |$)`);
  var TRAILING = new RegExp(`(?:^| )(${CODES})$`);
  var REGION_CODE = /^\d{4,6}(?:-\d{4})?$/;
  var SHORT_LEADING = /^\d{3} (?=\D)/;
  var SHORT_TRAILING = /(\D) \d{3}$/;
  var STREET_WORD = / (?:(?:road|rd|street|st|avenue|ave|boulevard|blvd|drive|dr|lane|ln|highway|hwy|parkway|pkwy)\.?(?: [NSEW]{1,2})?$|(?:rue|avenue|boulevard) )/i;
  var isRegionCode = (text) => /^[A-Z]{2,3}$/.test(text);
  var dropRegionCode = (text) => text.replace(/(\p{Ll}\S*)(?: -)? [A-Z]{2,3}$/u, "$1");
  var hasPostcode = (part) => {
    const text = normalizeWhitespace(part);
    return LEADING.test(text) || TRAILING.test(text);
  };
  var parsePart = (raw, index, parts) => {
    const part = normalizeWhitespace(raw);
    const count = parts.length;
    const isLast = index === count - 1;
    const hasLaterCode = parts.slice(index + 1).some(hasPostcode);
    if (/^\d{3,7} /.test(part) && (hasLaterCode || STREET_WORD.test(part))) {
      return { text: part, admin: false, street: true };
    }
    const leading = LEADING.exec(part);
    if (leading) {
      const text = dropRegionCode(part.slice(leading[0].length)).replace(/ \d{1,2}$/, "");
      return { text, admin: false, street: false };
    }
    if (SHORT_LEADING.test(part)) {
      return { text: part.replace(SHORT_LEADING, ""), admin: false, street: false };
    }
    const trailing = TRAILING.exec(part);
    if (trailing) {
      const place = part.slice(0, trailing.index);
      const text = dropRegionCode(place);
      return { text, admin: text === place && REGION_CODE.test(trailing[1] ?? ""), street: false };
    }
    if (index > 0 && isLast && SHORT_TRAILING.test(part)) {
      return { text: part.replace(SHORT_TRAILING, "$1"), admin: false, street: false };
    }
    const street = index === 0 ? count > 1 && /\d/.test(part) : !isLast && /^\d/.test(part);
    return { text: dropRegionCode(part), admin: false, street };
  };
  var parseAddressParts = (parts) => parts.map((part, i) => parsePart(part, i, parts));

  // src/google.com/google-travel-links.helpers.ts
  var ADMIN_AREA_WORDS = /(?:^|[^\p{L}])(?:province|provincia|provincie|provinz|provinsi|state|staat|estado|état|region|región|regione|região|regio|county|comté|condado|district|distrito|distretto|bezirk|prefecture|préfecture|präfektur|prefeitura|department|département|departamento|departement|territory|territoire|territorio|território|parish|paroisse|parroquia|freguesia|oblast|voivodeship|regency|kabupaten|kecamatan|governorate|canton|comune|municipality|municipio|municipalité|gemeente)(?!\p{L})/iu;
  var ADMIN_PREFIX = /^(?:kec|kab|kel|desa|kelurahan|kota adm)\.?\s/iu;
  var looksLikeAdminArea = (value) => {
    return ADMIN_AREA_WORDS.test(value) || ADMIN_PREFIX.test(value) || isRegionCode(value);
  };
  var MONTH_MAP = {
    jan: 0,
    january: 0,
    feb: 1,
    february: 1,
    mar: 2,
    march: 2,
    apr: 3,
    april: 3,
    may: 4,
    jun: 5,
    june: 5,
    jul: 6,
    july: 6,
    aug: 7,
    august: 7,
    sep: 8,
    sept: 8,
    september: 8,
    oct: 9,
    october: 9,
    nov: 10,
    november: 10,
    dec: 11,
    december: 11
  };
  var toIsoDate = (year, month, day) => {
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };
  var DETAIL_TABS = /overview|prices|reviews|photos|about|location/;
  var decodeDetailTab = (ap) => {
    if (!ap)
      return "";
    try {
      const b64 = ap.replace(/-/g, "+").replace(/_/g, "/");
      return atob(b64 + "=".repeat((4 - b64.length % 4) % 4));
    } catch (_e) {
      return "";
    }
  };
  var isGoogleTravelDetailPage = (pathname, search = "") => {
    if (/^\/travel\/(?:[^/]+\/)*entity\//.test(pathname))
      return true;
    if (pathname !== "/travel/search")
      return false;
    const tab = decodeDetailTab(new URLSearchParams(search).get("ap"));
    return tab.startsWith("0\x00") || tab.endsWith("0\x00") || DETAIL_TABS.test(tab);
  };
  var cleanGoogleTravelHotelName = (value) => {
    return normalizeWhitespace(value).replace(/\s+[·•]\s+[\d.,]+\+?\s+\p{L}+$/iu, "").replace(/\s+[-–—]\s+Google hotel search$/i, "").replace(/\s+[-–—]\s+Google hotels?$/i, "").replace(/\s+[-–—]\s+Google Travel$/i, "");
  };
  var cleanGoogleTravelAddress = (value) => {
    return normalizeWhitespace(value).replace(/\s*[•·]\s*/g, " • ").replace(/\s*(?:[•·]\s*)?\+\d[\d\s()-]{5,}.*$/u, "").replace(/\s*[•·]\s*\(?\d[\d\s()-]{5,}$/u, "").trim();
  };
  var parseGoogleTravelLocation = (address) => {
    const parts = cleanGoogleTravelAddress(address).split(",").map((part) => normalizeWhitespace(part)).filter(Boolean);
    if (!parts.length) {
      return { city: "" };
    }
    const last = parts[parts.length - 1] ?? "";
    const country = parts.length > 1 && !hasPostcode(last) ? last : undefined;
    const localParts = country ? parts.slice(0, -1) : parts;
    const cleaned = parseAddressParts(localParts).filter((part) => /\D/.test(part.text) && !part.street && !isRegionCode(part.text));
    const city = [...cleaned].reverse().find((part) => !part.admin && !looksLikeAdminArea(part.text))?.text ?? cleaned.find((part) => !part.admin)?.text.replace(/^(?:kabupaten|kecamatan|kota|kab\.?|kec\.?)\s+/iu, "") ?? cleaned[cleaned.length - 1]?.text ?? "";
    return {
      city,
      country
    };
  };
  var parseGoogleTravelDateLabel = (value, now = new Date) => {
    const match = /^(?:[A-Za-z]{3,9},\s+)?(?<month>[A-Za-z]{3,9})\s+(?<day>\d{1,2})$/u.exec(normalizeWhitespace(value));
    if (!match?.groups)
      return;
    const month = MONTH_MAP[match.groups.month.toLowerCase()];
    const day = Number.parseInt(match.groups.day, 10);
    if (!Number.isInteger(month) || !Number.isInteger(day))
      return;
    const currentYear = now.getFullYear();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const candidates = [currentYear, currentYear + 1].flatMap((year) => {
      const candidate = new Date(Date.UTC(year, month, day));
      if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month || candidate.getUTCDate() !== day) {
        return [];
      }
      return [{ year, utcMs: candidate.getTime() }];
    });
    const upcoming = candidates.find((candidate) => candidate.utcMs >= todayUtc - 86400000);
    const resolved = upcoming ?? candidates[0];
    if (!resolved)
      return;
    return toIsoDate(resolved.year, month, day);
  };
  var parseGoogleTravelDateValue = (value, now = new Date) => {
    const normalized = normalizeWhitespace(value);
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
    if (iso) {
      const year = Number.parseInt(iso[1] ?? "", 10);
      const month = Number.parseInt(iso[2] ?? "", 10) - 1;
      const day = Number.parseInt(iso[3] ?? "", 10);
      const date = new Date(Date.UTC(year, month, day));
      if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
        return;
      }
      return toIsoDate(year, month, day);
    }
    return parseGoogleTravelDateLabel(normalized, now);
  };
  var parseGoogleTravelGuestCount = (value) => {
    const parsed = Number.parseInt(normalizeWhitespace(value), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  };

  // src/google.com/google-travel-links.user.ts
  var STYLE_ID = "google-travel-links-style";
  var BAR_ID = "google-travel-links-bar";
  var CSS = buildHotelSearchBarCss(`#${BAR_ID}`, {
    border: "1px solid #dadce0",
    color: "#202124",
    fontWeight: 600,
    hoverBackground: "#f8fbff",
    hoverBorder: "#1a73e8",
    hoverColor: "#1a73e8",
    marginTop: "10px"
  });
  var LINK_ORDER = [
    "hotel-launcher",
    "booking",
    "expedia",
    "super",
    "tripadvisor",
    "hostelworld",
    "airbnb"
  ];
  var getLocalizedHotelName = () => {
    const value = document.querySelector("[data-localized-name]")?.getAttribute("data-localized-name");
    return value ? cleanGoogleTravelHotelName(value) : "";
  };
  var hasGoogleTravelDetailDom = () => {
    return Boolean(document.querySelector('[role="tab"]#overview') && document.querySelector('[role="tab"]#prices'));
  };
  var getPageHotelName = () => {
    const localized = getLocalizedHotelName();
    if (localized)
      return localized;
    const rawTitle = document.title;
    const cleaned = cleanGoogleTravelHotelName(rawTitle);
    if (cleaned !== rawTitle)
      return cleaned;
    if (hasGoogleTravelDetailDom())
      return cleaned;
    const headings = Array.from(document.querySelectorAll("h1"));
    return headings.some((h) => cleanGoogleTravelHotelName(h.textContent ?? "") === cleaned) ? cleaned : "";
  };
  var getHotelTitleEl = () => {
    const pageHotelName = getPageHotelName();
    const headings = Array.from(document.querySelectorAll("h1"));
    if (pageHotelName) {
      const named = headings.find((heading) => cleanGoogleTravelHotelName(heading.textContent ?? "") === pageHotelName);
      if (named)
        return named;
    }
    const headerHeading = headings.find((heading) => heading.getAttribute("jsname") === "Xmv8Ce");
    if (headerHeading)
      return headerHeading;
    return headings.find((heading) => {
      const text = cleanGoogleTravelHotelName(heading.textContent ?? "");
      return Boolean(text && !["Nearby places"].includes(text));
    }) ?? null;
  };
  var getHeaderAnchor = () => {
    const titleEl = getHotelTitleEl();
    if (!titleEl)
      return null;
    return titleEl.parentElement ?? titleEl;
  };
  var getAddressFromContactSection = () => {
    const heading = Array.from(document.querySelectorAll("h3")).find((el) => {
      const text = el.textContent?.trim() ?? "";
      return text === "Address & contact information" || /^(?:address|adresse|adresa|direcci[oó]n|indirizzo|endere[cç]o|adres)\b/i.test(text);
    });
    if (!heading?.parentElement)
      return "";
    const line = Array.from(heading.parentElement.children).find((child) => {
      if (child === heading)
        return false;
      const text = cleanGoogleTravelAddress(child.textContent ?? "");
      return Boolean(text && text.includes(","));
    });
    if (!line)
      return "";
    const hasComma = (el) => (el.textContent ?? "").includes(",");
    const inner = Array.from(line.querySelectorAll("span, div")).find((el) => hasComma(el) && !Array.from(el.querySelectorAll("*")).some(hasComma));
    return cleanGoogleTravelAddress((inner ?? line).textContent ?? "");
  };
  var getAddressFromHeader = () => {
    const titleEl = getHotelTitleEl();
    if (!titleEl)
      return "";
    const hasComma = (el) => (el.textContent ?? "").includes(",");
    const isCandidate = (el) => {
      const text = cleanGoogleTravelAddress(el.textContent ?? "");
      return Boolean(text && /,\s/.test(text) && text.length < 120 && !/[?!.:]$/.test(text) && !/website|directions|share|check availability|view more photos|review/i.test(text));
    };
    for (let depth = 0, root = titleEl.parentElement;root && depth < 6; depth += 1, root = root.parentElement) {
      const elements = Array.from(root.querySelectorAll("span, div"));
      const isLeaf = (el) => el.children.length === 0 && hasComma(el);
      const beforeBullet = (el) => /^[•·]$/.test(el.nextElementSibling?.textContent?.trim() ?? "");
      const candidate = elements.find((el) => isLeaf(el) && beforeBullet(el) && isCandidate(el)) ?? elements.find((el) => isLeaf(el) && isCandidate(el)) ?? elements.find(isCandidate);
      const text = cleanGoogleTravelAddress(candidate?.textContent ?? "");
      if (text)
        return text;
    }
    return "";
  };
  var getAdults = () => {
    const values = [
      document.querySelector('[jsname="LBceb"] [jsname="yvdD4c"]')?.textContent ?? "",
      ...Array.from(document.querySelectorAll('[jsname="yvdD4c"]')).map((el) => el.textContent ?? ""),
      document.querySelector('[aria-label="Adults"] [jsname="yvdD4c"]')?.textContent ?? "",
      document.querySelector('[aria-label="Adults"] [aria-live="polite"]')?.textContent ?? ""
    ];
    for (const value of values) {
      const parsed = parseGoogleTravelGuestCount(value);
      if (parsed !== undefined)
        return parsed;
    }
    return;
  };
  var getStayDates = (now) => {
    const dataDates = Array.from(new Set(Array.from(document.querySelectorAll('[jsname="PMsmzc"][data-value]')).map((el) => parseGoogleTravelDateValue(el.getAttribute("data-value") ?? "", now)).filter((value) => Boolean(value)))).sort();
    if (dataDates.length >= 2) {
      return { checkin: dataDates[0], checkout: dataDates[dataDates.length - 1] };
    }
    return {
      checkin: parseGoogleTravelDateValue(document.querySelector('input[aria-label="Check-in"]')?.value ?? "", now),
      checkout: parseGoogleTravelDateValue(document.querySelector('input[aria-label="Check-out"]')?.value ?? "", now)
    };
  };
  var getHotelContext = () => {
    const propertyName = getPageHotelName() || cleanGoogleTravelHotelName(getHotelTitleEl()?.textContent ?? "");
    const address = getAddressFromContactSection() || getAddressFromHeader();
    const { city, country } = parseGoogleTravelLocation(address);
    const now = new Date;
    const { checkin, checkout } = getStayDates(now);
    return {
      source: "google-travel",
      propertyName,
      city,
      country,
      address: address || undefined,
      checkin,
      checkout,
      guests: getAdults()
    };
  };
  var getShortcutLinks = (context) => {
    const links = buildHotelSearchLinks(context);
    return LINK_ORDER.map((service) => links.find((link) => link.service === service)).filter((link) => Boolean(link));
  };
  var removeBars = () => {
    document.querySelectorAll(`[id="${BAR_ID}"]`).forEach((el) => el.remove());
  };
  var ensureTravelLinks = () => {
    if (!isGoogleTravelDetailPage(location.pathname, location.search) && !hasGoogleTravelDetailDom()) {
      removeBars();
      return false;
    }
    const anchor = getHeaderAnchor();
    const context = getHotelContext();
    if (!anchor || !context.propertyName || !context.address && !context.city) {
      removeBars();
      return false;
    }
    const links = getShortcutLinks(context);
    if (!links.length) {
      removeBars();
      return false;
    }
    injectCSS(STYLE_ID, CSS);
    return Boolean(renderHotelSearchBar({
      anchor,
      barId: BAR_ID,
      links,
      placement: "after"
    }));
  };
  var lastSignature = "";
  var getSignature = () => `${location.href}|${document.title}`;
  var isBarCurrent = () => {
    const bar = document.getElementById(BAR_ID);
    return Boolean(bar?.isConnected && lastSignature === getSignature() && !hasStrayHotelSearchBarLinks(BAR_ID));
  };
  var ensureTravelLinksOnce = () => {
    lastSignature = getSignature();
    return ensureTravelLinks();
  };
  var main = () => {
    ensureTravelLinksOnce();
    const observer = observeDomChanges(ensureTravelLinksOnce, {
      root: document.body,
      debounceMs: 150,
      shouldRun: (mutations) => !isBarCurrent() && mutations.some((mutation) => mutation.addedNodes.length > 0)
    });
    observer.observe(document.body, { childList: true, subtree: true });
    watchLocationChange(() => {
      window.setTimeout(() => {
        ensureTravelLinksOnce();
      }, 80);
    }, { debounceMs: 120 });
  };
  runWhenReady(main);
})();
