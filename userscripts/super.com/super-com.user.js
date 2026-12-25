// ==UserScript==
// @name                 Super.com Enhancer
// @author               AZ
// @description          map pins show total price, list cards bold total, hotel detail adds search buttons
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/super.com/super-com.user.js
// @grant                none
// @license              MIT
// @match                https://www.super.com/home/travel*
// @match                https://www.super.com/travel/*
// @match                https://hotels.lbyte.app/*
// @match                https://utils.lbyte.app/hotel-launcher/*
// @namespace            https://latentbyte.com/products
// @run-at               document-start
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/super.com/super-com.user.js
// @version              1.0.17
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
  var escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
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

  // src/super.com/super-com.helpers.ts
  var HOTEL_LAUNCHER_PARAM_KEYS = [
    "checkin",
    "checkout",
    "guests",
    "platforms",
    "tab",
    "loc_name",
    "loc_type",
    "loc_country",
    "loc_cc",
    "loc_city",
    "loc_state"
  ];
  var SUPER_LOOKUP_PARAM_KEYS = [
    "super_lookup",
    "super_query",
    "super_name",
    "super_city",
    "super_country"
  ];
  var SUPER_TRAVEL_PARAM_KEYS = ["checkin_at", "checkout_at", "num_adults", "children"];
  var COUNTRY_CODE_ALIASES = new Map([
    ["u.k.", "gb"],
    ["uk", "gb"],
    ["u.s.", "us"],
    ["u.s.a.", "us"],
    ["usa", "us"],
    ["united states of america", "us"],
    ["u.a.e.", "ae"],
    ["uae", "ae"],
    ["turkey", "tr"],
    ["türkiye", "tr"],
    ["turkiye", "tr"],
    ["vietnam", "vn"],
    ["viet nam", "vn"],
    ["czech republic", "cz"],
    ["korea", "kr"],
    ["republic of korea", "kr"],
    ["ivory coast", "ci"],
    ["cape verde", "cv"],
    ["burma", "mm"]
  ]);
  var cleanPart2 = (value) => normalizeWhitespace(value);
  var getPositiveGuestCount2 = (value) => {
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? String(Math.max(1, Math.floor(count))) : "1";
  };
  var firstClean = (...values) => {
    return values.map((value) => cleanPart2(value)).find(Boolean) ?? "";
  };
  var getDestinationParts = (destination) => {
    return cleanPart2(destination).split(",").map((part) => cleanPart2(part)).filter(Boolean);
  };
  var hasIncomingTravelParams = (params) => {
    return [...HOTEL_LAUNCHER_PARAM_KEYS, ...SUPER_TRAVEL_PARAM_KEYS].some((key) => params.has(key));
  };
  var slugify = (value) => {
    return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  };
  var getCountryCode = (countryName) => {
    const target = cleanPart2(countryName).toLowerCase();
    if (!target)
      return "";
    const alias = COUNTRY_CODE_ALIASES.get(target);
    if (alias)
      return alias;
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    if (/^[a-z]{2}$/.test(target)) {
      const codeName = cleanPart2(dn.of(target.toUpperCase())).toLowerCase();
      if (codeName && codeName !== target && codeName !== "unknown region")
        return target;
      return "";
    }
    for (let i = 65;i <= 90; i += 1) {
      for (let j = 65;j <= 90; j += 1) {
        const code = String.fromCharCode(i, j);
        const codeName = cleanPart2(dn.of(code)).toLowerCase();
        if (codeName && codeName !== code.toLowerCase() && codeName !== "unknown region" && codeName === target) {
          return code.toLowerCase();
        }
      }
    }
    return "";
  };
  var validDateMs = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match)
      return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const ms = Date.UTC(year, month - 1, day);
    const date = new Date(ms);
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? ms : null;
  };
  var getRedirectParams = (params) => {
    const next = new URLSearchParams(params);
    const checkin = cleanPart2(next.get("checkin_at") ?? next.get("checkin"));
    const checkout = cleanPart2(next.get("checkout_at") ?? next.get("checkout"));
    const adults = cleanPart2(next.get("num_adults") ?? next.get("guests"));
    const checkinMs = validDateMs(checkin);
    if (checkinMs === null)
      next.delete("checkin_at");
    else
      next.set("checkin_at", checkin);
    const checkoutMs = validDateMs(checkout);
    if (checkinMs === null || checkoutMs === null || checkoutMs <= checkinMs)
      next.delete("checkout_at");
    else
      next.set("checkout_at", checkout);
    next.set("num_adults", getPositiveGuestCount2(adults));
    if (!next.has("children"))
      next.set("children", "[]");
    if (!next.has("expand_params"))
      next.set("expand_params", "false");
    [...SUPER_LOOKUP_PARAM_KEYS, ...HOTEL_LAUNCHER_PARAM_KEYS].forEach((key) => {
      next.delete(key);
    });
    return next;
  };
  var getSuperLookupRequest = (params) => {
    const destination = cleanPart2(params.get("destination"));
    const markedLookup = params.get("super_lookup") === "1";
    if (!markedLookup && !(destination && hasIncomingTravelParams(params)))
      return null;
    const parts = getDestinationParts(destination);
    const city = firstClean(params.get("super_city"), params.get("loc_city"), parts[0]);
    const country = firstClean(params.get("super_country"), params.get("loc_country"), parts.length > 1 ? parts.at(-1) : "");
    const countryCode = firstClean(params.get("loc_cc")) || getCountryCode(country);
    const name = cleanPart2(params.get("super_name"));
    const query = firstClean(params.get("super_query"), destination, [name, city].filter(Boolean).join(" "));
    if (!query && !destination)
      return null;
    return {
      city,
      country,
      countryCode,
      destination,
      name,
      query,
      redirectParams: getRedirectParams(params)
    };
  };
  var GENERIC_NAME_TOKENS = new Set([
    "and",
    "apartment",
    "apartments",
    "bed",
    "boutique",
    "breakfast",
    "bungalow",
    "bungalows",
    "cottage",
    "cottages",
    "guest",
    "guesthouse",
    "home",
    "homes",
    "homestay",
    "hostel",
    "hostels",
    "hotel",
    "hotels",
    "house",
    "inn",
    "lodge",
    "luxury",
    "motel",
    "pool",
    "pools",
    "private",
    "residence",
    "residences",
    "resort",
    "resorts",
    "retreat",
    "room",
    "rooms",
    "spa",
    "stay",
    "stays",
    "studio",
    "suite",
    "suites",
    "the",
    "villa",
    "villas"
  ]);
  var normalizeMatchText = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  var getMatchTokens = (value) => normalizeMatchText(value).split(/\s+/).filter((token) => token.length >= 3);
  var hasStrongHotelNameMatch = (expectedName, candidateName, placeNames = []) => {
    const expected = normalizeMatchText(expectedName);
    const candidate = normalizeMatchText(candidateName);
    if (!expected || !candidate)
      return false;
    if (expected === candidate || expected.includes(candidate) || candidate.includes(expected)) {
      return true;
    }
    const expectedTokens = [...new Set(getMatchTokens(expected))];
    const candidateTokens = new Set(getMatchTokens(candidate));
    const placeTokens = new Set(placeNames.flatMap(getMatchTokens));
    const distinctive = expectedTokens.filter((token) => !GENERIC_NAME_TOKENS.has(token) && !placeTokens.has(token));
    if (distinctive.length > 0) {
      const missing = distinctive.filter((token) => !candidateTokens.has(token)).length;
      return missing === 0 || distinctive.length >= 3 && missing <= 1;
    }
    const overlap = expectedTokens.filter((token) => candidateTokens.has(token)).length;
    return overlap >= 2 && overlap >= expectedTokens.length - 1;
  };
  var pickAddressText = (candidates, hotelName) => {
    const texts = candidates.map((raw) => raw.trim()).filter((t) => t !== hotelName && t.includes(",") && t.length < 120);
    return texts.find((t) => /\d/.test(t)) ?? texts[0] ?? "";
  };
  var buildRegionRedirect = (opts) => {
    if (!opts.countryCode)
      return null;
    const query = opts.params.toString();
    if (opts.cityName) {
      const regionId = opts.regionId == null ? "0" : String(opts.regionId);
      return `/travel/regions/${regionId}/cities/${opts.countryCode}/${slugify(opts.cityName)}-hotels?${query}`;
    }
    const slug = opts.destination ? slugify(opts.destination.split(",")[0] ?? "") : "";
    return `/travel/regions/0/cities/${opts.countryCode}/${slug || "hotels"}-hotels?${query}`;
  };

  // src/super.com/super-com-totals.ts
  var parseAmount = (text) => {
    const match = text.match(/\d[\d,]*(?:\.\d+)?/);
    return match ? Number(match[0].replace(/,/g, "")) : null;
  };
  var addTotal = (totals, nightly, total) => {
    if (!Number.isFinite(nightly) || !Number.isFinite(total))
      return;
    const key = Math.round(nightly);
    const rounded = Math.round(total);
    const range = totals.get(key);
    totals.set(key, {
      min: Math.min(range?.min ?? rounded, rounded),
      max: Math.max(range?.max ?? rounded, rounded)
    });
  };
  var formatRange = ({ min, max }) => min === max ? `$${min} total` : `$${min}-$${max} total`;
  var getRequestId = (url) => url.match(/\/requests\/([^/?#]+)/)?.[1] ?? "";
  var mapTotals = new Map;
  var lastMapKey = "";
  var listTotals = new Map;
  var listKey = "";
  var getListTotals = () => {
    const params = new URLSearchParams(location.search);
    const search = ["checkin_at", "checkout_at", "num_adults", "children", "num_rooms"].map((name) => params.get(name));
    const key = [location.pathname, ...search].join("|");
    if (key !== listKey) {
      listKey = key;
      listTotals = new Map;
    }
    return listTotals;
  };
  var addListTotal = (nightly, total) => addTotal(getListTotals(), nightly, total);
  var addMapTotals = (mapviewUrl, entries) => {
    const key = getRequestId(mapviewUrl);
    const totals = mapTotals.get(key) ?? new Map;
    entries.forEach(({ nightly, total }) => addTotal(totals, nightly, total));
    mapTotals.set(key, totals);
    lastMapKey = key;
  };
  var getStayTotal = (nightly) => {
    const key = Math.round(nightly);
    const listRange = getListTotals().get(key);
    const mapKey = getRequestId(location.pathname) || (listRange ? "" : lastMapKey);
    const ranges = [listRange, mapTotals.get(mapKey)?.get(key)].filter((range) => range !== undefined);
    if (!ranges.length)
      return null;
    return formatRange({
      min: Math.min(...ranges.map((range) => range.min)),
      max: Math.max(...ranges.map((range) => range.max))
    });
  };

  // src/super.com/super-com.user.ts
  var SUPER_LINKS_STYLE_ID = "sc-search-links-style";
  var SUPER_LINKS_BAR_ID = "sc-search-links-bar";
  var SUPER_LINKS_CSS = buildHotelSearchBarCss(`#${SUPER_LINKS_BAR_ID}`, {
    border: "1.5px solid #e0e0e0",
    color: "#333",
    fontSize: "0.78rem",
    fontWeight: 600,
    hoverBackground: "#fff0f7",
    hoverBorder: "#e91e8c",
    hoverColor: "#e91e8c",
    marginTop: "10px",
    minHeight: "0",
    padding: "4px 10px",
    transition: "border-color 0.15s, background 0.15s"
  });
  var lookupStartedKey = "";
  var getCookie = (name) => {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? safeDecodeURIComponent(match[1]) : "";
  };
  var queryOmnisearch = async (query) => {
    const params = new URLSearchParams({
      input: JSON.stringify({
        query,
        timestamp: new Date().toISOString(),
        userProperties: "",
        deviceId: getCookie("exp_uuid") || crypto.randomUUID()
      })
    });
    const res = await fetch(`/snapcommerce/api/trpc/recommender.queryAddressOmnisearch?${params}`);
    if (!res.ok)
      throw new Error(`super omnisearch failed: ${res.status}`);
    const data = await res.json();
    return data.result?.data ?? [];
  };
  var pickLookupHotel = (items, opts) => {
    const name = normalizeMatchText(opts.name);
    const city = normalizeMatchText(opts.city);
    const country = normalizeMatchText(opts.country);
    const destination = normalizeMatchText(opts.destination);
    let best = null;
    let bestScore = -1;
    items.forEach((item) => {
      if (!item.hotel_id || item.type !== "hotel")
        return;
      const itemName = normalizeMatchText(item.name ?? "");
      const itemCity = normalizeMatchText(item.city ?? "");
      const strongNameMatch = hasStrongHotelNameMatch(name, itemName, [city, country]);
      let score = 0;
      if (strongNameMatch)
        score += 120;
      if (city && (itemCity === city || itemCity.includes(city) || city.includes(itemCity)))
        score += 50;
      if (country && destination.includes(country))
        score += 5;
      if (destination && destination.includes(itemName))
        score += 20;
      if (destination && destination.includes(itemCity))
        score += 10;
      if (name && !strongNameMatch)
        score -= 60;
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
    });
    return { item: best, score: bestScore };
  };
  var pickCountryMatchedRegion = (items, city, country) => {
    const regionItems = items.filter((item) => item.type === "region" && item.region_type === "city");
    const cityMatches = regionItems.filter((item) => {
      const itemName = normalizeMatchText(item.name ?? "");
      const cityNorm = normalizeMatchText(city);
      return itemName === cityNorm || itemName.includes(cityNorm) || cityNorm.includes(itemName);
    });
    const countryNorm = normalizeMatchText(country);
    if (countryNorm) {
      const countryMatch = cityMatches.find((item) => normalizeMatchText(item.country ?? "") === countryNorm) ?? null;
      if (countryMatch)
        return countryMatch;
    }
    return cityMatches[0] ?? null;
  };
  var findLookupRegion = async (query, name, city, country) => {
    const queryItems = await queryOmnisearch(query);
    const hotel = pickLookupHotel(queryItems, { name, city, country, destination: query });
    if (hotel.item?.hotel_id && hotel.score >= 120)
      return { hotel: hotel.item, region: null };
    const directRegion = pickCountryMatchedRegion(queryItems, city, country);
    if (directRegion)
      return { hotel: null, region: directRegion };
    const cityQuery = city.trim();
    if (!cityQuery)
      return { hotel: null, region: null };
    const cityItems = await queryOmnisearch(cityQuery);
    return { hotel: null, region: pickCountryMatchedRegion(cityItems, city, country) };
  };
  var maybeResolveSuperLookup = () => {
    if (location.pathname !== "/home/travel")
      return;
    const attemptKey = `${location.pathname}?${location.search}`;
    if (lookupStartedKey === attemptKey)
      return;
    const request = getSuperLookupRequest(new URLSearchParams(location.search));
    if (!request)
      return;
    lookupStartedKey = attemptKey;
    findLookupRegion(request.query || request.destination, request.name, request.city, request.country).then(({ hotel, region }) => {
      const params = new URLSearchParams(request.redirectParams);
      if (hotel?.hotel_id) {
        location.replace(`/travel/hotels/${hotel.hotel_id}?${params.toString()}`);
        return;
      }
      const countryCode = request.countryCode || getCountryCode(request.country) || getCountryCode(region?.country ?? "");
      const path = buildRegionRedirect({
        cityName: region?.name ?? request.city ?? "",
        regionId: region?.id,
        countryCode,
        destination: request.destination,
        params
      });
      if (path)
        location.replace(path);
    }).catch(() => {
      const countryCode = request.countryCode || getCountryCode(request.country) || getCountryCode(request.city);
      const path = buildRegionRedirect({
        cityName: "",
        regionId: null,
        countryCode,
        destination: request.destination,
        params: new URLSearchParams(request.redirectParams)
      });
      if (path)
        location.replace(path);
    });
  };
  var installInterceptors = () => {
    const _fetch = window.fetch.bind(window);
    window.fetch = async function(...args) {
      const res = await _fetch(...args);
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url ?? "";
      if (url.includes("/recommender/") && url.includes("/mapview")) {
        res.clone().json().then((data) => parseMapviewResponse(data, url)).catch(() => {});
      }
      return res;
    };
    const _open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
      const urlStr = String(url);
      if (urlStr.includes("/recommender/") && urlStr.includes("/mapview")) {
        this.addEventListener("load", () => {
          try {
            parseMapviewResponse(JSON.parse(this.responseText), urlStr);
          } catch (_e) {}
        });
      }
      return _open.apply(this, [method, url, ...rest]);
    };
  };
  var parseMapviewResponse = (data, url) => {
    const results = !Array.isArray(data) ? data?.query_results ?? [] : data;
    const entries = results.flatMap((item) => {
      const rate = item?.rate ?? item;
      const nightly = rate?.nightly_price_before_tax ?? rate?.nightly_rate ?? rate?.snaptravel_rate;
      const total = rate?.nightly_total_price ?? rate?.total_price ?? rate?.snaptravel_total_rate;
      return nightly != null && total != null ? [{ nightly: Number(nightly), total: Number(total) }] : [];
    });
    addMapTotals(url, entries);
    refreshMapPins();
  };
  var runEnhancements = () => {
    maybeResolveSuperLookup();
    enhanceListCards();
    refreshMapPins();
    enhanceDetailPage();
    enhanceDetailPrices();
    compactDetailPriceCards();
    maybeInjectMapButton();
  };
  var startObserver = () => {
    const superObserver = observeDomChanges(runEnhancements, {
      root: document.body,
      shouldRun: (mutations) => mutations.some((mutation) => mutation.addedNodes.length > 0)
    });
    superObserver.observe(document.body, { childList: true, subtree: true });
    runEnhancements();
  };
  var fetchedRequestId = "";
  var maybeInjectMapButton = () => {
    const match = location.pathname.match(/\/travel\/requests\/([^/]+)\/mapview/);
    if (!match || match[1] === fetchedRequestId)
      return;
    fetchedRequestId = match[1];
    fetch(`/travel/recommender/requests/${match[1]}/mapview?user_properties=`).catch(() => {});
  };
  var refreshMapPins = () => {
    document.querySelectorAll('[data-test-id="price-tag"]').forEach((pin) => {
      const span = pin.querySelector("span");
      if (!span)
        return;
      const text = span.textContent ?? "";
      const isOurs = pin.dataset.scTotal === text;
      const nightly = isOurs ? Number(pin.dataset.scNightly) : parseAmount(text);
      if (nightly === null)
        return;
      const total = getStayTotal(nightly);
      if (total === null) {
        if (pin.dataset.scTotal === undefined)
          return;
        if (isOurs)
          span.textContent = pin.dataset.scText ?? "";
        delete pin.dataset.scText;
        delete pin.dataset.scTotal;
        delete pin.dataset.scNightly;
        pin.removeAttribute("title");
        return;
      }
      if (total === text)
        return;
      if (!isOurs)
        pin.dataset.scText = text;
      span.textContent = total;
      pin.dataset.scTotal = total;
      pin.dataset.scNightly = String(nightly);
      pin.title = `Nightly: $${nightly} — ${total} incl. taxes & fees`;
    });
  };
  var enhanceListCards = () => {
    document.querySelectorAll('[data-test-id="hco-card-snaptravel-rate"]').forEach((el) => {
      if (el.dataset.scEnhanced)
        return;
      el.dataset.scEnhanced = "1";
      el.style.fontWeight = "400";
      el.style.opacity = "0.4";
    });
    document.querySelectorAll('[data-test-id="hco-card-snaptravel-total-rate"]').forEach((el) => {
      const text = el.textContent ?? "";
      if (el.dataset.scEnhanced === text)
        return;
      const match = text.match(/^(\$[\d,]+(?:\.\d+)?)\s*(.*)/s);
      if (match) {
        el.innerHTML = `<strong style="font-weight:700;color:#111;font-size:1rem;">${match[1]}</strong> <span style="opacity:0.8;">${escapeHtml(match[2])}</span>`;
      } else {
        el.style.fontWeight = "700";
      }
      el.dataset.scEnhanced = el.textContent ?? "";
      const nightlyEl = el.parentElement && el.parentElement.querySelector('[data-test-id="hco-card-snaptravel-rate"]');
      if (!nightlyEl)
        return;
      const nightly = parseAmount(nightlyEl.textContent ?? "");
      const total = parseAmount(text);
      if (nightly !== null && total !== null)
        addListTotal(nightly, total);
    });
  };
  var enhanceDetailPrices = () => {
    document.querySelectorAll("p, span").forEach((el) => {
      if (el.dataset.scEnhanced)
        return;
      const text = el.textContent?.trim() ?? "";
      const m = text.match(/^(\$[\d,.]+)\s+(total incl\.? taxes and fees.*)$/i);
      if (!m)
        return;
      el.dataset.scEnhanced = "1";
      el.innerHTML = `<strong style="font-weight:700;color:#111;font-size:1.05rem;">${m[1]}</strong>` + ` <span style="opacity:0.75;font-size:0.85rem;">${escapeHtml(m[2])}</span>`;
    });
    document.querySelectorAll("h6").forEach((el) => {
      if (el.dataset.scEnhanced)
        return;
      if (!/total savings/i.test(el.textContent ?? ""))
        return;
      el.dataset.scEnhanced = "1";
      const row = el.parentElement;
      (row ?? el).style.display = "none";
    });
  };
  var compactDetailPriceCards = () => {
    document.querySelectorAll('[data-test-id="nonmember-strikethrough-price"]').forEach((strikeEl) => {
      if (strikeEl.dataset.scCompacted)
        return;
      strikeEl.dataset.scCompacted = "1";
      const nightlyDiv = strikeEl.nextElementSibling;
      const priceBlock = strikeEl.parentElement?.parentElement?.parentElement;
      if (!priceBlock)
        return;
      const toHide = [strikeEl, nightlyDiv].filter(Boolean);
      toHide.forEach((el) => el.style.display = "none");
      priceBlock.addEventListener("mouseenter", () => {
        toHide.forEach((el) => el.style.display = "");
      });
      priceBlock.addEventListener("mouseleave", () => {
        toHide.forEach((el) => el.style.display = "none");
      });
    });
  };
  var VIEW_LOCATION_RE = /^view location$/i;
  var findViewLocationRow = (nameEl) => {
    const control = [...document.querySelectorAll('[role="button"]')].find((el) => VIEW_LOCATION_RE.test(el.textContent?.trim() ?? "") && el.getClientRects().length > 0);
    if (!control)
      return null;
    let row = control;
    while (row?.parentElement && !row.parentElement.contains(nameEl))
      row = row.parentElement;
    return row?.parentElement && row !== nameEl ? row : null;
  };
  var enhanceDetailPage = () => {
    const nameEl = document.querySelector('[data-test-id="hotel-name"]');
    const viewLocRow = nameEl ? findViewLocationRow(nameEl) : null;
    if (!nameEl || !viewLocRow) {
      document.getElementById(SUPER_LINKS_BAR_ID)?.remove();
      return;
    }
    const hotelName = nameEl.textContent?.trim() ?? "";
    const params = new URLSearchParams(location.search);
    const addressTexts = (root) => [...root?.querySelectorAll('[data-disable-translation="true"]') ?? []].map((el) => el.textContent ?? "");
    const address = pickAddressText(addressTexts(viewLocRow), hotelName) || pickAddressText(addressTexts(viewLocRow.parentElement), hotelName);
    injectCSS(SUPER_LINKS_STYLE_ID, SUPER_LINKS_CSS);
    const links = buildHotelSearchLinks({
      source: "super",
      propertyName: hotelName,
      city: "",
      address,
      checkin: params.get("checkin_at") ?? undefined,
      checkout: params.get("checkout_at") ?? undefined,
      guests: Number.parseInt(params.get("num_adults") ?? "1", 10)
    }).filter((link) => link.service !== "super");
    renderHotelSearchBar({
      anchor: viewLocRow,
      barId: SUPER_LINKS_BAR_ID,
      barAttrs: { "data-sc-enhanced": "1" },
      links,
      placement: "after"
    });
  };
  var main = () => {
    if (announceOnHotelLauncher("super-com-enhancer"))
      return;
    installInterceptors();
    maybeResolveSuperLookup();
    runWhenReady(() => {
      maybeResolveSuperLookup();
      startObserver();
    });
  };
  main();
})();
