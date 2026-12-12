// ==UserScript==
// @name                 Google Feeling Lucky Redirect
// @author               AZ
// @description          automatically redirects to the first result when a "Feeling Lucky" search link is opened
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-feeling-lucky.user.js
// @grant                none
// @license              MIT
// @match                https://www.google.com/search?q=*
// @match                https://www.google.com/url?q=*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/google.com/google-feeling-lucky.user.js
// @version              0.1.2
// ==/UserScript==

'use strict';
(() => {

  // src/google.com/google-feeling-lucky.helpers.ts
  var NAVIGABLE_PROTOCOLS = new Set(["http:", "https:"]);
  var toNavigableUrl = (raw) => {
    if (!raw)
      return null;
    let parsed;
    try {
      parsed = new URL(raw);
    } catch (_e) {
      return null;
    }
    return NAVIGABLE_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
  };
  var getRedirectTarget = (url) => {
    if (url.pathname !== "/url")
      return null;
    return toNavigableUrl(url.searchParams.get("q"));
  };
  var isLuckySearch = (url) => url.pathname === "/search" && url.searchParams.has("btnI");

  // src/google.com/google-feeling-lucky.user.ts
  var redirectToUrl = (target) => {
    console.log(`Redirecting to ${target}`);
    window.location.href = target;
  };
  var url = new URL(window.location.href);
  if (isLuckySearch(url)) {
    const firstResult = document.querySelector("div.g > div > div > div > a");
    const target = toNavigableUrl(firstResult?.href);
    if (target)
      redirectToUrl(target);
  }
  var redirectTarget = getRedirectTarget(url);
  if (redirectTarget)
    redirectToUrl(redirectTarget);
})();
