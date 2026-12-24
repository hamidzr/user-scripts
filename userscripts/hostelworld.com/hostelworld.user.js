// ==UserScript==
// @name                 Hostelworld Enhancer
// @author               AZ
// @description          review-aware listing scores with score/value sorting and a min-reviews filter, review search panel with live regex filter + quick search buttons
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/hostelworld.com/hostelworld.user.js
// @grant                none
// @license              MIT
// @match                https://www.hostelworld.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-start
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/hostelworld.com/hostelworld.user.js
// @version              2.3.9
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

  // src/hostelworld.com/hostelworld.user.ts
  var exports_hostelworld_user = {};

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

  // src/lib/text.ts
  var escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  var escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var safeDecodeURIComponent = (text) => {
    try {
      return decodeURIComponent(text);
    } catch (_e) {
      return text;
    }
  };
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

  // src/hostelworld.com/hostelworld.css
  var hostelworld_default = `#hw-review-search-btn {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 99999;
  background: #ff6600;
  color: #fff;
  border: none;
  border-radius: 6px;
  padding: 10px 16px;
  font:
    600 13px/1 system-ui,
    sans-serif;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
  transition: background 0.15s;
}
#hw-review-search-btn:hover {
  background: #e05500;
}
#hw-review-search-panel {
  position: fixed;
  top: 0;
  right: 0;
  width: min(520px, 100vw);
  height: 100vh;
  z-index: 99998;
  background: #1a1a1a;
  color: #e8e8e8;
  display: flex;
  flex-direction: column;
  font:
    13px/1.4 system-ui,
    sans-serif;
  box-shadow: -4px 0 24px rgba(0, 0, 0, 0.5);
  transform: translateX(100%);
  transition: transform 0.25s ease;
}
#hw-review-search-panel.open {
  transform: translateX(0);
}
.hw-rs-header {
  padding: 14px 16px 10px;
  background: #111;
  border-bottom: 1px solid #333;
  flex-shrink: 0;
}
.hw-rs-header h2 {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #ff6600;
}
.hw-rs-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hw-rs-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.hw-rs-input {
  flex: 1;
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 4px;
  color: #e8e8e8;
  padding: 6px 10px;
  font:
    13px system-ui,
    sans-serif;
  outline: none;
}
.hw-rs-input:focus {
  border-color: #ff6600;
}
.hw-rs-input.error {
  border-color: #e55;
  background: #2a1a1a;
}
.hw-rs-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 20px;
  white-space: nowrap;
  font-weight: 600;
}
.hw-rs-badge.match {
  background: #2a4a2a;
  color: #6f6;
}
.hw-rs-badge.total {
  background: #2a2a3a;
  color: #aaf;
}
.hw-rs-progress {
  font-size: 11px;
  color: #888;
  padding: 4px 0 0;
}
.hw-rs-progress-bar {
  height: 3px;
  background: #333;
  border-radius: 2px;
  margin-top: 4px;
  overflow: hidden;
}
.hw-rs-progress-fill {
  height: 100%;
  background: #ff6600;
  transition: width 0.15s;
}
.hw-rs-options {
  display: flex;
  gap: 12px;
  font-size: 11px;
  color: #aaa;
}
.hw-rs-options label {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  user-select: none;
}
.hw-rs-options input[type='checkbox'] {
  accent-color: #ff6600;
}
.hw-rs-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}
.hw-rs-list::-webkit-scrollbar {
  width: 6px;
}
.hw-rs-list::-webkit-scrollbar-track {
  background: transparent;
}
.hw-rs-list::-webkit-scrollbar-thumb {
  background: #444;
  border-radius: 3px;
}
.hw-rs-empty {
  padding: 32px 16px;
  text-align: center;
  color: #666;
  font-size: 12px;
}
.hw-rv {
  background: #242424;
  border: 1px solid #333;
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 6px;
}
.hw-rv-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  flex-wrap: wrap;
}
.hw-rv-score {
  font-weight: 700;
  font-size: 13px;
  padding: 2px 7px;
  border-radius: 4px;
  color: #fff;
  flex-shrink: 0;
}
.hw-rv-nick {
  font-weight: 600;
  font-size: 12px;
  color: #ccc;
}
.hw-rv-nat {
  font-size: 11px;
  color: #888;
}
.hw-rv-date {
  font-size: 11px;
  color: #666;
  margin-left: auto;
}
.hw-rv-text {
  font-size: 12px;
  color: #ddd;
  line-height: 1.5;
}
.hw-rv-text mark {
  background: rgba(255, 165, 0, 0.35);
  color: #ffcc66;
  border-radius: 2px;
  padding: 0 1px;
}
.hw-rs-close {
  background: none;
  border: none;
  color: #888;
  font-size: 18px;
  cursor: pointer;
  padding: 0 4px;
  line-height: 1;
  position: absolute;
  top: 12px;
  right: 12px;
}
.hw-rs-close:hover {
  color: #ccc;
}
.hw-rs-load-btn {
  width: 100%;
  background: #ff6600;
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 8px;
  font: 600 12px system-ui;
  cursor: pointer;
  margin-top: 4px;
}
.hw-rs-load-btn:disabled {
  background: #555;
  cursor: not-allowed;
}
.hw-rs-load-btn:not(:disabled):hover {
  background: #e05500;
}
.hw-rs-sort {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 4px;
  color: #e8e8e8;
  padding: 5px 8px;
  font: 12px system-ui;
  cursor: pointer;
}
#hw-search-bar {
  position: fixed;
  bottom: 62px;
  right: 20px;
  z-index: 99999;
  display: flex;
  flex-direction: column;
  gap: 5px;
  align-items: flex-end;
}
.hw-sb-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 20px;
  border: none;
  font:
    600 11px/1 system-ui,
    sans-serif;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.3);
  transition:
    opacity 0.15s,
    transform 0.15s;
  color: #fff;
}
.hw-sb-btn:hover {
  opacity: 0.85;
  transform: translateX(-2px);
}
.hw-sb-btn-launcher {
  background: #c46a2f;
}
.hw-sb-btn-google {
  background: #4285f4;
}
.hw-sb-btn-travel {
  background: #1a73e8;
}
.hw-sb-btn-maps {
  background: #34a853;
}
.hw-sb-btn-booking {
  background: #003580;
}
.hw-sb-btn-expedia {
  background: #191e3b;
}
.hw-sb-btn-super {
  background: #1f6fff;
}
.hw-sb-btn-tripadv {
  background: #00aa6c;
}
.hw-sb-btn-airbnb {
  background: #ff385c;
}

.hw-score-pill {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 999px;
  color: #000;
  font:
    800 11px/1.4 system-ui,
    sans-serif;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
  white-space: nowrap;
}

.property-card-container .rating:has(.hw-score-pill) {
  flex-wrap: wrap;
  row-gap: 4px;
}
`;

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

  // src/lib/store.ts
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

  // src/lib/min-reviews.ts
  var MIN_REVIEWS_HIDDEN_CLASS = "lb-min-reviews-hidden";
  var MIN_REVIEWS_STYLE_ID = "lb-min-reviews-style";
  var parseMinReviews = (value) => {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  };
  var minReviewsStoreKey = (sortStoreKey) => `${sortStoreKey}-min-reviews`;
  var readMinReviews = (sortStoreKey) => parseMinReviews(readTextStore(minReviewsStoreKey(sortStoreKey), ""));
  var writeMinReviews = (sortStoreKey, minReviews) => {
    writeTextStore(minReviewsStoreKey(sortStoreKey), minReviews > 0 ? String(minReviews) : "");
  };
  var passesMinReviews = (reviewCount, minReviews) => minReviews <= 0 || reviewCount === null || reviewCount >= minReviews;
  var ensureMinReviewsStyle = () => {
    injectCSS(MIN_REVIEWS_STYLE_ID, `.${MIN_REVIEWS_HIDDEN_CLASS} { display: none !important; }`);
  };
  var setMinReviewsHidden = (el, hidden) => {
    el.classList.toggle(MIN_REVIEWS_HIDDEN_CLASS, hidden);
  };

  // src/lib/scoring.ts
  var clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  var boundedMeanLB = (mean, reviewCount, lo, hi, z = 1.645) => {
    if (!mean || !reviewCount)
      return 0;
    const p = clip((mean - lo) / (hi - lo), 0, 1);
    const n = reviewCount;
    const z2 = z * z;
    const numerator = p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
    return numerator / (1 + z2 / n);
  };
  var avgRanks = (values) => {
    const N = values.length;
    if (N === 0)
      return [];
    if (N === 1)
      return [0];
    const indexed = values.map((v, i) => ({ v, i }));
    indexed.sort((a, b) => a.v - b.v);
    const ranks = new Array(N);
    let pos = 0;
    while (pos < N) {
      let end = pos + 1;
      while (end < N && indexed[end].v === indexed[pos].v)
        end++;
      const avg = (pos + end - 1) / 2;
      for (let k = pos;k < end; k++)
        ranks[indexed[k].i] = avg;
      pos = end;
    }
    return ranks;
  };
  var scoreToScale = (score, lo, hi) => lo + (hi - lo) * score;
  var scoreToStars = (score) => scoreToScale(score, 1, 5);
  var computeReviewFinalScore = (lb, rel) => 0.75 * lb + 0.25 * rel;
  var scoreLowerBoundEntries = (entries) => {
    if (!entries.length)
      return [];
    const ranks = avgRanks(entries.map((entry) => entry.lb));
    const total = entries.length;
    return entries.map((entry, index) => {
      const rel = total <= 1 ? 0.5 : ranks[index] / (total - 1);
      const final = computeReviewFinalScore(entry.lb, rel);
      return {
        ...entry,
        rel,
        final,
        finalStars: scoreToStars(final)
      };
    });
  };
  var scoreScaledRatingEntries = (entries, lo, hi) => scoreLowerBoundEntries(entries.map((entry) => ({
    ...entry,
    lb: boundedMeanLB(entry.rating, entry.reviewCount, lo, hi)
  })));
  var median = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  var PRICE_SHIFT_PER_DOUBLING = 0.0375;
  var PRICE_SHIFT_CAP = 0.125;
  var priceShift = (ratio) => {
    if (ratio === null || ratio <= 0)
      return 0;
    const shift = -PRICE_SHIFT_PER_DOUBLING * Math.log2(ratio);
    return clip(shift, -PRICE_SHIFT_CAP, PRICE_SHIFT_CAP);
  };
  var medianPriceRatios = (prices, minPeers = 3) => {
    const known = prices.filter((price) => price !== null && price > 0);
    if (known.length < minPeers)
      return prices.map(() => null);
    const mid = median(known);
    return prices.map((price) => price !== null && price > 0 ? price / mid : null);
  };
  var getColorForScore = (score, maxChannel = 255) => {
    const max = Number.isFinite(maxChannel) ? Math.round(clip(maxChannel, 0, 255)) : 255;
    const s = Number.isNaN(score) ? 0 : clip(score, 0, 1);
    let r, g;
    if (s < 0.5) {
      r = max;
      g = Math.round(s * 2 * max);
    } else {
      r = Math.round((1 - (s - 0.5) * 2) * max);
      g = max;
    }
    return `rgb(${r}, ${g}, 0)`;
  };
  var parseReviewCount = (str) => {
    if (!str)
      return 0;
    const trimmed = str.trim();
    const multiplier = /m/i.test(trimmed) ? 1e6 : /k/i.test(trimmed) ? 1000 : 1;
    return Math.round(parseFloat(trimmed.replace(/[,kKmM]/g, "")) * multiplier);
  };

  // src/lib/listing-sort.ts
  var LISTING_SORT_MODES = [
    { id: "site", label: "Site order" },
    { id: "score", label: "Score" },
    { id: "value", label: "Score + price" }
  ];
  var parseListingSortMode = (value) => LISTING_SORT_MODES.find((mode) => mode.id === value)?.id ?? "site";
  var readListingSortMode = (storeKey) => parseListingSortMode(readTextStore(storeKey, "site"));
  var listingSortValue = (lb, priceRatio, mode) => {
    if (lb === null)
      return null;
    return mode === "value" ? lb + priceShift(priceRatio) : lb;
  };
  var computeChildOrder = (children) => {
    const sortableIndexes = children.flatMap((child, i) => child.isRow && !child.pinned ? [i] : []);
    const firstSortable = sortableIndexes[0] ?? children.length;
    const ranked = sortableIndexes.slice().sort((a, b) => {
      const va = children[a].value;
      const vb = children[b].value;
      if (va === null || vb === null)
        return va === vb ? a - b : va === null ? 1 : -1;
      return vb - va || a - b;
    });
    const sortableSet = new Set(sortableIndexes);
    const sequence = [
      ...children.flatMap((_, i) => i < firstSortable ? [i] : []),
      ...ranked,
      ...children.flatMap((_, i) => i >= firstSortable && !sortableSet.has(i) ? [i] : [])
    ];
    const orders = new Array(children.length);
    sequence.forEach((index, position) => {
      orders[index] = position;
    });
    return orders;
  };
  var ORDER_ATTR = "data-lb-sort";
  var FLEX_ATTR = "data-lb-sort-flex";
  var CONTROL_STYLE_ID = "lb-listing-sort-style";
  var CONTROL_CSS = `
  .lb-listing-sort {
    position: fixed;
    left: 16px;
    bottom: 16px;
    z-index: 2147483000;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid rgba(0, 0, 0, 0.15);
    border-radius: 999px;
    background: #fff;
    color: #1a1a1a;
    font: 600 12px/1.2 system-ui, sans-serif;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  }

  .lb-listing-sort select {
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .lb-listing-sort input[type='number'] {
    width: 64px;
    padding: 2px 4px;
    border: 1px solid rgba(0, 0, 0, 0.2);
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .lb-listing-sort .lb-listing-hidden {
    color: #666;
    font-weight: 600;
    white-space: nowrap;
  }
`;
  var containsCard = (el, cardSel) => el.matches(cardSel) || el.querySelector(cardSel) !== null;
  var findRow = (card, cardSel) => {
    let el = card;
    while (el.parentElement && el.parentElement !== document.body) {
      const parent = el.parentElement;
      let cardChildren = 0;
      for (const child of Array.from(parent.children)) {
        if (containsCard(child, cardSel) && ++cardChildren >= 2)
          return el;
      }
      el = parent;
    }
    return null;
  };
  var setOrder = (el, order) => {
    if (el.style.order !== order)
      el.style.order = order;
    if (!el.hasAttribute(ORDER_ATTR))
      el.setAttribute(ORDER_ATTR, "");
  };
  var clearOrder = () => {
    document.querySelectorAll(`[${ORDER_ATTR}]`).forEach((el) => {
      el.style.order = "";
      el.removeAttribute(ORDER_ATTR);
    });
    document.querySelectorAll(`[${FLEX_ATTR}]`).forEach((el) => {
      el.style.display = "";
      el.style.flexDirection = "";
      el.removeAttribute(FLEX_ATTR);
    });
  };
  var ensureOrderable = (container) => {
    if (container.hasAttribute(FLEX_ATTR))
      return true;
    const display = getComputedStyle(container).display;
    if (/flex|grid/.test(display))
      return true;
    if (display !== "block")
      return false;
    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.setAttribute(FLEX_ATTR, "");
    return true;
  };
  var applyListingOrder = (cards, cardSel, mode) => {
    if (mode === "site") {
      clearOrder();
      return;
    }
    const rowValues = new Map;
    const pinnedRows = new Set;
    cards.forEach(({ card, value, pinned }) => {
      const row = findRow(card, cardSel);
      if (!row)
        return;
      if (pinned)
        pinnedRows.add(row);
      const prev = rowValues.get(row);
      rowValues.set(row, prev === undefined || prev === null ? value : Math.max(prev, value ?? prev));
    });
    const containers = new Set(Array.from(rowValues.keys()).flatMap((row) => row.parentElement ? [row.parentElement] : []));
    containers.forEach((container) => {
      if (!ensureOrderable(container))
        return;
      const children = Array.from(container.children);
      const orders = computeChildOrder(children.map((child) => ({
        isRow: rowValues.has(child),
        value: rowValues.get(child) ?? null,
        pinned: pinnedRows.has(child)
      })));
      children.forEach((child, i) => setOrder(child, String(orders[i])));
    });
  };
  var applyListingCardVisibility = (cards, cardSel) => {
    document.querySelectorAll(`.${MIN_REVIEWS_HIDDEN_CLASS}`).forEach((el) => el.classList.remove(MIN_REVIEWS_HIDDEN_CLASS));
    const hiddenCards = new Set(cards.filter((entry) => entry.hidden).map((entry) => entry.card));
    const rowsToHide = new Set;
    cards.forEach(({ card, hidden }) => {
      if (!hidden)
        return;
      const row = findRow(card, cardSel);
      if (row) {
        const rowCards = [
          ...row.matches(cardSel) ? [row] : [],
          ...Array.from(row.querySelectorAll(cardSel))
        ];
        const onlyHiddenCards = rowCards.length > 0 && rowCards.every((rowCard) => hiddenCards.has(rowCard)) && Array.from(row.children).every((child) => rowCards.some((rowCard) => child === rowCard || child.contains(rowCard)));
        if (onlyHiddenCards) {
          rowsToHide.add(row);
          return;
        }
      }
      setMinReviewsHidden(card, true);
    });
    rowsToHide.forEach((row) => setMinReviewsHidden(row, true));
  };
  var ensureListingSortControl = (storeKey, onChange) => {
    const id = `${storeKey}-control`;
    if (document.getElementById(id))
      return;
    injectCSS(CONTROL_STYLE_ID, CONTROL_CSS);
    const label = document.createElement("label");
    label.id = id;
    label.className = "lb-listing-sort";
    label.append("Sort by");
    const select = document.createElement("select");
    LISTING_SORT_MODES.forEach((mode) => {
      const option = document.createElement("option");
      option.value = mode.id;
      option.textContent = mode.label;
      select.appendChild(option);
    });
    select.value = readListingSortMode(storeKey);
    select.addEventListener("change", () => {
      writeTextStore(storeKey, select.value);
      onChange();
    });
    label.appendChild(select);
    const minInput = document.createElement("input");
    minInput.type = "number";
    minInput.id = `${id}-min-reviews`;
    minInput.min = "0";
    minInput.step = "10";
    minInput.placeholder = "Any";
    minInput.setAttribute("aria-label", "Minimum reviews");
    const savedMin = readMinReviews(storeKey);
    minInput.value = savedMin > 0 ? String(savedMin) : "";
    minInput.addEventListener("change", () => {
      const minReviews = parseMinReviews(minInput.value);
      minInput.value = minReviews > 0 ? String(minReviews) : "";
      writeMinReviews(storeKey, minReviews);
      onChange();
    });
    const hiddenCount = document.createElement("span");
    hiddenCount.id = `${id}-min-reviews-hidden`;
    hiddenCount.className = "lb-listing-hidden";
    label.append("Min reviews", minInput, hiddenCount);
    document.body.appendChild(label);
  };
  var removeListingSortControl = (storeKey) => {
    document.getElementById(`${storeKey}-control`)?.remove();
  };
  var setListingHiddenCount = (storeKey, count) => {
    const el = document.getElementById(`${storeKey}-control-min-reviews-hidden`);
    if (!el)
      return;
    const text = count > 0 ? `(${count} hidden)` : "";
    if (el.textContent !== text)
      el.textContent = text;
  };

  // src/lib/score-pill.ts
  var setTextIfChanged = (el, text) => {
    if (el.textContent !== text)
      el.textContent = text;
  };
  var setAttrIfChanged = (el, name, value) => {
    if (el.getAttribute(name) !== value)
      el.setAttribute(name, value);
  };
  var upsertScorePill = (container, insert, opts) => {
    let pill = container.querySelector(`.${opts.className}`);
    if (!pill) {
      pill = document.createElement("span");
      pill.className = opts.className;
      insert(pill);
    }
    setTextIfChanged(pill, opts.text);
    setAttrIfChanged(pill, "title", opts.title);
    setAttrIfChanged(pill, "style", `background: ${getColorForScore(opts.rel)}`);
    return pill;
  };

  // src/hostelworld.com/hostelworld-score.ts
  var PILL_CLASS = "hw-score-pill";
  var SORT_STORE_KEY = "lb-sort-hostelworld";
  var sels = {
    card: "a.property-card-container",
    rating: ".property-rating .rating",
    score: ".score",
    reviews: ".num-reviews",
    price: "strong.notranslate"
  };
  var parsePropertyId = (href) => {
    const match = href.match(/\/hostels\/p\/(\d+)|\/hosteldetails\.php\/[^/]+\/[^/]+\/(\d+)/);
    return match?.[1] ?? match?.[2] ?? null;
  };
  var parseCardRating = (scoreText, reviewsText) => {
    const rating = Number.parseFloat(scoreText);
    const reviewCount = parseReviewCount(reviewsText.replace(/[()\s]/g, ""));
    if (!Number.isFinite(rating) || rating <= 0 || !reviewCount)
      return null;
    return { rating, reviewCount };
  };
  var parsePrice = (text) => {
    const match = text.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    const amount = match ? Number.parseFloat(match[1]) : Number.NaN;
    return Number.isFinite(amount) && amount > 0 ? amount : null;
  };
  var readCardPrice = (card) => {
    const prices = Array.from(card.querySelectorAll(sels.price), (el) => parsePrice(el.textContent ?? "")).filter((price) => price !== null);
    return prices.length ? Math.min(...prices) : null;
  };
  var toRating = (lb) => scoreToScale(lb, 1, 10).toFixed(1);
  var readCard = (card) => {
    const key = parsePropertyId(card.href);
    const anchor = card.querySelector(sels.rating);
    if (!key || !anchor)
      return null;
    const parsed = parseCardRating(anchor.querySelector(sels.score)?.textContent ?? "", anchor.querySelector(sels.reviews)?.textContent ?? "");
    return parsed ? { key, ...parsed, anchors: [anchor] } : null;
  };
  var scoreCards = () => {
    ensureMinReviewsStyle();
    const cardsByKey = new Map;
    const byKey = new Map;
    document.querySelectorAll(sels.card).forEach((card) => {
      const key = parsePropertyId(card.href);
      if (key)
        cardsByKey.set(key, [...cardsByKey.get(key) ?? [], card]);
      const entry = readCard(card);
      if (!entry)
        return;
      const existing = byKey.get(entry.key);
      if (existing)
        existing.anchors.push(...entry.anchors);
      else
        byKey.set(entry.key, entry);
    });
    const keys = Array.from(cardsByKey.keys());
    const minReviews = readMinReviews(SORT_STORE_KEY);
    const failingKeys = new Set(keys.filter((key) => {
      const entry = byKey.get(key);
      return entry !== undefined && !passesMinReviews(entry.reviewCount, minReviews);
    }));
    applyListingCardVisibility(Array.from(cardsByKey.entries()).flatMap(([key, keyCards]) => keyCards.map((card) => ({ card, hidden: failingKeys.has(key) }))), sels.card);
    const consideredKeys = keys.filter((key) => !failingKeys.has(key));
    const ratios = medianPriceRatios(consideredKeys.map((key) => readCardPrice((cardsByKey.get(key) ?? [])[0])));
    const ratioByKey = new Map(consideredKeys.map((key, i) => [key, ratios[i]]));
    const scores = scoreScaledRatingEntries(Array.from(byKey.values()).filter((entry) => !failingKeys.has(entry.key)), 1, 10);
    scores.forEach((score) => {
      const ratio = ratioByKey.get(score.key) ?? null;
      const title = `${score.rating.toFixed(1)} Hostelworld rating | ${score.reviewCount.toLocaleString()} reviews | ` + `95% lower bound: ${toRating(score.lb)} | page rank: ${score.rel.toFixed(3)}` + (ratio === null ? "" : ` | lowest price: ${ratio.toFixed(2)}x page median`);
      score.anchors.forEach((anchor) => {
        upsertScorePill(anchor, (pill) => anchor.appendChild(pill), {
          className: PILL_CLASS,
          text: `Score ${toRating(score.lb)}`,
          title,
          rel: score.rel
        });
      });
    });
    if (byKey.size >= 1) {
      ensureListingSortControl(SORT_STORE_KEY, scoreCards);
      setListingHiddenCount(SORT_STORE_KEY, failingKeys.size);
    } else {
      removeListingSortControl(SORT_STORE_KEY);
    }
    if (scores.length < 2)
      return;
    const mode = readListingSortMode(SORT_STORE_KEY);
    const lbByKey = new Map(scores.map((score) => [score.key, score.lb]));
    const sortable = consideredKeys.flatMap((key) => {
      const value = listingSortValue(lbByKey.get(key) ?? null, ratioByKey.get(key) ?? null, mode);
      return (cardsByKey.get(key) ?? []).map((card) => ({ card, value }));
    });
    applyListingOrder(sortable, sels.card, mode);
  };
  var startCardScores = () => {
    scoreCards();
    observeDomChanges(scoreCards, { root: document.body, debounceMs: 300 }).observe();
  };

  // src/hostelworld.com/hostelworld.helpers.ts
  var isHostelworldPropertyPath = (pathname) => {
    return /\/pwa\/hosteldetails\.php\//.test(pathname) || /\/hostels\/p\/\d+\//.test(pathname);
  };
  var highlightText = (text, regex) => {
    if (!regex)
      return escapeHtml(text);
    const parts = [];
    let last = 0;
    let m;
    regex.lastIndex = 0;
    while ((m = regex.exec(text)) !== null) {
      if (m[0].length === 0) {
        if (!regex.global)
          break;
        regex.lastIndex += 1;
        continue;
      }
      parts.push(escapeHtml(text.slice(last, m.index)));
      parts.push(`<mark>${escapeHtml(m[0])}</mark>`);
      last = m.index + m[0].length;
      if (!regex.global)
        break;
    }
    parts.push(escapeHtml(text.slice(last)));
    return parts.join("");
  };
  var createGenerations = () => {
    let current = 0;
    return {
      begin: () => {
        current += 1;
        const gen = current;
        return () => gen === current;
      },
      invalidate: () => {
        current += 1;
      }
    };
  };
  var BATCH = 4;
  var loadReviewPages = async (fetchPage, state, isCurrent, onProgress) => {
    const first = await fetchPage(1);
    if (!isCurrent())
      return false;
    state.totalReviews = first.pagination?.totalNumberOfItems ?? first.totalReviews ?? first.count ?? 0;
    state.totalPages = first.pagination?.numberOfPages ?? Math.ceil(state.totalReviews / ((first.reviews || []).length || 10));
    state.reviews = first.reviews || [];
    state.loadedPages = 1;
    onProgress();
    for (let p = 2;p <= state.totalPages; p += BATCH) {
      const batch = [];
      for (let i = 0;i < BATCH && p + i <= state.totalPages; i++)
        batch.push(fetchPage(p + i));
      const results = await Promise.all(batch);
      if (!isCurrent())
        return false;
      for (const r of results) {
        state.reviews.push(...r.reviews || []);
        state.loadedPages++;
      }
      onProgress();
    }
    return true;
  };
  var pickJsonLdCountry = (value) => {
    if (typeof value === "string")
      return value.trim();
    if (value && typeof value === "object") {
      const name = value.name;
      if (typeof name === "string")
        return name.trim();
    }
    return "";
  };
  var lastPathId = (value) => {
    let path = value;
    try {
      path = new URL(value, "https://www.hostelworld.com").pathname;
    } catch (_e) {}
    const ids = path.match(/\/(\d+)(?=\/|$)/g);
    return ids ? ids[ids.length - 1].slice(1) : null;
  };
  var jsonLdMatchesProperty = (record, propId) => {
    if (!propId || !record || typeof record !== "object")
      return true;
    const rec = record;
    for (const ref of [rec.url, rec["@id"]]) {
      if (typeof ref !== "string")
        continue;
      const id = lastPathId(ref);
      if (id && id !== propId)
        return false;
    }
    return true;
  };
  var extractCountryFromText = (text, city) => {
    if (!city || !text)
      return "";
    const cityLine = text.match(new RegExp(`${escapeRegExp(city)},\\s*([^\\n]+?)\\s+View Map`));
    if (cityLine?.[1])
      return cityLine[1].trim();
    const citySentence = text.match(new RegExp(`\\b${escapeRegExp(city)}\\s+([^\\n,.]+?)\\s+provides`, "i"));
    return citySentence?.[1]?.trim() ?? "";
  };
  var orderLinksByService = (links, order) => order.map((service) => links.find((link) => link.service === service)).filter((link) => Boolean(link));
  var parseGuests = (value) => {
    const n = Number.parseInt(value ?? "1", 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  };

  // src/hostelworld.com/hostelworld.user.ts
  var PANEL_ID = "hw-review-search-panel";
  var HW_STYLE_ID = "hw-review-search-style";
  var BTN_ID = "hw-review-search-btn";
  var SEARCH_BAR_ID = "hw-search-bar";
  var getPropertyId = () => {
    const m = window.location.pathname.match(/\/(\d+)(?:$|[?#/])/);
    return m ? m[1] : null;
  };
  var slugToWords = (value) => safeDecodeURIComponent(value).replace(/-/g, " ").replace(/\s+/g, " ").trim();
  var getNameAndCityFromUrl = () => {
    const m = window.location.pathname.match(/hosteldetails\.php\/([^/]+)\/([^/]+)\/\d+/);
    if (!m)
      return { name: "", city: "" };
    return {
      name: slugToWords(m[1]),
      city: slugToWords(m[2])
    };
  };
  var cleanPropertyName = (value) => value.replace(/\s*[|,-]\s*Hostelworld.*$/i, "").replace(/\s+-\s+Hostelworld.*$/i, "").replace(/\s+/g, " ").trim();
  var parseJsonRecord = (value) => {
    if (!value || typeof value !== "object")
      return null;
    const rec = value;
    const address = rec.address && typeof rec.address === "object" ? rec.address : null;
    const name = typeof rec.name === "string" ? cleanPropertyName(rec.name) : "";
    const city = typeof address?.addressLocality === "string" ? address.addressLocality.trim() : "";
    const country = pickJsonLdCountry(address?.addressCountry);
    return name || city || country ? { name, city, country } : null;
  };
  var getPropertyDetails = () => {
    const propId = getPropertyId();
    const fromUrl = getNameAndCityFromUrl();
    const h1 = cleanPropertyName(document.querySelector("h1")?.textContent?.trim() || "");
    const ogTitle = cleanPropertyName(document.querySelector('meta[property="og:title"]')?.content || "");
    const title = cleanPropertyName(document.title);
    const pageName = h1 || ogTitle || title || fromUrl.name;
    let fallback = null;
    for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        const parsed = JSON.parse(script.textContent || "");
        const records = Array.isArray(parsed) ? parsed : typeof parsed === "object" && parsed && ("@graph" in parsed) ? parsed["@graph"] ?? [] : [parsed];
        for (const record of records) {
          if (!jsonLdMatchesProperty(record, propId))
            continue;
          const details = parseJsonRecord(record);
          if (!details)
            continue;
          const merged = {
            name: pageName || details.name || fromUrl.name,
            city: details.city || fromUrl.city,
            country: details.country
          };
          if (merged.city)
            return merged;
          fallback ??= merged;
        }
      } catch (_e) {}
    }
    return fallback ?? { name: pageName, city: fromUrl.city, country: "" };
  };
  var countryCache = new Map;
  var getCountry = (city) => {
    if (!city)
      return "";
    const key = `${getPropertyId() ?? ""}|${city}`;
    const cached = countryCache.get(key);
    if (cached !== undefined)
      return cached;
    const country = extractCountryFromText(document.body?.innerText ?? "", city);
    if (country || document.readyState === "complete")
      countryCache.set(key, country);
    return country;
  };
  var reviewsUrl = (propId, page, allLangs) => `https://prod.apigee.hostelworld.com/legacy-hwapi-service/2.2/properties/${propId}/reviews/` + `?sort=-date&allLanguages=${allLangs ? "true" : "false"}&page=${page}&monthCount=36&application=web`;
  var fetchPage = async (propId, page, allLangs) => {
    const resp = await fetch(reviewsUrl(propId, page, allLangs));
    if (!resp.ok)
      throw new Error(`HTTP ${resp.status}`);
    return resp.json();
  };
  var injectHwStyles = () => {
    injectCSS(HW_STYLE_ID, hostelworld_default);
  };
  var scoreColor = (v) => {
    if (v >= 80)
      return "#2d7a2d";
    if (v >= 60)
      return "#6a7a1a";
    if (v >= 40)
      return "#7a4a1a";
    return "#7a1a1a";
  };
  var renderCard = (rv, regex) => {
    const score = rv.rating?.overall ?? rv.rating?.value ?? 0;
    const color = scoreColor(score);
    const text = rv.notes || "";
    const nick = rv.user?.nickname || "anon";
    const nat = rv.user?.nationality?.name || "";
    const date = rv.date ? rv.date.substring(0, 7) : "";
    const body = text ? highlightText(text, regex) : '<span style="color:#555">no text</span>';
    return `
    <div class="hw-rv">
      <div class="hw-rv-meta">
        <span class="hw-rv-score" style="background:${color}">${(score / 10).toFixed(1)}</span>
        <span class="hw-rv-nick">${escapeHtml(nick)}</span>
        ${nat ? `<span class="hw-rv-nat">${escapeHtml(nat)}</span>` : ""}
        <span class="hw-rv-date">${escapeHtml(date)}</span>
      </div>
      <div class="hw-rv-text">${body}</div>
    </div>
  `;
  };
  var initialHwState = () => ({
    reviews: [],
    loading: false,
    loadedPages: 0,
    totalPages: 0,
    totalReviews: 0,
    query: "",
    caseSensitive: false,
    allLanguages: false,
    sortBy: "date"
  });
  var hwState = initialHwState();
  var loadGenerations = createGenerations();
  var listEl = null;
  var progressEl = null;
  var progressFillEl = null;
  var matchBadgeEl = null;
  var totalBadgeEl = null;
  var inputEl = null;
  var loadBtnEl = null;
  var applyFilter = () => {
    if (!listEl)
      return;
    const q = hwState.query.trim();
    let regex = null;
    let valid = true;
    if (q) {
      try {
        regex = new RegExp(q, hwState.caseSensitive ? "g" : "gi");
        inputEl?.classList.remove("error");
      } catch {
        valid = false;
        inputEl?.classList.add("error");
      }
    } else {
      inputEl?.classList.remove("error");
    }
    let matched = hwState.reviews;
    if (valid && regex) {
      matched = hwState.reviews.filter((rv) => {
        regex.lastIndex = 0;
        return regex.test(rv.notes || "");
      });
    }
    if (hwState.sortBy === "score") {
      matched = [...matched].sort((a, b) => (b.rating?.overall ?? 0) - (a.rating?.overall ?? 0));
    }
    if (matchBadgeEl) {
      matchBadgeEl.textContent = `${matched.length} match${matched.length !== 1 ? "es" : ""}`;
      matchBadgeEl.style.display = q && valid ? "" : "none";
    }
    if (totalBadgeEl) {
      totalBadgeEl.textContent = `${hwState.reviews.length} / ${hwState.totalReviews} loaded`;
    }
    if (matched.length === 0) {
      listEl.innerHTML = `<div class="hw-rs-empty">${hwState.reviews.length === 0 ? "No reviews loaded yet — click Load." : "No reviews match."}</div>`;
      return;
    }
    const html = matched.map((rv) => renderCard(rv, valid && q ? new RegExp(q, hwState.caseSensitive ? "g" : "gi") : null)).join("");
    listEl.innerHTML = html;
  };
  var updateProgress = () => {
    if (!progressEl)
      return;
    const pct = hwState.totalPages > 0 ? hwState.loadedPages / hwState.totalPages * 100 : 0;
    progressEl.textContent = `Loading… page ${hwState.loadedPages} / ${hwState.totalPages}`;
    if (progressFillEl)
      progressFillEl.style.width = `${pct}%`;
    if (hwState.loadedPages >= hwState.totalPages && hwState.totalPages > 0) {
      progressEl.textContent = `All ${hwState.totalReviews} reviews loaded`;
      if (progressFillEl)
        progressFillEl.style.width = "100%";
    }
  };
  var clearReviews = () => {
    hwState.reviews = [];
    hwState.loadedPages = 0;
    hwState.totalPages = 0;
    applyFilter();
  };
  var loadAllReviews = async (propId) => {
    if (hwState.loading)
      return;
    const isCurrent = loadGenerations.begin();
    hwState.loading = true;
    if (loadBtnEl) {
      loadBtnEl.disabled = true;
      loadBtnEl.textContent = "Loading…";
    }
    try {
      const allLanguages = hwState.allLanguages;
      const done = await loadReviewPages((page) => fetchPage(propId, page, allLanguages), hwState, isCurrent, () => {
        updateProgress();
        applyFilter();
      });
      if (!done)
        return;
      if (loadBtnEl) {
        loadBtnEl.textContent = "Reload";
        loadBtnEl.disabled = false;
      }
    } catch (e) {
      if (isCurrent() && loadBtnEl) {
        loadBtnEl.textContent = `Error: ${e.message} — Retry`;
        loadBtnEl.disabled = false;
      }
    } finally {
      if (isCurrent())
        hwState.loading = false;
    }
  };
  var buildPanel = (propId) => {
    const panel = document.createElement("div");
    panel.id = PANEL_ID;
    panel.innerHTML = `
    <button class="hw-rs-close" title="Close">✕</button>
    <div class="hw-rs-header">
      <h2>Review Search</h2>
      <div class="hw-rs-controls">
        <div class="hw-rs-row">
          <input class="hw-rs-input" type="text" placeholder="Regex or plain text…" autocomplete="off" spellcheck="false" />
          <span class="hw-rs-badge match" style="display:none"></span>
          <span class="hw-rs-badge total"></span>
        </div>
        <div class="hw-rs-row">
          <div class="hw-rs-options">
            <label><input type="checkbox" id="hw-rs-cs"> Case sensitive</label>
            <label><input type="checkbox" id="hw-rs-al"> All languages</label>
          </div>
          <select class="hw-rs-sort">
            <option value="date">Newest first</option>
            <option value="score">By score</option>
          </select>
        </div>
        <div class="hw-rs-progress"></div>
        <div class="hw-rs-progress-bar"><div class="hw-rs-progress-fill" style="width:0%"></div></div>
        <button class="hw-rs-load-btn">Load all reviews</button>
      </div>
    </div>
    <div class="hw-rs-list"></div>
  `;
    listEl = panel.querySelector(".hw-rs-list");
    progressEl = panel.querySelector(".hw-rs-progress");
    progressFillEl = panel.querySelector(".hw-rs-progress-fill");
    matchBadgeEl = panel.querySelector(".hw-rs-badge.match");
    totalBadgeEl = panel.querySelector(".hw-rs-badge.total");
    inputEl = panel.querySelector(".hw-rs-input");
    loadBtnEl = panel.querySelector(".hw-rs-load-btn");
    panel.querySelector(".hw-rs-close").addEventListener("click", () => {
      panel.classList.remove("open");
    });
    let debounce;
    inputEl.addEventListener("input", (e) => {
      hwState.query = e.target.value;
      clearTimeout(debounce);
      debounce = setTimeout(applyFilter, 120);
    });
    panel.querySelector("#hw-rs-cs").addEventListener("change", (e) => {
      hwState.caseSensitive = e.target.checked;
      applyFilter();
    });
    panel.querySelector("#hw-rs-al").addEventListener("change", (e) => {
      hwState.allLanguages = e.target.checked;
      const reload = hwState.loading || hwState.reviews.length > 0;
      loadGenerations.invalidate();
      hwState.loading = false;
      clearReviews();
      if (reload)
        loadAllReviews(propId);
    });
    panel.querySelector(".hw-rs-sort").addEventListener("change", (e) => {
      hwState.sortBy = e.target.value;
      applyFilter();
    });
    loadBtnEl.addEventListener("click", () => {
      clearReviews();
      loadAllReviews(propId);
    });
    document.body.appendChild(panel);
    return panel;
  };
  var buildToggleButton = (panel) => {
    const btn = document.createElement("button");
    btn.id = BTN_ID;
    btn.textContent = "Reviews Search";
    btn.addEventListener("click", () => panel.classList.toggle("open"));
    document.body.appendChild(btn);
    return btn;
  };
  var LINK_ORDER = [
    "hotel-launcher",
    "google",
    "google-travel",
    "google-maps",
    "booking",
    "expedia",
    "super",
    "tripadvisor",
    "airbnb"
  ];
  var LINK_CLASSES = new Map([
    ["hotel-launcher", "hw-sb-btn-launcher"],
    ["google", "hw-sb-btn-google"],
    ["google-travel", "hw-sb-btn-travel"],
    ["google-maps", "hw-sb-btn-maps"],
    ["booking", "hw-sb-btn-booking"],
    ["expedia", "hw-sb-btn-expedia"],
    ["super", "hw-sb-btn-super"],
    ["tripadvisor", "hw-sb-btn-tripadv"],
    ["airbnb", "hw-sb-btn-airbnb"]
  ]);
  var getLinkClassName = (link) => {
    const cls = LINK_CLASSES.get(link.service);
    return cls ? `hw-sb-btn ${cls}` : "hw-sb-btn";
  };
  var getLiveLinks = () => {
    const { name, city, country } = getPropertyDetails();
    if (!name)
      return [];
    const params = new URLSearchParams(window.location.search);
    return orderLinksByService(buildHotelSearchLinks({
      source: "hostelworld",
      propertyName: name,
      city,
      country: country || getCountry(city),
      checkin: params.get("from") ?? undefined,
      checkout: params.get("to") ?? undefined,
      guests: parseGuests(params.get("guests"))
    }), LINK_ORDER);
  };
  var refreshBarLinks = (bar) => {
    const byClass = new Map(getLiveLinks().map((link) => [getLinkClassName(link), link]));
    bar.querySelectorAll("a").forEach((a) => {
      const link = byClass.get(a.className);
      if (!link)
        return;
      if (a.href !== link.href)
        a.href = link.href;
      if (a.title !== link.title)
        a.title = link.title;
    });
  };
  var buildSearchBar = () => {
    const bar = renderHotelSearchBar({
      anchor: document.body,
      barId: SEARCH_BAR_ID,
      getLinkClassName,
      icons: "mono",
      links: getLiveLinks()
    });
    if (!bar || bar.dataset.hwRefreshBound === "true")
      return;
    bar.dataset.hwRefreshBound = "true";
    ["mouseover", "focusin", "click"].forEach((type) => bar.addEventListener(type, () => refreshBarLinks(bar), true));
  };
  var panelPropId = null;
  var wantsReviews = false;
  var openForReviewsUrl = (panel, propId) => {
    const wanted = wantsReviews;
    wantsReviews = window.location.search.includes("display=reviews");
    if (!wantsReviews || wanted)
      return;
    panel.classList.add("open");
    if (!hwState.reviews.length)
      loadAllReviews(propId);
  };
  var isDetailPage = () => isHostelworldPropertyPath(window.location.pathname);
  var hwInit = () => {
    if (!isDetailPage())
      return;
    if (document.getElementById(BTN_ID))
      return;
    loadGenerations.invalidate();
    Object.assign(hwState, initialHwState());
    const propId = getPropertyId();
    if (!propId)
      return;
    injectHwStyles();
    const panel = buildPanel(propId);
    buildToggleButton(panel);
    buildSearchBar();
    panelPropId = propId;
    wantsReviews = false;
    openForReviewsUrl(panel, propId);
  };
  var hwBootstrap = () => {
    watchLocationChange(() => {
      const panel = document.getElementById(PANEL_ID);
      const propId = getPropertyId();
      if (panel && propId && propId === panelPropId && isDetailPage()) {
        buildSearchBar();
        openForReviewsUrl(panel, propId);
        return;
      }
      document.getElementById(BTN_ID)?.remove();
      document.getElementById(PANEL_ID)?.remove();
      document.getElementById(SEARCH_BAR_ID)?.remove();
      hwInit();
    }, { debounceMs: 600 });
    hwInit();
    injectHwStyles();
    startCardScores();
  };
  runWhenReady(hwBootstrap);
})();
