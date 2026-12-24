// ==UserScript==
// @name                 Booking Hotel Links
// @author               AZ
// @description          adds external hotel search links on Booking.com property and checkout pages
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-hotel-links.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/hotel/*
// @match                https://www.booking.com/book.html*
// @match                https://secure.booking.com/book.html*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-hotel-links.user.js
// @version              0.1.16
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

  // src/booking.com/booking-hotel-links.user.ts
  var exports_booking_hotel_links_user = {};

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

  // src/booking.com/booking-hotel-links.helpers.ts
  var stripTrailingParens = (value) => {
    let next = value;
    while (/\s+\([^)]*\)$/i.test(next)) {
      next = next.replace(/\s+\([^)]*\)$/i, "").trim();
    }
    return next;
  };
  var cleanBookingHotelName = (value) => {
    return stripTrailingParens(normalizeWhitespace(value).replace(/\s+Deals$/i, "").trim());
  };
  var stripTitleSuffix = (value) => {
    const cut = value.lastIndexOf(",") + 1;
    return `${value.slice(0, cut)}${value.slice(cut).replace(/\s+[–—|-]\s+.*$/u, "")}`.trim();
  };
  var getBookingMetaTitleParts = (value, knownName = "") => {
    const text = stripTrailingParens(stripTitleSuffix(stripTrailingParens(normalizeWhitespace(value))));
    const name = normalizeWhitespace(knownName);
    const split = (part) => part.split(",").map((item) => normalizeWhitespace(item));
    const parts = name && text.startsWith(`${name},`) ? [name, ...split(text.slice(name.length + 1))] : split(text);
    return {
      propertyName: parts[0] ?? "",
      city: parts[1] ?? "",
      country: parts[2] ?? ""
    };
  };
  var cleanBookingAddress = (value) => {
    return normalizeWhitespace(value).replace(/(Excellent location|Real guests|show map).*$/i, "").replace(/After booking.*$/i, "").replace(/[–-]\s*$/u, "").trim();
  };
  var cleanBookingBookAddress = (value, propertyName) => {
    const text = normalizeWhitespace(value);
    const name = normalizeWhitespace(propertyName);
    const withoutName = name && text.startsWith(name) ? text.slice(name.length).trim() : text;
    return cleanBookingAddress(withoutName.replace(/^[,\s]+/, ""));
  };
  var pickBookingBookAddressText = (buttonTexts, propertyName) => {
    const texts = buttonTexts.map((text) => normalizeWhitespace(text)).filter(Boolean);
    const name = normalizeWhitespace(propertyName);
    const prefixed = name ? texts.find((text) => text.startsWith(name)) : undefined;
    if (prefixed)
      return cleanBookingBookAddress(prefixed, name);
    const addressLike = texts.find((text) => text.includes(",") && /\d/.test(text));
    return addressLike ? cleanBookingBookAddress(addressLike, name) : "";
  };
  var looksLikeAdminArea = (value) => {
    return /\b(province|state|region|county|district|prefecture|department|territory|parish)\b/i.test(value) || isRegionCode(value);
  };
  var getBookingAddressLocation = (value) => {
    const parts = normalizeWhitespace(value).split(",").map((part) => normalizeWhitespace(part)).filter(Boolean);
    if (parts.length < 2)
      return { city: "", country: "" };
    const country = parts[parts.length - 1] ?? "";
    const japanese = /^\d{3}-\d{4} (.+?)(?:-(?:to|fu|shi))?$/.exec(parts[0] ?? "");
    if (japanese)
      return { city: japanese[1] ?? "", country };
    const cleaned = parseAddressParts(parts.slice(0, -1)).filter((part) => /\D/.test(part.text) && !part.street && !isRegionCode(part.text));
    const city = [...cleaned].reverse().find((part) => !part.admin && !looksLikeAdminArea(part.text))?.text ?? cleaned[cleaned.length - 1]?.text ?? "";
    return { city, country };
  };
  var countBookingRoomAdults = (value) => {
    return (value ?? "").split(",").filter((token) => token.trim().toUpperCase() === "A").length;
  };
  var countBookingSearchAdults = (params) => {
    let total = 0;
    params.forEach((value, key) => {
      if (/^room\d+$/.test(key))
        total += countBookingRoomAdults(value);
    });
    return total;
  };
  var getBookingStayParams = (href) => {
    try {
      const params = new URL(href, "https://www.booking.com").searchParams;
      const guests = Number.parseInt(params.get("group_adults") ?? "", 10);
      const roomAdults = countBookingSearchAdults(params);
      const stay = {};
      const checkin = params.get("checkin");
      const checkout = params.get("checkout");
      if (checkin)
        stay.checkin = checkin;
      if (checkout)
        stay.checkout = checkout;
      if (Number.isFinite(guests) && guests > 0)
        stay.guests = guests;
      else if (roomAdults > 0)
        stay.guests = roomAdults;
      return stay;
    } catch (_err) {
      return {};
    }
  };
  var hasHotelType = (value) => {
    if (Array.isArray(value)) {
      return value.some((entry) => String(entry).toLowerCase() === "hotel");
    }
    return String(value).toLowerCase() === "hotel";
  };
  var asRecord = (value) => {
    return value !== null && typeof value === "object" ? value : null;
  };
  var parseJsonScripts = (scripts) => {
    return scripts.flatMap((script) => {
      try {
        const parsed = JSON.parse(script);
        if (Array.isArray(parsed)) {
          return parsed.map(asRecord).filter((item) => item !== null);
        }
        const record = asRecord(parsed);
        return record ? [record] : [];
      } catch (_err) {
        return [];
      }
    });
  };
  var getBookingHotelJsonLdData = (scripts) => {
    const hotel = parseJsonScripts(scripts).find((item) => hasHotelType(item["@type"]));
    if (!hotel)
      return {};
    const address = asRecord(hotel.address);
    return {
      propertyName: cleanBookingHotelName(String(hotel.name ?? "")),
      address: cleanBookingAddress(String(address?.streetAddress ?? "")),
      city: normalizeWhitespace(String(address?.addressLocality ?? "")),
      country: normalizeWhitespace(String(address?.addressCountry ?? ""))
    };
  };

  // src/booking.com/booking-hotel-links.user.ts
  var STYLE_ID = "booking-hotel-links-style";
  var BAR_ID = "booking-hotel-links-bar";
  var CSS = buildHotelSearchBarCss(`#${BAR_ID}`, {
    boxShadow: "0 2px 10px rgba(17, 34, 68, 0.08)",
    hoverBackground: "#f3f8ff",
    hoverBorder: "#006ce4",
    hoverColor: "#006ce4"
  });
  var getMetaTitleParts = (knownName) => {
    return getBookingMetaTitleParts(document.querySelector('meta[property="og:title"]')?.content ?? "", knownName);
  };
  var getJsonLdContext = () => {
    return getBookingHotelJsonLdData(Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((script) => script.textContent ?? "").filter(Boolean));
  };
  var getAddressText = () => {
    return cleanBookingAddress(document.querySelector('[data-testid="PropertyHeaderAddressDesktop-wrapper"]')?.textContent ?? "");
  };
  var getBookAddressText = (propertyName) => {
    if (!propertyName)
      return "";
    const buttonTextsOf = (root) => Array.from(root.querySelectorAll("button")).map((el) => el.textContent ?? "");
    let ancestor = document.querySelector("h1")?.parentElement ?? null;
    for (let depth = 0;ancestor && depth < 5; depth += 1) {
      const picked = pickBookingBookAddressText(buttonTextsOf(ancestor), propertyName);
      if (picked)
        return picked;
      ancestor = ancestor.parentElement;
    }
    return pickBookingBookAddressText(buttonTextsOf(document), propertyName);
  };
  var getSelectionStayParams = () => {
    const link = document.querySelector('a[href*="/hotel/"][href*="checkout="]');
    return link ? getBookingStayParams(link.href) : {};
  };
  var getHotelContext = () => {
    const jsonLd = getJsonLdContext();
    const h1 = cleanBookingHotelName(document.querySelector("h1")?.textContent ?? "");
    const knownName = jsonLd.propertyName || h1;
    const metaParts = getMetaTitleParts(knownName);
    const metaIsUsable = !knownName || metaParts.propertyName === knownName;
    const propertyName = knownName || (metaIsUsable ? metaParts.propertyName : "");
    const address = jsonLd.address || getAddressText() || getBookAddressText(propertyName);
    const addressLocation = getBookingAddressLocation(address);
    const urlParams = new URLSearchParams(window.location.search);
    const selection = getSelectionStayParams();
    const adults = Number.parseInt(urlParams.get("group_adults") ?? "", 10);
    const roomAdults = countBookingSearchAdults(urlParams);
    const guests = Number.isFinite(adults) && adults > 0 ? adults : selection.guests ?? roomAdults;
    return {
      source: "booking",
      propertyName,
      city: addressLocation.city || jsonLd.city || (metaIsUsable ? metaParts.city : "") || "",
      country: addressLocation.country || jsonLd.country || (metaIsUsable ? metaParts.country : "") || undefined,
      address,
      checkin: urlParams.get("checkin") ?? selection.checkin ?? undefined,
      checkout: urlParams.get("checkout") ?? selection.checkout ?? undefined,
      guests: guests > 0 ? guests : 1
    };
  };
  var getHeaderAnchor = () => {
    const address = document.querySelector('[data-testid="PropertyHeaderAddressDesktop-wrapper"]');
    if (address?.parentElement instanceof HTMLElement)
      return address.parentElement;
    const titleWrap = document.querySelector(".hp__hotel-title");
    if (titleWrap)
      return titleWrap;
    return document.querySelector("h1")?.parentElement ?? null;
  };
  var ensureSearchBar = () => {
    const anchor = getHeaderAnchor();
    const context = getHotelContext();
    if (!anchor || !context.propertyName) {
      document.getElementById(BAR_ID)?.remove();
      return false;
    }
    injectCSS(STYLE_ID, CSS);
    const links = buildHotelSearchLinks(context).filter((link) => link.service !== "booking");
    if (!links.length) {
      document.getElementById(BAR_ID)?.remove();
      return false;
    }
    return Boolean(renderHotelSearchBar({
      anchor,
      barId: BAR_ID,
      links
    }));
  };
  var isBarMounted = () => {
    const bar = document.getElementById(BAR_ID);
    return Boolean(bar && bar.parentElement === getHeaderAnchor());
  };
  var lastSignature = "";
  var getSignature = () => `${location.href}|${document.title}`;
  var ensureSearchBarOnce = () => {
    lastSignature = getSignature();
    return ensureSearchBar();
  };
  var main = () => {
    ensureSearchBarOnce();
    const observer = observeDomChanges(ensureSearchBarOnce, {
      root: document.body,
      debounceMs: 0,
      disconnectAfterMs: 60000,
      shouldRun: () => !isBarMounted() || getSignature() !== lastSignature
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };
  runWhenReady(main);
})();
