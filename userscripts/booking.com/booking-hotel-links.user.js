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
// @version              0.1.12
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
    return normalizedAddress.split(",").map((segment) => segment.trim()).some((segment) => segment === normalizedPart || segment.endsWith(` ${normalizedPart}`));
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
    return locationParts.join(", ");
  };
  var getPrimarySearchText = (ctx) => {
    return joinParts([ctx.propertyName, getPreferredSearchLocationText(ctx)], ", ");
  };
  var getDestinationSearchText = (ctx) => {
    return joinParts([ctx.propertyName, ctx.city, ctx.country], " ");
  };
  var getGoogleMapsText = (ctx) => {
    if (Number.isFinite(ctx.lat) && Number.isFinite(ctx.lng)) {
      return `${ctx.lat},${ctx.lng}`;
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
    return encodeBase64Url([...encodeFieldVarint(1, 1), ...encodeFieldBytes(3, payload)]);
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
    const hint = ctx.source === "hostelworld" ? "hostel" : "hotel";
    return `${base} ${hint}`.trim();
  };
  var getPositiveGuestCount = (guests) => {
    return Number.isFinite(guests) && (guests ?? 0) > 0 ? Math.max(1, Math.floor(guests)) : 1;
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
  var buildHotelSearchLinks = (ctx) => {
    const primary = getPrimarySearchText(ctx) || getDestinationSearchText(ctx);
    const maps = getGoogleMapsText(ctx);
    const tripAdvisor = getTripAdvisorText(ctx) || primary;
    const googleTravel = buildGoogleTravelUrl(ctx);
    const booking = buildBookingSearchUrl(ctx);
    const encodedPrimary = encodeURIComponent(primary);
    const encodedMaps = encodeURIComponent(maps);
    const propertyLabel = cleanPart(ctx.propertyName) || cleanPart(ctx.city) || "property";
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
      }
    ];
  };

  // src/lib/hotel-search-ui.ts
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
    const linkGap = opts.linkGap ?? "0";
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
    return links.map((link) => `${getLinkText(link)}:${link.href}`).join("|");
  };
  var renderHotelSearchBar = (opts) => {
    const existing = document.getElementById(opts.barId);
    const placement = opts.placement ?? "append";
    const getLinkText = opts.getLinkText ?? ((link) => link.label);
    if (!opts.anchor || !opts.links.length) {
      existing?.remove();
      return null;
    }
    let bar = existing;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = opts.barId;
    }
    if (opts.barClassName)
      bar.className = opts.barClassName;
    if (opts.barAttrs) {
      Object.entries(opts.barAttrs).forEach(([key, value]) => {
        bar.setAttribute(key, value);
      });
    }
    const signature = buildSignature(opts.links, getLinkText);
    const expectedParent = placement === "append" ? opts.anchor : opts.anchor.parentElement;
    const isMounted = placement === "append" ? bar.parentElement === opts.anchor : bar.previousElementSibling === opts.anchor && bar.parentElement === expectedParent;
    if (bar.dataset.signature === signature && isMounted) {
      return bar;
    }
    bar.textContent = "";
    bar.dataset.signature = signature;
    opts.links.forEach((link) => {
      const a = document.createElement("a");
      a.href = link.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = link.title;
      const linkClassName = opts.getLinkClassName?.(link);
      if (linkClassName)
        a.className = linkClassName;
      if (opts.renderLinkContent) {
        opts.renderLinkContent(link, a);
      } else {
        a.textContent = getLinkText(link);
      }
      bar.appendChild(a);
    });
    if (placement === "append") {
      if (bar.parentElement !== opts.anchor)
        opts.anchor.appendChild(bar);
      return bar;
    }
    if (!opts.anchor.parentElement) {
      bar.remove();
      return null;
    }
    if (bar.previousElementSibling !== opts.anchor || bar.parentElement !== opts.anchor.parentElement) {
      opts.anchor.parentElement.insertBefore(bar, opts.anchor.nextSibling);
    }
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
  var getBookingMetaTitleParts = (value, knownName = "") => {
    const text = stripTrailingParens(normalizeWhitespace(value));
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
  var getBookingAddressLocation = (value) => {
    const parts = normalizeWhitespace(value).split(",").map((part) => normalizeWhitespace(part)).filter(Boolean);
    if (parts.length < 2)
      return { city: "", country: "" };
    const city = (parts[parts.length - 2] ?? "").replace(/^\d+[a-z]?\s+/i, "").replace(/\s+\d{3,}.*$/, "").trim();
    return { city, country: parts[parts.length - 1] ?? "" };
  };
  var countBookingRoomAdults = (value) => {
    return (value ?? "").split(",").filter((token) => token.trim().toUpperCase() === "A").length;
  };
  var getBookingStayParams = (href) => {
    try {
      const params = new URL(href, "https://www.booking.com").searchParams;
      const guests = Number.parseInt(params.get("group_adults") ?? "", 10);
      const roomAdults = countBookingRoomAdults(params.get("room1"));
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
    const roomAdults = countBookingRoomAdults(urlParams.get("room1"));
    const guests = Number.isFinite(adults) && adults > 0 ? adults : selection.guests ?? roomAdults;
    return {
      source: "booking",
      propertyName,
      city: (metaIsUsable ? metaParts.city : "") || jsonLd.city || addressLocation.city || "",
      country: (metaIsUsable ? metaParts.country : "") || jsonLd.country || addressLocation.country || undefined,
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
  var main = () => {
    ensureSearchBar();
    const observer = observeDomChanges(ensureSearchBar, {
      root: document.body,
      debounceMs: 0,
      disconnectAfterMs: 60000,
      shouldRun: () => !isBarMounted()
    });
    observer.observe(document.body, { childList: true, subtree: true });
  };
  runWhenReady(main);
})();
