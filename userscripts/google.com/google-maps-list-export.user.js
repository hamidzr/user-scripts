// ==UserScript==
// @name                 Google Maps List Export
// @author               AZ
// @description          copies the places in a Google Maps results list as a table, optionally opening each one for its website, hours, and full address
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-maps-list-export.user.js
// @grant                none
// @license              MIT
// @match                https://www.google.com/maps/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-maps-list-export.user.js
// @version              1.1.0
// ==/UserScript==

'use strict';
(() => {

  // src/lib/clipboard.ts
  var copyTextWithFallback = async (text, promptTitle) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_e) {}
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok)
        return true;
    } catch (_e) {}
    window.prompt(promptTitle, text);
    return false;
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
  var createElement = (tag, attrs, children) => {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (key === "className") {
          el.className = value;
        } else {
          el[key] = value;
        }
      }
    }
    if (children) {
      for (const child of children) {
        if (typeof child === "string") {
          el.appendChild(document.createTextNode(child));
        } else {
          el.appendChild(child);
        }
      }
    }
    return el;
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

  // src/lib/page-lifecycle.ts
  var runWhenReady = (fn) => {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  };

  // src/lib/poll.ts
  var sleep = (ms) => new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

  // src/lib/text.ts
  var normalizeWhitespace = (value) => (value ?? "").replace(/\s+/g, " ").trim();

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

  // src/google.com/google-maps-hotel-links.helpers.ts
  var parseMapsCoords = (href) => {
    const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(href);
    const center = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(href);
    const match = pin ?? center;
    if (!match)
      return null;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  };

  // src/google.com/google-maps-list-export.helpers.ts
  var sels = {
    feed: '[role="feed"]',
    card: '[role="article"]',
    cardLink: "a.hfpxzc",
    cardName: ".qBF1Pd",
    cardRating: ".MW4etd",
    cardReviews: ".UY7F9",
    cardRatingRow: ".AJB7ye",
    cardRow: ".W4Efsd .W4Efsd",
    cardPhone: ".UsdlK",
    cardNote: ".ah5Ghc",
    panel: '[role="main"][aria-label]',
    panelCategory: "button.DkEaL",
    panelDescription: ".PYvSYb",
    panelItem: "[data-item-id]",
    panelItemText: ".Io6YTe",
    panelRating: '.F7nice [aria-hidden="true"]',
    panelReviews: '.F7nice [role="img"][aria-label]:not(.ceNzKf)',
    panelOffer: "a.RIqCef",
    panelOfferName: ".tzM4nd",
    panelOfferPrice: ".NFP9ae",
    panelStars: "tr[aria-label]",
    panelHours: "td.mxowUb",
    panelMoreHours: '[data-item-id="oh"]',
    panelPrice: ".mgr77e",
    panelTopic: '[role="radio"][aria-label]'
  };
  var textOf = (el) => normalizeWhitespace(el?.textContent ?? "");
  var parsePlaceId = (href) => href.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i)?.[1]?.toLowerCase() ?? "";
  var digitsOf = (text) => text.replace(/\D/g, "");
  var readSegment = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('.google-symbols, [aria-hidden="true"]').forEach((n) => n.remove());
    return textOf(copy).replace(/^[·\s]+|[·\s]+$/g, "");
  };
  var readSegments = (row) => Array.from(row.children).map(readSegment).filter(Boolean);
  var readCard = (card) => {
    const link = card.querySelector(sels.cardLink);
    const href = link?.href ?? "";
    const id = parsePlaceId(href);
    const name = textOf(card.querySelector(sels.cardName));
    if (!id || !name)
      return null;
    const [info, ...rest] = Array.from(card.querySelectorAll(sels.cardRow));
    const [category = "", ...infoRest] = info ? readSegments(info) : [];
    const phone = textOf(card.querySelector(sels.cardPhone));
    const statusEl = rest.flatMap((row) => Array.from(row.children)).find((el) => el.querySelector('span[style*="font-weight"]'));
    const ratingRow = card.querySelector(sels.cardRatingRow);
    const price = Array.from(ratingRow?.children ?? []).filter((el) => !el.querySelector(sels.cardRating)).map(readSegment).filter((text) => /\d|[$€£¥₹₩]/.test(text)).join(" ");
    const coords = parseMapsCoords(href);
    return {
      id,
      placeId: href.match(/!19s(ChIJ[\w-]+)/)?.[1] ?? "",
      name,
      rating: textOf(card.querySelector(sels.cardRating)).replace(",", "."),
      reviews: digitsOf(textOf(card.querySelector(sels.cardReviews))),
      price,
      category,
      address: infoRest.at(-1) ?? "",
      status: statusEl ? readSegment(statusEl) : "",
      phone,
      note: textOf(card.querySelector(sels.cardNote)),
      lat: coords ? String(coords.lat) : "",
      lng: coords ? String(coords.lng) : "",
      url: href.split("?")[0],
      sponsored: Boolean(card.querySelector("h1"))
    };
  };
  var readPlaces = (feed) => {
    const places = new Map;
    feed.querySelectorAll(sels.card).forEach((card) => {
      const place = readCard(card);
      if (!place)
        return;
      const seen = places.get(place.id);
      if (!seen || seen.sponsored && !place.sponsored)
        places.set(place.id, place);
    });
    return [...places.values()];
  };
  var readItem = (panel, selector) => {
    const el = panel.querySelector(selector);
    if (!el)
      return "";
    return textOf(el.querySelector(sels.panelItemText)) || normalizeWhitespace((el.getAttribute("aria-label") ?? "").replace(/^[^:]*:\s*/, ""));
  };
  var readHours = (root) => Array.from(root.querySelector(sels.panelHours)?.closest("table")?.querySelectorAll(sels.panelHours) ?? []).map((cell) => {
    const day = textOf(cell.parentElement?.querySelector("td"));
    const slots = Array.from(cell.querySelectorAll("li")).map(textOf).join(", ");
    return `${day} ${slots || textOf(cell)}`.trim();
  }).join("; ");
  var readLink = (panel, selector) => {
    const href = panel.querySelector(selector)?.href ?? "";
    if (!/^https:\/\/www\.google\.[a-z.]+\/url\?/.test(href))
      return href;
    const params = new URL(href).searchParams;
    return params.get("q") ?? params.get("url") ?? href;
  };
  var readOffers = (panel) => Array.from(panel.querySelectorAll(sels.panelOffer)).map((offer) => {
    const name = textOf(offer.querySelector(sels.panelOfferName));
    const price = textOf(offer.querySelector(sels.panelOfferPrice));
    return name && price ? `${name} (${price})` : name;
  }).filter(Boolean).join("; ");
  var readLabels = (panel, selector) => Array.from(panel.querySelectorAll(selector)).map((el) => normalizeWhitespace(el.getAttribute("aria-label") ?? ""));
  var readStars = (panel) => readLabels(panel, sels.panelStars).map((label) => label.match(/^([1-5])\D+(\d[\d.,\s]*)/)).flatMap((match) => match ? [`${match[1]}: ${digitsOf(match[2])}`] : []).join("; ");
  var readTopics = (panel) => readLabels(panel, sels.panelTopic).map((label) => label.match(/^(.+), \D*(\d[\d.,]*)/)).flatMap((match) => match ? [`${match[1]} (${digitsOf(match[2])})`] : []).join("; ");
  var readPrice = (panel) => {
    const el = panel.querySelector(sels.panelPrice);
    return el ? readSegment(el) : "";
  };
  var readDetails = (panel) => ({
    rating: textOf(panel.querySelector(sels.panelRating)).replace(",", "."),
    reviews: digitsOf(panel.querySelector(sels.panelReviews)?.getAttribute("aria-label") ?? ""),
    price: readPrice(panel),
    category: textOf(panel.querySelector(sels.panelCategory)),
    address: readItem(panel, '[data-item-id="address"]'),
    phone: readItem(panel, '[data-item-id^="phone:"]'),
    website: readLink(panel, 'a[data-item-id="authority"]'),
    hours: readHours(panel),
    plusCode: readItem(panel, '[data-item-id="oloc"]'),
    description: textOf(panel.querySelector(sels.panelDescription)),
    bookingUrl: readLink(panel, 'a[data-item-id^="action:"]'),
    menuUrl: readLink(panel, 'a[data-item-id="menu"]'),
    offers: readOffers(panel),
    stars: readStars(panel),
    topics: readTopics(panel)
  });
  var COLUMNS = [
    ["Name", (p) => p.name],
    ["Rating", (p, d) => d?.rating || p.rating],
    ["Reviews", (p, d) => d?.reviews || p.reviews],
    ["Price", (p, d) => d?.price || p.price],
    ["Category", (p, d) => d?.category || p.category],
    ["Address", (p, d) => d?.address || p.address],
    ["Phone", (p, d) => d?.phone || p.phone],
    ["Website", (_p, d) => d?.website ?? ""],
    ["Booking link", (_p, d) => d?.bookingUrl ?? ""],
    ["Menu", (_p, d) => d?.menuUrl ?? ""],
    ["Status", (p) => p.status],
    ["Hours", (_p, d) => d?.hours ?? ""],
    ["Description", (_p, d) => d?.description ?? ""],
    ["Offers", (_p, d) => d?.offers ?? ""],
    ["Star counts", (_p, d) => d?.stars ?? ""],
    ["Review topics", (_p, d) => d?.topics ?? ""],
    ["Note", (p) => p.note],
    ["Plus code", (_p, d) => d?.plusCode ?? ""],
    ["Latitude", (p) => p.lat],
    ["Longitude", (p) => p.lng],
    ["Place ID", (p) => p.placeId],
    ["Google Maps", (p) => p.url]
  ];
  var toCell = (value) => {
    const text = normalizeWhitespace(value);
    return /^[=+\-@]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  };
  var toTable = (places, details) => {
    const columns = COLUMNS.map(([header, read]) => ({
      header,
      cells: places.map((place) => toCell(read(place, details.get(place.id))))
    })).filter(({ cells }) => cells.some(Boolean));
    return [
      columns.map(({ header }) => header).join("\t"),
      ...places.map((_place, i) => columns.map(({ cells }) => cells[i]).join("\t"))
    ].join(`
`);
  };

  // src/google.com/google-maps-list-export.user.ts
  var STYLE_ID = "google-maps-list-export-style";
  var BAR_ID = "google-maps-list-export-bar";
  var PANEL_TIMEOUT_MS = 30000;
  var HOURS_TIMEOUT_MS = 20000;
  var PANEL_POLL_MS = 100;
  var PANEL_SETTLE_MS = 600;
  var MESSAGE_MS = 3000;
  var CSS = `
#${BAR_ID} {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 24px;
  background: #fff;
  border-bottom: 1px solid #e8eaed;
  font: 500 13px/18px Roboto, Arial, sans-serif;
  color: #5f6368;
}
#${BAR_ID} button {
  padding: 6px 12px;
  border: 1px solid #dadce0;
  border-radius: 16px;
  background: #fff;
  color: #007b8b;
  font: inherit;
  cursor: pointer;
}
#${BAR_ID} button:hover { background: #f1f8f9; }
#${BAR_ID} button:focus-visible { outline: 2px solid #007b8b; outline-offset: 1px; }
`;
  var details = new Map;
  var running = false;
  var stopRequested = false;
  var progress = "";
  var message = "";
  var messageTimer = 0;
  var getFeed = () => Array.from(document.querySelectorAll(sels.feed)).find((feed) => feed.querySelector(sels.cardLink)) ?? null;
  var getPlaces = () => {
    const feed = getFeed();
    return feed ? readPlaces(feed) : [];
  };
  var getPanel = () => document.querySelector(sels.panel);
  var findLink = (id) => Array.from(getFeed()?.querySelectorAll(sels.card) ?? []).filter((card) => !card.querySelector("h1")).map((card) => card.querySelector(sels.cardLink)).find((link) => link && parsePlaceId(link.href) === id) ?? null;
  var isOpen = (place, panel) => parsePlaceId(location.href) === place.id && normalizeWhitespace(panel?.getAttribute("aria-label") ?? "") === place.name;
  var countRows = (panel) => panel.querySelector(sels.panelItem) ? panel.querySelectorAll(`${sels.panelItem}, ${sels.panelStars}, ${sels.panelOffer}`).length : 0;
  var openAndReadHours = async (place, panel) => {
    const more = panel.querySelector(sels.panelMoreHours);
    if (!more)
      return "";
    more.click();
    const deadline = Date.now() + HOURS_TIMEOUT_MS;
    while (Date.now() < deadline && !stopRequested) {
      await sleep(PANEL_POLL_MS);
      const page = document.querySelector(sels.panelHours)?.closest('[role="main"]');
      if (panel.isConnected || !page)
        continue;
      if (normalizeWhitespace(page.textContent ?? "").includes(place.name))
        return readHours(page);
    }
    return "";
  };
  var openAndRead = async (place) => {
    let previous = null;
    if (!isOpen(place, getPanel())) {
      const link = findLink(place.id);
      if (!link)
        return false;
      previous = getPanel();
      link.click();
    }
    const deadline = Date.now() + PANEL_TIMEOUT_MS;
    let rows = 0;
    let stableSince = 0;
    while (Date.now() < deadline && !stopRequested) {
      const panel = getPanel();
      if (panel !== previous && isOpen(place, panel)) {
        const count = countRows(panel);
        if (count !== rows) {
          rows = count;
          stableSince = Date.now();
        } else if (count && Date.now() - stableSince >= PANEL_SETTLE_MS) {
          const read = readDetails(panel);
          details.set(place.id, read);
          if (!read.hours)
            read.hours = await openAndReadHours(place, panel);
          return true;
        }
      }
      await sleep(PANEL_POLL_MS);
    }
    return false;
  };
  var setMessage = (text, ms = MESSAGE_MS) => {
    message = text;
    window.clearTimeout(messageTimer);
    if (ms)
      messageTimer = window.setTimeout(() => setMessage("", 0), ms);
    render();
  };
  var pendingPlaces = (places) => places.filter((place) => !place.sponsored && !details.has(place.id));
  var collectDetails = async () => {
    const pending = pendingPlaces(getPlaces());
    running = true;
    stopRequested = false;
    setMessage("", 0);
    let queue = pending;
    let failed = [];
    try {
      for (let pass = 0;pass < 2 && queue.length && !stopRequested; pass += 1) {
        failed = [];
        for (const [i, place] of queue.entries()) {
          progress = `${pass ? "retry " : ""}${i + 1}/${queue.length}`;
          render();
          const ok = await openAndRead(place);
          if (stopRequested)
            break;
          if (!ok)
            failed.push(place);
        }
        queue = failed;
      }
    } finally {
      running = false;
      setMessage(failed.length ? `${failed.length} could not be read` : "", 0);
    }
  };
  var copyPlaces = async () => {
    const places = getPlaces();
    if (!places.length)
      return;
    const ok = await copyTextWithFallback(toTable(places, details), "Copy places");
    if (ok)
      setMessage(`Copied ${places.length}`);
  };
  var onDetailsClick = () => {
    if (running) {
      stopRequested = true;
      return;
    }
    collectDetails();
  };
  var buildBar = () => {
    const copy = createElement("button", { type: "button", onclick: () => void copyPlaces() });
    copy.dataset.role = "copy";
    const open = createElement("button", { type: "button", onclick: onDetailsClick });
    open.dataset.role = "details";
    const status = createElement("span");
    status.dataset.role = "status";
    status.setAttribute("role", "status");
    return createElement("div", { id: BAR_ID }, [copy, open, status]);
  };
  var setText = (bar, role, text) => {
    const el = bar.querySelector(`[data-role="${role}"]`);
    if (el && el.textContent !== text)
      el.textContent = text;
  };
  var render = () => {
    const feed = getFeed();
    let bar = document.getElementById(BAR_ID);
    if (!feed) {
      bar?.remove();
      return;
    }
    if (!bar || bar.parentElement !== feed) {
      bar?.remove();
      injectCSS(STYLE_ID, CSS);
      bar = buildBar();
      const first = Array.from(feed.children).find((el) => el.querySelector(sels.cardLink));
      feed.insertBefore(bar, first ?? null);
    }
    const places = getPlaces();
    const pending = pendingPlaces(places).length;
    const read = places.filter((place) => details.has(place.id)).length;
    const openButton = bar.querySelector('[data-role="details"]');
    if (openButton) {
      openButton.hidden = !running && !pending;
      openButton.title = "Clicks each place to add its website, hours, and full address to the copy";
    }
    setText(bar, "copy", `Copy ${places.length} places`);
    setText(bar, "details", running ? `Stop (${progress})` : `Open each for details (${pending})`);
    setText(bar, "status", message || (read ? `${read} with details` : ""));
  };
  var main = () => {
    render();
    observeDomChanges(render, { debounceMs: 300 }).observe(document.body);
  };
  runWhenReady(main);
})();
