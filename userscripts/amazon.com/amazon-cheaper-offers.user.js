// ==UserScript==
// @name                 Amazon Cheaper Offers
// @author               Zare
// @description          show used and other-seller offers that beat the buy box under the main price
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/amazon.com/amazon-cheaper-offers.user.js
// @grant                none
// @license              MIT
// @match                https://www.amazon.com/dp/*
// @match                https://www.amazon.com/*/dp/*
// @match                https://www.amazon.com/gp/product/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/amazon.com/amazon-cheaper-offers.user.js
// @version              1.1.0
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

  // src/lib/text.ts
  var normalizeWhitespace = (value) => (value ?? "").replace(/\s+/g, " ").trim();

  // src/amazon.com/amazon-cheaper-offers.helpers.ts
  var OFFERS_PAGE_SIZE = 10;
  var toCents = (dollars) => Math.round(dollars * 100);
  var formatCents = (cents) => `$${(cents / 100).toFixed(2)}`;
  var getAsinFromPath = (pathname) => pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1].toUpperCase() ?? null;
  var getWaivableShipping = (raw) => {
    if (!raw.isConditionallyFree || !raw.shippingCharge || raw.freeShippingThreshold === null) {
      return null;
    }
    return { chargeCents: toCents(raw.shippingCharge), freeOverDollars: raw.freeShippingThreshold };
  };
  var getPaidShippingCents = (raw) => {
    const charge = toCents(raw.shippingCharge);
    if (raw.deliveryPrice === null)
      return charge;
    const paid = raw.deliveryPrice.match(/\$([\d,.]+)/);
    if (paid)
      return toCents(parseFloat(paid[1].replaceAll(",", "")));
    return raw.isConditionallyFree ? charge : 0;
  };
  var toPricedOffer = (raw) => {
    const priceCents = toCents(raw.price);
    const waivableShipping = getWaivableShipping(raw);
    const shippingCents = waivableShipping ? 0 : getPaidShippingCents(raw);
    return {
      condition: raw.condition,
      seller: raw.seller,
      priceCents,
      shippingCents,
      waivableShipping,
      totalCents: priceCents + shippingCents
    };
  };
  var shouldLookUpNewOffers = (offers) => offers.length >= OFFERS_PAGE_SIZE && !offers.some((offer) => offer.condition === "New");
  var selectCheaperOffers = (offers, featured) => {
    const bestByCondition = new Map;
    offers.forEach((offer) => {
      if (featured && offer.totalCents >= featured.totalCents)
        return;
      const best = bestByCondition.get(offer.condition);
      if (!best || offer.totalCents < best.totalCents)
        bestByCondition.set(offer.condition, offer);
    });
    return [...bestByCondition.values()].sort((a, b) => a.totalCents - b.totalCents);
  };
  var formatShipping = (offer) => {
    if (offer.shippingCents)
      return `incl. ${formatCents(offer.shippingCents)} shipping`;
    if (!offer.waivableShipping)
      return "free shipping";
    const { chargeCents, freeOverDollars } = offer.waivableShipping;
    return `${formatCents(chargeCents)} shipping under $${freeOverDollars}`;
  };

  // src/amazon.com/amazon-cheaper-offers.css
  var amazon_cheaper_offers_default = `#vm-cheaper-offers {
  margin: 6px 0 10px;
  color: #0f1111;
  font-size: 13px;
  line-height: 1.35;
}
#vm-cheaper-offers .vm-co-header {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  align-items: baseline;
}
#vm-cheaper-offers .vm-co-title {
  font-weight: 700;
}
#vm-cheaper-offers .vm-co-reference {
  color: #565959;
  font-size: 12px;
}
#vm-cheaper-offers .vm-co-offer {
  display: flex;
  flex-wrap: wrap;
  gap: 0 8px;
  align-items: baseline;
  padding: 2px 0;
  color: #0f1111;
  text-decoration: none;
}
#vm-cheaper-offers .vm-co-offer:hover .vm-co-condition {
  color: #c7511f;
  text-decoration: underline;
}
#vm-cheaper-offers .vm-co-total {
  font-size: 16px;
  font-weight: 700;
}
#vm-cheaper-offers .vm-co-save {
  color: #007600;
  font-weight: 700;
}
#vm-cheaper-offers .vm-co-detail {
  color: #565959;
  font-size: 12px;
}
`;

  // src/amazon.com/amazon-cheaper-offers.user.ts
  var STYLE_ID = "vm-cheaper-offers-style";
  var BAR_ID = "vm-cheaper-offers";
  var OFFERS_URL = "/gp/product/ajax/aodAjaxMain/ref=dp_aod_ALL_mbc";
  var NEW_OFFERS_FILTER = { all: true, new: true };
  var sels = {
    featuredOffer: "#aod-pinned-offer",
    offer: '[id="aod-offer"]',
    price: "[data-csa-c-price-to-pay]",
    delivery: "[data-csa-c-delivery-price]",
    condition: "#aod-offer-heading",
    seller: "#aod-offer-soldBy .a-col-right a, #aod-offer-soldBy .a-col-right span",
    offersDrawerLink: "#aod-ingress-link"
  };
  var BAR_ANCHORS = [
    "#centerCol #corePriceDisplay_desktop_feature_div",
    "#rightCol #corePriceDisplay_desktop_feature_div",
    "#above-dp-container"
  ];
  var activeAsin = null;
  var bar = null;
  var fetchOffersDoc = async (asin, filters) => {
    const params = new URLSearchParams({ asin, pc: "dp", experienceId: "aodAjaxMain" });
    if (filters)
      params.set("filters", JSON.stringify(filters));
    const res = await fetch(`${OFFERS_URL}?${params}`);
    if (!res.ok)
      throw new Error(`offers request failed with status ${res.status}`);
    return new DOMParser().parseFromString(await res.text(), "text/html");
  };
  var readOffer = (el) => {
    const priceEl = el.querySelector(sels.price);
    const price = Number(priceEl?.getAttribute("data-csa-c-price-to-pay"));
    if (!priceEl || !(price > 0))
      return null;
    const deliveryEl = el.querySelector(sels.delivery);
    return {
      condition: normalizeWhitespace(el.querySelector(sels.condition)?.textContent),
      seller: normalizeWhitespace(el.querySelector(sels.seller)?.textContent),
      price,
      deliveryPrice: deliveryEl?.getAttribute("data-csa-c-delivery-price") ?? null,
      shippingCharge: Number(priceEl.getAttribute("data-csa-c-shipping-charge")) || 0,
      freeShippingThreshold: Number(priceEl.getAttribute("data-csa-c-ship-free-threshold")) || null,
      isConditionallyFree: deliveryEl?.getAttribute("data-csa-c-mir-sub-type") === "CONDITIONALLY_FREE"
    };
  };
  var readOffers = (doc) => Array.from(doc.querySelectorAll(sels.offer)).map(readOffer).filter((raw) => raw !== null).map(toPricedOffer);
  var loadOffers = async (asin) => {
    const doc = await fetchOffersDoc(asin);
    const featuredEl = doc.querySelector(sels.featuredOffer);
    const featuredRaw = featuredEl ? readOffer(featuredEl) : null;
    const offers = readOffers(doc);
    if (shouldLookUpNewOffers(offers)) {
      offers.push(...readOffers(await fetchOffersDoc(asin, NEW_OFFERS_FILTER)));
    }
    return { featured: featuredRaw ? toPricedOffer(featuredRaw) : null, offers };
  };
  var openOffersDrawer = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    const link = document.querySelector(sels.offersDrawerLink);
    if (!link)
      return;
    event.preventDefault();
    link.click();
  };
  var buildOffer = (asin, offer, featured) => {
    const detail = `${offer.seller} · ${formatShipping(offer)}`;
    const link = createElement("a", {
      className: "vm-co-offer",
      href: `/gp/offer-listing/${asin}`,
      title: detail,
      onclick: openOffersDrawer
    }, [
      createElement("span", { className: "vm-co-total" }, [formatCents(offer.totalCents)]),
      createElement("span", { className: "vm-co-condition" }, [offer.condition])
    ]);
    if (featured) {
      const saved = formatCents(featured.totalCents - offer.totalCents);
      link.append(createElement("span", { className: "vm-co-save" }, [`save ${saved}`]));
    }
    link.append(createElement("span", { className: "vm-co-detail" }, [detail]));
    return link;
  };
  var placeBar = () => {
    if (!bar || bar.isConnected)
      return;
    const anchor = BAR_ANCHORS.map((sel) => document.querySelector(sel)).find(Boolean);
    anchor?.after(bar);
  };
  var describeFeatured = (featured) => {
    if (!featured)
      return "no buy box offer";
    if (!featured.shippingCents)
      return null;
    return `vs buy box ${formatCents(featured.totalCents)} ${formatShipping(featured)}`;
  };
  var buildBar = (asin, offers, featured) => {
    const header = createElement("div", { className: "vm-co-header" }, [
      createElement("span", { className: "vm-co-title" }, [
        featured ? "Cheaper offers" : "Cheapest offers"
      ])
    ]);
    const reference = describeFeatured(featured);
    if (reference) {
      header.append(createElement("span", { className: "vm-co-reference" }, [reference]));
    }
    return createElement("section", { id: BAR_ID }, [
      header,
      createElement("div", { className: "vm-co-list" }, offers.map((offer) => buildOffer(asin, offer, featured)))
    ]);
  };
  var refresh = async () => {
    const asin = getAsinFromPath(window.location.pathname);
    if (!asin || asin === activeAsin)
      return;
    activeAsin = asin;
    bar?.remove();
    bar = null;
    try {
      const { featured, offers } = await loadOffers(asin);
      if (asin !== activeAsin)
        return;
      const cheaper = selectCheaperOffers(offers, featured);
      if (!cheaper.length)
        return;
      bar = buildBar(asin, cheaper, featured);
      placeBar();
    } catch (err) {
      console.warn("[Amazon Cheaper Offers] could not load offers", err);
    }
  };
  injectCSS(STYLE_ID, amazon_cheaper_offers_default);
  refresh();
  watchLocationChange(() => void refresh(), { debounceMs: 300 });
  observeDomChanges(placeBar, { shouldRun: () => bar !== null && !bar.isConnected }).observe(document.body);
})();
