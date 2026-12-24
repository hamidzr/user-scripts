// ==UserScript==
// @name         Add to Roamline
// @namespace    https://roamline.lbyte.app
// @version      1.0.1798073773
// @description  Send a place open in Google Maps to a Roamline trip or route.
// @match        https://www.google.com/maps/*
// @match        https://google.com/maps/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      roamline.lbyte.app
// @connect      auth.latentbyte.com
// @run-at       document-idle
// @noframes
// @license      MIT
// @homepageURL  https://roamline.lbyte.app
// @downloadURL  https://roamline.lbyte.app/add-to-roamline.user.js
// @updateURL    https://roamline.lbyte.app/add-to-roamline.user.js
// ==/UserScript==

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
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };

  // src/userscript/add-to-roamline.ts
  var exports_add_to_roamline = {};
  __export(exports_add_to_roamline, {
    BASE_URL: () => BASE_URL,
    DEVICE_CLIENT_ID: () => DEVICE_CLIENT_ID,
    LOGTO_ENDPOINT: () => LOGTO_ENDPOINT,
    managerEnv: () => managerEnv,
    mountAddToRoamline: () => mountAddToRoamline,
    readMapsPlace: () => readMapsPlace,
    stopBody: () => stopBody
  });

  // shared/clip-text.ts
  function clipText(value, max) {
    return value.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");
  }

  // src/lbkit/device-auth.ts
  var DEVICE_AUTH_STORAGE_KEY = "lbkit.device-auth";
  var DEVICE_AUTH_REFRESH_MARGIN_MS = 60000;
  var REQUEST_TIMEOUT_MS = 1e4;
  var DEVICE_CODE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
  var ERROR_CODE = /^[\w.-]{1,64}$/;

  class DeviceAuthError extends Error {
    code;
    status;
    constructor(code, status) {
      super(status === undefined ? `device auth failed: ${code}` : `device auth failed: ${code} (status ${status})`);
      this.name = "DeviceAuthError";
      this.code = code;
      this.status = status;
    }
  }
  function defaultSleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DeviceAuthError("aborted"));
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DeviceAuthError("aborted"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }
  function asRecord(value) {
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }
  function oauthCode(data) {
    return typeof data.error === "string" && ERROR_CODE.test(data.error) ? data.error : undefined;
  }
  function positiveSeconds(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
  }
  function completeVerificationUri(verificationUri, userCode) {
    try {
      const url = new URL(verificationUri);
      url.searchParams.set("user_code", userCode);
      return url.toString();
    } catch {
      return;
    }
  }

  class DeviceAuthClient {
    deviceUrl;
    tokenUrl;
    clientId;
    resource;
    scope;
    storage;
    storageKey;
    fetchFn;
    sleep;
    now;
    pending = null;
    inflightRefresh = null;
    constructor(options) {
      const endpoint = options.logtoEndpoint.replace(/\/+$/, "").replace(/\/oidc$/, "");
      if (!endpoint)
        throw new Error("DeviceAuthClient: logtoEndpoint is empty");
      if (!options.clientId)
        throw new Error("DeviceAuthClient: clientId is empty");
      if (!options.resource)
        throw new Error("DeviceAuthClient: resource is empty");
      if (!options.storage)
        throw new Error("DeviceAuthClient: storage is required");
      this.deviceUrl = `${endpoint}/oidc/device/auth`;
      this.tokenUrl = `${endpoint}/oidc/token`;
      this.clientId = options.clientId;
      this.resource = options.resource;
      const scopes = ["openid", "offline_access"];
      for (const scope of options.scopes ?? []) {
        const trimmed = scope.trim();
        if (trimmed && !scopes.includes(trimmed))
          scopes.push(trimmed);
      }
      this.scope = scopes.join(" ");
      this.storage = options.storage;
      this.storageKey = options.storageKey || DEVICE_AUTH_STORAGE_KEY;
      this.fetchFn = options.fetch;
      this.sleep = options.sleep ?? defaultSleep;
      this.now = options.now ?? Date.now;
    }
    async start() {
      const data = await this.postForm(this.deviceUrl, {
        client_id: this.clientId,
        resource: this.resource,
        scope: this.scope
      });
      const deviceCode = data.device_code;
      const userCode = data.user_code;
      const verificationUri = data.verification_uri;
      const expiresIn = positiveSeconds(data.expires_in);
      if (typeof deviceCode !== "string" || !deviceCode || typeof userCode !== "string" || !userCode || typeof verificationUri !== "string" || !verificationUri || expiresIn === undefined) {
        throw new DeviceAuthError("malformed_response");
      }
      const intervalSeconds = positiveSeconds(data.interval);
      const complete = typeof data.verification_uri_complete === "string" && data.verification_uri_complete ? data.verification_uri_complete : completeVerificationUri(verificationUri, userCode);
      const device = {
        deviceCode,
        userCode,
        verificationUri,
        expiresIn,
        interval: Math.max(5, intervalSeconds ?? 5),
        ...complete ? { verificationUriComplete: complete } : {}
      };
      this.pending = { device, startedAt: this.now() };
      return device;
    }
    async poll(device, options = {}) {
      const pending = device === undefined ? this.pending : this.pending?.device.deviceCode === device.deviceCode ? this.pending : null;
      const active = device ?? pending?.device;
      if (!active)
        throw new DeviceAuthError("no_device_authorization");
      const signal = options.signal;
      const startedAt = pending?.startedAt ?? this.now();
      const deadline = startedAt + active.expiresIn * 1000;
      let intervalMs = Math.max(5, active.interval) * 1000;
      for (;; ) {
        if (signal?.aborted)
          throw new DeviceAuthError("aborted");
        if (this.now() >= deadline) {
          this.clearPending(active);
          throw new DeviceAuthError("expired_token");
        }
        await this.sleep(intervalMs, signal);
        if (signal?.aborted)
          throw new DeviceAuthError("aborted");
        if (this.now() >= deadline) {
          this.clearPending(active);
          throw new DeviceAuthError("expired_token");
        }
        let data;
        let status;
        try {
          const result = await this.postFormRaw(this.tokenUrl, {
            grant_type: DEVICE_CODE_GRANT,
            device_code: active.deviceCode,
            client_id: this.clientId,
            resource: this.resource
          }, signal);
          data = result.data;
          status = result.status;
        } catch (error) {
          if (error instanceof DeviceAuthError)
            throw error;
          throw new DeviceAuthError("network_error");
        }
        const code = oauthCode(data);
        if (status >= 200 && status < 300 && typeof data.access_token === "string" && data.access_token) {
          const tokens = this.tokenSetFrom(data, "");
          if (!tokens)
            throw new DeviceAuthError("malformed_response", status);
          await this.save(tokens);
          this.clearPending(active);
          return tokens.accessToken;
        }
        if (code === "authorization_pending")
          continue;
        if (code === "slow_down") {
          intervalMs += 5000;
          continue;
        }
        this.clearPending(active);
        throw new DeviceAuthError(code ?? `http_${status}`, status);
      }
    }
    async getAccessToken() {
      const stored = await this.load();
      if (stored) {
        if (stored.accessToken && stored.expiresAt - DEVICE_AUTH_REFRESH_MARGIN_MS > this.now()) {
          return stored.accessToken;
        }
        if (!stored.refreshToken) {
          await this.storage.remove(this.storageKey);
          throw new DeviceAuthError("signed_out");
        }
      } else {
        throw new DeviceAuthError("signed_out");
      }
      if (!this.inflightRefresh) {
        const request = this.refresh(stored.refreshToken).finally(() => {
          if (this.inflightRefresh === request)
            this.inflightRefresh = null;
        });
        this.inflightRefresh = request;
      }
      return this.inflightRefresh;
    }
    async signOut() {
      this.pending = null;
      await this.storage.remove(this.storageKey);
    }
    clearPending(device) {
      if (this.pending?.device.deviceCode === device.deviceCode)
        this.pending = null;
    }
    async refresh(refreshToken) {
      let data;
      let status;
      try {
        const result = await this.postFormRaw(this.tokenUrl, {
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: this.clientId,
          resource: this.resource
        });
        data = result.data;
        status = result.status;
      } catch (error) {
        if (error instanceof DeviceAuthError)
          throw error;
        throw new DeviceAuthError("network_error");
      }
      const code = oauthCode(data);
      if (status >= 200 && status < 300 && typeof data.access_token === "string" && data.access_token) {
        const tokens = this.tokenSetFrom(data, refreshToken);
        if (!tokens)
          throw new DeviceAuthError("malformed_response", status);
        await this.save(tokens);
        return tokens.accessToken;
      }
      if (code === "invalid_grant") {
        await this.storage.remove(this.storageKey);
        throw new DeviceAuthError("signed_out", status);
      }
      throw new DeviceAuthError(code ?? `http_${status}`, status);
    }
    tokenSetFrom(data, fallbackRefreshToken) {
      if (typeof data.access_token !== "string" || !data.access_token)
        return null;
      const expiresIn = positiveSeconds(data.expires_in);
      if (expiresIn === undefined)
        return null;
      return {
        accessToken: data.access_token,
        refreshToken: typeof data.refresh_token === "string" && data.refresh_token ? data.refresh_token : fallbackRefreshToken,
        expiresAt: this.now() + expiresIn * 1000
      };
    }
    async load() {
      const raw = await this.storage.get(this.storageKey);
      if (raw === null || raw === "")
        return null;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        await this.storage.remove(this.storageKey);
        return null;
      }
      const data = asRecord(parsed);
      if (typeof data.accessToken !== "string" || typeof data.expiresAt !== "number") {
        await this.storage.remove(this.storageKey);
        return null;
      }
      return {
        accessToken: data.accessToken,
        refreshToken: typeof data.refreshToken === "string" ? data.refreshToken : "",
        expiresAt: data.expiresAt
      };
    }
    async save(tokens) {
      await this.storage.set(this.storageKey, JSON.stringify(tokens));
    }
    async postForm(url, fields) {
      const { data, status } = await this.postFormRaw(url, fields);
      if (status < 200 || status >= 300) {
        throw new DeviceAuthError(oauthCode(data) ?? `http_${status}`, status);
      }
      return data;
    }
    async postFormRaw(url, fields, signal) {
      const doFetch = this.fetchFn ?? ((u, init) => globalThis.fetch(u, init));
      const init = {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json"
        },
        body: new URLSearchParams(fields).toString(),
        redirect: "error"
      };
      const timeout = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined;
      if (signal && timeout && "any" in AbortSignal) {
        init.signal = AbortSignal.any([signal, timeout]);
      } else {
        const only = signal ?? timeout;
        if (only)
          init.signal = only;
      }
      let res;
      try {
        res = await doFetch(url, init);
      } catch (error) {
        if (signal?.aborted)
          throw new DeviceAuthError("aborted");
        const name = error instanceof Error ? error.name : "";
        if (name === "AbortError" || name === "TimeoutError") {
          throw new DeviceAuthError(signal ? "aborted" : "network_error");
        }
        throw error;
      }
      let json = null;
      try {
        json = await res.json();
      } catch {}
      return { data: asRecord(json), status: res.status };
    }
  }

  // src/userscript/add-to-roamline.ts
  var BASE_URL = "https://roamline.lbyte.app";
  var LOGTO_ENDPOINT = "https://auth.latentbyte.com";
  var DEVICE_CLIENT_ID = "2yk5xx29eynapix7tohb3";
  var STOP_NAME_MAX = 120;
  var AUTH_STORAGE_KEY = "roamline.device-auth";
  var LEGACY_TOKEN_KEY = "roamline.token";
  var FEATURE_ID = /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i;
  var PIN = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/;
  var VIEW = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/;
  function inRange(lat, lon) {
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  }
  function cleanText(text) {
    const trimmed = text?.replace(/\s+/g, " ").trim();
    return trimmed ? clipText(trimmed, 200) : null;
  }
  function readMapsPlace(href, doc) {
    const url = new URL(href);
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {}
    const placePath = path.match(/\/maps\/place\/([^/]+)/);
    if (!placePath)
      return null;
    const feature = path.match(FEATURE_ID);
    if (!feature?.[1])
      return null;
    const afterFeature = path.slice((feature.index ?? 0) + feature[0].length);
    const pin = afterFeature.match(PIN) ?? path.match(VIEW);
    if (!pin)
      return null;
    const lat = Number(pin[1]);
    const lon = Number(pin[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inRange(lat, lon))
      return null;
    const mains = [...doc.querySelectorAll('[role="main"]')].reverse();
    const main = mains.find((region) => region.hasAttribute("aria-label")) ?? mains[0];
    const name = cleanText(main?.querySelector("h1")?.textContent) ?? cleanText(main?.getAttribute("aria-label")) ?? cleanText((placePath[1] ?? "").replace(/\+/g, " "));
    if (!name)
      return null;
    const category = cleanText(main?.querySelector('button[jsaction*=".category"]')?.textContent);
    return {
      name,
      sourceId: feature[1].toLowerCase(),
      category: category ? clipText(category, 80) : null,
      lat,
      lon
    };
  }
  function stopBody(place) {
    return {
      name: clipText(place.name, STOP_NAME_MAX).trim(),
      poi: {
        source: "google",
        sourceId: place.sourceId,
        name: place.name,
        categories: place.category ? [place.category] : [],
        lat: place.lat,
        lon: place.lon
      }
    };
  }
  var KEYS = {
    pick: "roamline.lastPick",
    spot: "roamline.panelSpot",
    lease: "roamline.refreshLease"
  };
  var REFRESH_LEASE_MS = 15000;
  function defaultWait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function freshStoredToken(env) {
    try {
      const raw = env.get(AUTH_STORAGE_KEY);
      if (!raw)
        return null;
      const parsed = JSON.parse(raw);
      const now = env.authNow ? env.authNow() : Date.now();
      return typeof parsed.accessToken === "string" && parsed.accessToken && typeof parsed.expiresAt === "number" && parsed.expiresAt - DEVICE_AUTH_REFRESH_MARGIN_MS > now ? parsed.accessToken : null;
    } catch {
      return null;
    }
  }
  function lastPick(env) {
    try {
      const value = JSON.parse(env.get(KEYS.pick) ?? "null");
      return value && typeof value.tripId === "string" ? value : null;
    } catch {
      return null;
    }
  }
  function errorText(response) {
    const code = response.body?.error;
    if (response.status === 0)
      return "Could not reach Roamline. Check your connection.";
    if (response.status === 401)
      return "Roamline did not accept the sign-in. Sign in again.";
    if (response.status === 404)
      return "That trip or route is gone. Pick another.";
    if (code === "already-on-route")
      return "That place is already on this route.";
    if (response.status === 429)
      return "Too many adds at once. Try again in a minute.";
    return `Roamline said ${response.status}${code ? ` (${code})` : ""}.`;
  }
  var STYLE = `
  :host { all: initial; }
  /* .panel sets display, which would beat the hidden attribute's own display: none */
  [hidden] { display: none !important; }
  .btn { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 2147483000;
    font: 600 14px/1 system-ui, sans-serif; color: #fff; background: #0f766e; border: 0;
    border-radius: 999px; padding: 12px 18px; box-shadow: 0 2px 10px rgb(0 0 0 / 0.3); cursor: pointer; }
  .panel { position: fixed; left: 50%; bottom: 80px; transform: translateX(-50%); z-index: 2147483000;
    width: min(360px, calc(100vw - 24px)); box-sizing: border-box; padding: 14px; border-radius: 12px;
    background: #fff; color: #1f2937; font: 14px/1.4 system-ui, sans-serif;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.3); display: grid; gap: 8px; }
  .bar { display: flex; align-items: center; justify-content: space-between; margin: -6px -6px 0;
    padding: 2px 2px 2px 6px; font-weight: 700; color: #0f766e; cursor: move; user-select: none; touch-action: none; }
  .body { display: grid; gap: 8px; }
  .note { color: #92400e; }
  label { display: grid; gap: 4px; font-weight: 600; }
  input, select { font: inherit; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 6px; }
  .row { display: flex; gap: 8px; justify-content: flex-end; }
  button.go { background: #0f766e; color: #fff; border: 0; border-radius: 6px; padding: 8px 12px; font: inherit; cursor: pointer; }
  button.plain { background: none; border: 0; color: #0f766e; font: inherit; cursor: pointer; }
  .msg { margin: 0; }
  .err { color: #b91c1c; }
  a { color: #0f766e; }
`;
  function mountAddToRoamline(doc, env, location, watch) {
    const host = doc.createElement("div");
    host.id = "add-to-roamline";
    doc.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    const style = doc.createElement("style");
    style.textContent = STYLE;
    const button = doc.createElement("button");
    button.className = "btn";
    button.type = "button";
    button.textContent = "Add to Roamline";
    button.hidden = true;
    const panel = doc.createElement("div");
    panel.className = "panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Add to Roamline");
    const bar = doc.createElement("div");
    bar.className = "bar";
    bar.textContent = "Add to Roamline";
    bar.title = "Drag to move";
    const shut = doc.createElement("button");
    shut.className = "plain";
    shut.type = "button";
    shut.textContent = "×";
    shut.setAttribute("aria-label", "Close");
    shut.addEventListener("click", () => {
      panel.hidden = true;
    });
    bar.append(shut);
    const body = doc.createElement("div");
    body.className = "body";
    panel.append(bar, body);
    root.append(style, button, panel);
    const restoreSpot = makeMovable();
    let picker = null;
    let shownId = null;
    env.remove(LEGACY_TOKEN_KEY);
    const auth = new DeviceAuthClient({
      logtoEndpoint: LOGTO_ENDPOINT,
      clientId: env.deviceClientId ?? DEVICE_CLIENT_ID,
      resource: `${BASE_URL}/mcp/account`,
      scopes: ["roamline:account"],
      storage: { get: env.get, set: env.set, remove: env.remove },
      storageKey: AUTH_STORAGE_KEY,
      ...env.deviceFetch ? { fetch: env.deviceFetch } : {},
      ...env.authSleep ? { sleep: env.authSleep } : {},
      ...env.authNow ? { now: env.authNow } : {}
    });
    async function bearer() {
      const wait = env.authSleep ?? defaultWait;
      const now = () => env.authNow ? env.authNow() : Date.now();
      if (freshStoredToken(env) || !env.get(AUTH_STORAGE_KEY))
        return auth.getAccessToken();
      let lease = null;
      for (let attempt = 0;attempt < 20 && lease === null; attempt++) {
        const current = env.get(KEYS.lease);
        const expiry = current ? Number(current.split(":")[0]) : Number.NaN;
        if (!current || !Number.isFinite(expiry) || expiry <= now()) {
          lease = `${now() + REFRESH_LEASE_MS}:${Math.random().toString(36).slice(2)}`;
          env.set(KEYS.lease, lease);
          break;
        }
        await wait(750);
        if (freshStoredToken(env))
          return auth.getAccessToken();
      }
      try {
        return await auth.getAccessToken();
      } finally {
        if (lease !== null && env.get(KEYS.lease) === lease)
          env.remove(KEYS.lease);
      }
    }
    async function api(method, path, body) {
      let token;
      try {
        token = await bearer();
      } catch (error) {
        if (error instanceof DeviceAuthError && error.code === "signed_out")
          return { status: 401, body: { error: "signed_out" } };
        return { status: 0, body: { error: "network" } };
      }
      return env.request(method, `${BASE_URL}${path}`, token, body);
    }
    function el(tag, props = {}) {
      const node = doc.createElement(tag);
      Object.assign(node, props);
      return node;
    }
    function message(text, isError = false) {
      const p = el("p", { className: isError ? "msg err" : "msg", textContent: text });
      p.setAttribute("role", isError ? "alert" : "status");
      return p;
    }
    function makeMovable() {
      const view = doc.defaultView;
      const place = (left, top) => {
        const maxLeft = Math.max(0, (view?.innerWidth ?? 0) - panel.offsetWidth);
        const maxTop = Math.max(0, (view?.innerHeight ?? 0) - panel.offsetHeight);
        const spot = {
          left: Math.round(Math.min(Math.max(0, left), maxLeft)),
          top: Math.round(Math.min(Math.max(0, top), maxTop))
        };
        Object.assign(panel.style, {
          left: `${spot.left}px`,
          top: `${spot.top}px`,
          bottom: "auto",
          transform: "none"
        });
        return spot;
      };
      let grab = null;
      bar.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.target !== bar)
          return;
        const box = panel.getBoundingClientRect();
        grab = { x: event.clientX - box.left, y: event.clientY - box.top };
        bar.setPointerCapture?.(event.pointerId);
        event.preventDefault();
      });
      bar.addEventListener("pointermove", (event) => {
        if (grab)
          place(event.clientX - grab.x, event.clientY - grab.y);
      });
      const drop = (event) => {
        if (!grab)
          return;
        const spot = place(event.clientX - grab.x, event.clientY - grab.y);
        grab = null;
        env.set(KEYS.spot, JSON.stringify(spot));
      };
      bar.addEventListener("pointerup", drop);
      bar.addEventListener("pointercancel", drop);
      return () => {
        try {
          const spot = JSON.parse(env.get(KEYS.spot) ?? "null");
          if (spot && Number.isFinite(spot.left) && Number.isFinite(spot.top))
            place(spot.left, spot.top);
        } catch {}
      };
    }
    function showSignIn(note) {
      picker = null;
      const help = el("p", {
        className: "msg",
        textContent: "Sign in with your Roamline account to add places from Maps."
      });
      const signIn = el("button", {
        className: "go",
        type: "button",
        textContent: "Sign in to Roamline"
      });
      signIn.addEventListener("click", () => void startSignIn());
      const row = el("div", { className: "row" });
      row.append(signIn);
      body.replaceChildren(...note ? [message(note, true)] : [], help, row);
    }
    async function startSignIn() {
      body.replaceChildren(message("Starting sign-in..."));
      let device;
      try {
        device = await auth.start();
      } catch {
        showSignIn("Sign-in could not start. Try again.");
        return;
      }
      const controller = new AbortController;
      const code = el("p", { className: "msg" });
      code.append("Enter this code on the sign-in page: ", el("strong", { textContent: device.userCode }));
      const link = el("a", {
        href: device.verificationUriComplete ?? device.verificationUri,
        target: "_blank",
        rel: "noopener",
        textContent: "Open the sign-in page"
      });
      const linkLine = el("p", { className: "msg" });
      linkLine.append(link);
      const cancel = el("button", { className: "plain", type: "button", textContent: "Cancel" });
      cancel.addEventListener("click", () => controller.abort());
      const row = el("div", { className: "row" });
      row.append(cancel);
      body.replaceChildren(code, linkLine, row);
      try {
        await auth.poll(device, { signal: controller.signal });
      } catch (error) {
        if (error instanceof DeviceAuthError && error.code === "aborted")
          showSignIn();
        else if (error instanceof DeviceAuthError && error.code === "access_denied")
          showSignIn("Sign-in was declined. Try again.");
        else if (error instanceof DeviceAuthError && error.code === "expired_token")
          showSignIn("That code expired. Try again.");
        else
          showSignIn("Sign-in did not finish. Try again.");
        return;
      }
      showPicker();
    }
    async function loadTrip(tripId) {
      const response = await api("GET", `/api/trips/${encodeURIComponent(tripId)}`);
      if (response.status !== 200)
        return response;
      const detail = response.body;
      const routes = (detail.variants ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        isSelected: v.isSelected
      }));
      const added = new Map;
      for (const stop of detail.stops ?? []) {
        if (stop.poi?.source !== "google")
          continue;
        const on = (detail.variants ?? []).filter((v) => v.stops.some((s) => s.stopId === stop.id)).map((v) => ({ id: v.id, name: v.name }));
        added.set(stop.poi.sourceId, [
          ...added.get(stop.poi.sourceId) ?? [],
          { stopId: stop.id, routes: on }
        ]);
      }
      return { routes, added };
    }
    async function showPicker() {
      picker = null;
      const opened = readMapsPlace(location.href, doc);
      if (!opened) {
        body.replaceChildren(message("Open one place in Maps first.", true));
        return;
      }
      body.replaceChildren(message("Loading your trips..."));
      const tripsResponse = await api("GET", "/api/trips");
      if (tripsResponse.status === 401) {
        showSignIn(errorText(tripsResponse));
        return;
      }
      if (tripsResponse.status !== 200) {
        body.replaceChildren(message(errorText(tripsResponse), true));
        return;
      }
      const trips = tripsResponse.body.filter((t) => !t.isSomeday);
      if (trips.length === 0) {
        body.replaceChildren(message("Make a trip in Roamline first.", true));
        return;
      }
      const remembered = lastPick(env);
      let place = opened;
      let added = new Map;
      const name = el("input", { value: stopBody(opened).name, maxLength: STOP_NAME_MAX });
      const tripSelect = el("select");
      for (const trip of trips)
        tripSelect.append(el("option", { value: trip.id, textContent: trip.name }));
      tripSelect.value = trips.some((t) => t.id === remembered?.tripId) ? remembered?.tripId : trips[0].id;
      const routeSelect = el("select");
      const status = el("div");
      const already = el("p", { className: "msg note" });
      async function fillRoutes(preferred) {
        const tripId = tripSelect.value;
        routeSelect.replaceChildren(el("option", { value: "", textContent: "Pool only, no route" }));
        added = new Map;
        markAdded();
        const trip = await loadTrip(tripId);
        if (tripSelect.value !== tripId)
          return;
        if (!("routes" in trip)) {
          if (trip.status === 401)
            showSignIn(errorText(trip));
          else
            status.replaceChildren(message(errorText(trip), true));
          return;
        }
        const { routes } = trip;
        added = trip.added;
        markAdded();
        routeSelect.replaceChildren(el("option", { value: "", textContent: "Pool only, no route" }));
        for (const route of routes) {
          routeSelect.append(el("option", { value: route.id, textContent: `End of ${route.name}` }));
        }
        const known = preferred === "" || routes.some((r) => r.id === preferred);
        routeSelect.value = known ? preferred : routes.find((r) => r.isSelected)?.id ?? "";
      }
      tripSelect.addEventListener("change", () => void fillRoutes(null));
      routeSelect.addEventListener("change", () => markAdded());
      const nameLabel = el("label", { textContent: "Stop name" });
      nameLabel.append(name);
      const tripLabel = el("label", { textContent: "Trip" });
      tripLabel.append(tripSelect);
      const routeLabel = el("label", { textContent: "Add to" });
      routeLabel.append(routeSelect);
      const add = el("button", { className: "go", type: "button", textContent: "Add" });
      const signOut = el("button", { className: "plain", type: "button", textContent: "Sign out" });
      signOut.addEventListener("click", () => {
        auth.signOut().then(() => showSignIn());
      });
      const row = el("div", { className: "row" });
      row.append(signOut, add);
      function plan() {
        const stops = place ? added.get(place.sourceId) ?? [] : [];
        if (stops.length === 0)
          return { reuse: null, blocked: null };
        const routeId = routeSelect.value;
        if (!routeId)
          return { reuse: null, blocked: "In the pool" };
        if (stops.some((stop) => stop.routes.some((r) => r.id === routeId))) {
          return { reuse: null, blocked: "On this route" };
        }
        return { reuse: stops[0], blocked: null };
      }
      function markAdded() {
        const stops = place ? added.get(place.sourceId) ?? [] : [];
        const routes = [...new Set(stops.flatMap((stop) => stop.routes.map((r) => r.name)))];
        already.textContent = stops.length ? `Already on this trip: ${routes.length ? routes.join(", ") : "pool only"}.` : "";
        already.hidden = stops.length === 0;
        const { reuse, blocked } = plan();
        add.textContent = blocked ?? (reuse ? "Add to route" : "Add");
        add.disabled = !place || blocked !== null;
      }
      function show(next) {
        place = next;
        shownId = next?.sourceId ?? null;
        status.replaceChildren(...next ? [] : [message("Open a place in Maps to add it.")]);
        name.value = next ? stopBody(next).name : "";
        name.disabled = !next;
        markAdded();
      }
      add.addEventListener("click", async () => {
        const current = readMapsPlace(location.href, doc);
        if (current?.sourceId !== place?.sourceId) {
          show(current);
          if (current)
            status.replaceChildren(message("The place changed. Check it, then Add."));
          return;
        }
        const { reuse, blocked } = plan();
        if (!place || blocked)
          return;
        const stop = { ...stopBody(place), name: clipText(name.value.trim(), STOP_NAME_MAX) };
        if (!stop.name)
          return;
        const sent = place;
        const tripId = tripSelect.value;
        const variantId = routeSelect.value || null;
        const routeName = ([...routeSelect.options].find((o) => o.value === variantId)?.textContent ?? "").replace(/^End of /, "");
        add.disabled = true;
        const response = await api("POST", variantId ? `/api/variants/${encodeURIComponent(variantId)}/stops` : `/api/trips/${encodeURIComponent(tripId)}/stops`, reuse ? { stopId: reuse.stopId } : stop);
        if (response.status === 401) {
          showSignIn(errorText(response));
          return;
        }
        if (response.status !== 201) {
          markAdded();
          status.replaceChildren(message(errorText(response), true));
          return;
        }
        env.set(KEYS.pick, JSON.stringify({ tripId, variantId }));
        if (tripSelect.value === tripId) {
          const onRoute = variantId ? [{ id: variantId, name: routeName }] : [];
          const answer = response.body;
          const stops = added.get(sent.sourceId) ?? [];
          if (reuse)
            reuse.routes.push(...onRoute);
          else
            stops.push({ stopId: answer.stop?.id ?? answer.id ?? "", routes: onRoute });
          added.set(sent.sourceId, stops);
        }
        markAdded();
        const done = message(reuse ? `Put ${stop.name} on ${routeName}. ` : `Added ${stop.name}. `);
        done.append(el("a", {
          href: `${BASE_URL}/app/trips/${encodeURIComponent(tripId)}`,
          target: "_blank",
          rel: "noopener",
          textContent: "Open the trip"
        }));
        status.replaceChildren(done);
      });
      body.replaceChildren(nameLabel, already, tripLabel, routeLabel, status, row);
      show(opened);
      picker = { show };
      await fillRoutes(remembered?.tripId === tripSelect.value ? remembered.variantId ?? "" : null);
    }
    function refresh() {
      const place = readMapsPlace(location.href, doc);
      button.hidden = place === null;
      if (!panel.hidden && picker && (place?.sourceId ?? null) !== shownId)
        picker.show(place);
    }
    button.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      if (panel.hidden)
        return;
      restoreSpot();
      showPicker();
    });
    watch(refresh);
    refresh();
    return { refresh, root };
  }
  function managerFetch(url, init) {
    return new Promise((resolve, reject) => {
      if (init?.signal?.aborted) {
        reject(new Error("aborted"));
        return;
      }
      const headers = init?.headers;
      GM_xmlhttpRequest?.({
        method: init?.method ?? "GET",
        url,
        headers: headers ?? {},
        ...typeof init?.body === "string" ? { data: init.body } : {},
        anonymous: true,
        timeout: 1e4,
        onload: (response) => resolve(new Response(response.responseText, {
          status: response.status,
          headers: { "content-type": "application/json" }
        })),
        onerror: () => reject(new Error("network")),
        ontimeout: () => reject(new Error("network"))
      });
    });
  }
  function managerEnv() {
    return {
      request: (method, url, token, body) => new Promise((resolve) => {
        const failed = () => resolve({ status: 0, body: { error: "network" } });
        GM_xmlhttpRequest?.({
          method,
          url,
          headers: {
            authorization: `Bearer ${token}`,
            ...body === undefined ? {} : { "content-type": "application/json" }
          },
          ...body === undefined ? {} : { data: JSON.stringify(body) },
          anonymous: true,
          timeout: 15000,
          onload: (response) => {
            let parsed = null;
            try {
              parsed = JSON.parse(response.responseText);
            } catch {}
            resolve({ status: response.status, body: parsed });
          },
          onerror: failed,
          ontimeout: failed
        });
      }),
      get: (key) => GM_getValue(key, null),
      set: (key, value) => GM_setValue(key, value),
      remove: (key) => GM_deleteValue?.(key),
      deviceFetch: managerFetch
    };
  }
  function watchMaps(onChange) {
    let later = [];
    const changed = () => {
      onChange();
      for (const timer of later)
        clearTimeout(timer);
      later = [700, 2000, 4500].map((ms) => setTimeout(onChange, ms));
    };
    const title = document.querySelector("title");
    if (title)
      new MutationObserver(changed).observe(title, { childList: true });
    window.addEventListener("popstate", changed);
  }
  if (typeof GM_xmlhttpRequest !== "undefined") {
    mountAddToRoamline(document, managerEnv(), window.location, watchMaps);
  }
})();
