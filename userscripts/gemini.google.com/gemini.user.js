// ==UserScript==
// @name                 Gemini Auto-focus
// @author               AZ
// @connect              growth.lbyte.app
// @description          focus the editor, default to the 4 Neon model with Medium thinking on each chat load, and map Ctrl+N / Ctrl+F to Gemini actions
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/gemini.google.com/gemini.user.js
// @grant                GM_getValue
// @grant                GM_setValue
// @grant                GM_registerMenuCommand
// @grant                GM_xmlhttpRequest
// @license              MIT
// @match                https://gemini.google.com/*
// @namespace            https://latentbyte.com/products
// @run-at               document-idle
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/gemini.google.com/gemini.user.js
// @version              1.9.2
// ==/UserScript==

'use strict';
(() => {

  // src/lib/dom.ts
  var waitForEl = (selector, timeoutMs = 5000) => {
    return new Promise((resolve, reject) => {
      const el = document.querySelector(selector);
      if (el)
        return resolve(el);
      const endTime = Date.now() + timeoutMs;
      const fail = () => reject(new Error(`waitForEl("${selector}") timed out after ${timeoutMs}ms`));
      const timer = setTimeout(() => {
        observer.disconnect();
        const el = document.querySelector(selector);
        if (el)
          resolve(el);
        else
          fail();
      }, timeoutMs);
      const settle = (found) => {
        clearTimeout(timer);
        observer.disconnect();
        resolve(found);
      };
      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) {
          settle(el);
        } else if (Date.now() > endTime) {
          clearTimeout(timer);
          observer.disconnect();
          fail();
        }
      });
      observer.observe(document.body ?? document.documentElement, { childList: true, subtree: true });
    });
  };
  var POLL_INTERVAL = 100;
  var pollUntil = (fn, timeoutMs) => {
    const endTime = Date.now() + timeoutMs;
    return new Promise((resolve, reject) => {
      const check = async () => {
        try {
          const result = await fn();
          if (result !== null && result !== undefined) {
            resolve(result);
          } else if (Date.now() > endTime) {
            reject(new Error("timeout"));
          } else {
            setTimeout(check, POLL_INTERVAL);
          }
        } catch (error) {
          reject(error);
        }
      };
      check();
    });
  };
  var focusEnd = (el) => {
    el.focus();
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(el);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
  };
  var simClick = (el) => {
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    el.click();
  };
  var bindShortcutToClick = (getTarget, opts) => {
    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.repeat)
        return;
      if ((event.ctrlKey ?? false) !== (opts.ctrlKey ?? false))
        return;
      if ((event.metaKey ?? false) !== (opts.metaKey ?? false))
        return;
      if ((event.altKey ?? false) !== (opts.altKey ?? false))
        return;
      if ((event.shiftKey ?? false) !== (opts.shiftKey ?? false))
        return;
      if (event.key.toLowerCase() !== opts.key.toLowerCase())
        return;
      const target = getTarget();
      if (!target)
        return;
      event.preventDefault();
      event.stopPropagation();
      simClick(target);
    }, true);
  };
  var bindCtrlNToClick = (getTarget) => {
    bindShortcutToClick(getTarget, { key: "n", ctrlKey: true });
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

  // src/lib/usage.ts
  var USAGE_URL = "https://growth.lbyte.app/public/native-event-v1";
  var USAGE_SLUG = "userscripts";
  var USAGE_SURFACE = "userscript";
  var KEY_OPT_IN = "usageOptIn";
  var KEY_LAST_ACTIVE = "usageLastActive";
  var VERSION_RE = /^[0-9A-Za-z.+-]{1,32}$/;
  var isUsageBlocked = (env = {}, nav = {}) => Boolean(env.DO_NOT_TRACK) || Boolean(env.CI) || nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
  var sanitizeVersion = (version) => version && VERSION_RE.test(version) ? version : "unknown";
  var createUsage = (deps) => {
    const isEnabled = () => deps.storage.get(KEY_OPT_IN, "0") === "1";
    const post = (event) => {
      if (isUsageBlocked(deps.env, deps.nav))
        return;
      const body = {
        slug: USAGE_SLUG,
        surface: USAGE_SURFACE,
        event,
        version: sanitizeVersion(deps.version)
      };
      if (deps.debug)
        body.debug = true;
      try {
        deps.send(USAGE_URL, JSON.stringify(body));
      } catch (_e) {}
    };
    return {
      isEnabled,
      setEnabled: (on) => deps.storage.set(KEY_OPT_IN, on ? "1" : "0"),
      trackActive: () => {
        if (!isEnabled() || isUsageBlocked(deps.env, deps.nav))
          return;
        const today = (deps.now?.() ?? new Date).toISOString().slice(0, 10);
        if (deps.storage.get(KEY_LAST_ACTIVE, "") === today)
          return;
        deps.storage.set(KEY_LAST_ACTIVE, today);
        post("app-active");
      },
      trackAction: () => {
        if (!isEnabled())
          return;
        post("script-applied");
      }
    };
  };
  var sendFromBrowser = (url, body) => {
    const headers = { "Content-Type": "application/json" };
    if (typeof GM_xmlhttpRequest === "function") {
      GM_xmlhttpRequest({
        method: "POST",
        url,
        headers,
        data: body,
        timeout: 5000,
        anonymous: true
      });
      return;
    }
    fetch(url, {
      method: "POST",
      headers,
      body,
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).catch(() => {});
  };
  var readScriptVersion = () => typeof GM_info === "undefined" ? "" : GM_info?.script?.version ?? "";
  var createBrowserUsage = () => createUsage({
    storage: {
      get: (key, fallback) => typeof GM_getValue === "function" ? GM_getValue(key, fallback) ?? fallback : fallback,
      set: (key, value) => {
        if (typeof GM_setValue === "function")
          GM_setValue(key, value);
      }
    },
    send: sendFromBrowser,
    version: readScriptVersion(),
    debug: false,
    nav: typeof navigator === "undefined" ? {} : navigator
  });
  var USAGE_DISCLOSURE = "Usage counts are on. At most once a day this script tells us it was used, and it counts each " + "time it applies its changes. It sends the product, the platform and the script version. It " + "sends no account, device id, page or content, and the request carries no ids.";
  var registerUsageMenu = (usage) => {
    if (typeof GM_registerMenuCommand !== "function")
      return;
    const on = usage.isEnabled();
    GM_registerMenuCommand(`Share anonymous usage counts: ${on ? "ON (click to disable)" : "OFF (click to enable)"}`, () => {
      usage.setEnabled(!on);
      if (!on)
        alert(USAGE_DISCLOSURE);
      registerUsageMenu(usage);
    }, { id: "usage-opt-in" });
  };

  // src/gemini.google.com/gemini.user.ts
  var EDITOR_SEL = 'div.ql-editor[contenteditable="true"]';
  var NEW_CHAT_SEL = 'a[aria-label="New chat"]';
  var SEARCH_SEL = 'button[aria-label="Search"]';
  var MODE_BTN_SEL = 'button[data-test-id="bard-mode-menu-button"]';
  var MODEL_OPTION_SEL = '[data-test-id^="bard-mode-option-"]';
  var THINKING_ITEM_SEL = 'gem-menu-item[value="thinking_level"]';
  var SEND_BTN_SEL = 'button[aria-label="Send message"]';
  var KEY_ENABLED = "autoSwitchEnabled";
  var KEY_FOCUS_ENABLED = "autoFocusEnabled";
  var KEY_PATTERN = "modelPatternV2";
  var DEFAULT_PATTERN = "Neon";
  var THINKING_LEVEL = "Medium";
  var PICKER_TIMEOUT_MS = 180000;
  var MENU_CLOSE_MS = 1000;
  var LATE_FOCUS_MS = 1000;
  var usage = createBrowserUsage();
  var isAutoSwitchEnabled = () => GM_getValue(KEY_ENABLED, "1") !== "0";
  var isAutoFocusEnabled = () => GM_getValue(KEY_FOCUS_ENABLED, "1") !== "0";
  var getModelPattern = () => GM_getValue(KEY_PATTERN, DEFAULT_PATTERN);
  var registerMenuCommands = () => {
    const updateToggleLabel = () => {
      const on = isAutoSwitchEnabled();
      GM_registerMenuCommand(`Auto-switch model: ${on ? "ON (click to disable)" : "OFF (click to enable)"}`, () => {
        GM_setValue(KEY_ENABLED, on ? "0" : "1");
        registerMenuCommands();
        if (!on)
          selectModel({ force: true });
      });
    };
    updateToggleLabel();
    GM_registerMenuCommand(`Auto-focus editor: ${isAutoFocusEnabled() ? "ON (click to disable)" : "OFF (click to enable)"}`, () => {
      GM_setValue(KEY_FOCUS_ENABLED, isAutoFocusEnabled() ? "0" : "1");
      registerMenuCommands();
      if (isAutoFocusEnabled())
        focusEditor();
    });
    GM_registerMenuCommand("Set model pattern (regex)...", () => {
      const current = getModelPattern();
      const input = prompt("Model name regex (e.g. Neon, Hydrogen, Carbon):", current);
      if (input === null)
        return;
      const trimmed = input.trim();
      if (!trimmed)
        return;
      try {
        new RegExp(trimmed);
      } catch {
        alert(`Invalid regex: ${trimmed}`);
        return;
      }
      GM_setValue(KEY_PATTERN, trimmed);
      if (isAutoSwitchEnabled())
        selectModel({ force: true });
    });
    registerUsageMenu(usage);
  };
  var findModelOption = (pattern) => {
    const opts = document.querySelectorAll(MODEL_OPTION_SEL);
    for (const opt of opts) {
      if (pattern.test(opt.textContent?.trim() ?? ""))
        return opt;
    }
    return null;
  };
  var findThinkingOption = (level) => {
    const id = document.querySelector(THINKING_ITEM_SEL)?.getAttribute("aria-controls");
    const submenu = id ? document.getElementById(id) : null;
    if (!submenu)
      return null;
    const items = submenu.querySelectorAll("gem-menu-item");
    for (const item of items) {
      if (item.querySelector(".label")?.textContent?.trim() === level)
        return item;
    }
    return null;
  };
  var hasThinkingLevel = (modeBtn, level) => (modeBtn.getAttribute("aria-label") ?? "").trim().endsWith(` ${level}`);
  var isMenuOpen = (modeBtn) => modeBtn.getAttribute("aria-expanded") === "true";
  var focusEditor = () => {
    if (!isAutoFocusEnabled())
      return;
    const editor = document.querySelector(EDITOR_SEL);
    if (!editor || document.activeElement === editor)
      return;
    focusEnd(editor);
  };
  var getNewChatLink = () => {
    return document.querySelector(NEW_CHAT_SEL);
  };
  var getSearchButton = () => {
    return document.querySelector(SEARCH_SEL);
  };
  var isFirstMessageMove = (from, to) => from === "/" || to.startsWith(`${from.replace(/\/$/, "")}/`);
  var focusEditorOnReturn = () => {
    if (document.activeElement?.matches('input, textarea, [contenteditable="true"]'))
      return;
    focusEditor();
  };
  var loadId = 0;
  var userEditedEditor = false;
  var userTouchedPicker = false;
  var held = null;
  var typeIntoEditor = (keys) => {
    const editor = document.querySelector(EDITOR_SEL);
    if (!editor || !keys.text)
      return;
    const { text } = keys;
    keys.text = "";
    focusEnd(editor);
    if (document.execCommand?.("insertText", false, text))
      return;
    (editor.lastElementChild ?? editor).append(text);
  };
  var isInTextField = (e) => !!e.target?.closest?.('input, textarea, [contenteditable="true"]');
  var isTextKey = (e) => {
    if (e.key.length !== 1 || e.metaKey)
      return false;
    if (e.getModifierState("AltGraph"))
      return true;
    return !e.ctrlKey && (!e.altKey || !/^[a-z\d]$/i.test(e.key));
  };
  var holdText = (e, keys, text) => {
    keys.text = text;
    e.preventDefault();
    e.stopImmediatePropagation();
    userEditedEditor = true;
    if (!keys.menuOpen)
      typeIntoEditor(keys);
  };
  document.addEventListener("keydown", (e) => {
    if (!held || e.isComposing || isInTextField(e))
      return;
    const { text } = held;
    if (isTextKey(e))
      holdText(e, held, text + e.key);
    else if (!text || e.ctrlKey || e.metaKey || e.altKey)
      return;
    else if (e.key === "Backspace")
      holdText(e, held, text.slice(0, -1));
    else if (e.key === "Enter")
      holdText(e, held, e.shiftKey ? `${text}
` : text);
  }, true);
  document.addEventListener("paste", (e) => {
    if (!held || isInTextField(e))
      return;
    const pasted = e.clipboardData?.getData("text/plain");
    if (pasted)
      holdText(e, held, held.text + pasted);
  }, true);
  var PICKER_SEL = `${MODE_BTN_SEL}, ${MODEL_OPTION_SEL}, ${THINKING_ITEM_SEL}, gem-menu-item`;
  document.addEventListener("keydown", (e) => {
    const target = e.target;
    if (target?.closest?.(EDITOR_SEL))
      userEditedEditor = true;
    if (target?.closest?.(PICKER_SEL))
      userTouchedPicker = true;
  }, true);
  document.addEventListener("input", (e) => {
    if (e.target?.closest?.(EDITOR_SEL))
      userEditedEditor = true;
  }, true);
  document.addEventListener("pointerdown", (e) => {
    const target = e.target;
    if (target?.closest?.(EDITOR_SEL))
      userEditedEditor = true;
    if (target?.closest?.(PICKER_SEL))
      userTouchedPicker = true;
  }, true);
  var openScriptPicker = (picker) => {
    picker.modeBtn.click();
    picker.opened = true;
  };
  var closeScriptPicker = (picker) => {
    if (picker?.opened && isMenuOpen(picker.modeBtn))
      picker.modeBtn.click();
    if (picker)
      picker.opened = false;
  };
  var waitForMenuClose = async (picker) => {
    await pollUntil(() => isMenuOpen(picker.modeBtn) ? null : true, MENU_CLOSE_MS);
    picker.opened = false;
  };
  var selectThinkingLevel = async (picker, shouldAbort) => {
    const { modeBtn } = picker;
    if (shouldAbort() || isMenuOpen(modeBtn))
      return;
    openScriptPicker(picker);
    const option = await pollUntil(() => findThinkingOption(THINKING_LEVEL), 3000);
    if (shouldAbort()) {
      closeScriptPicker(picker);
      return;
    }
    if (option.classList.contains("selected"))
      modeBtn.click();
    else
      option.click();
    await waitForMenuClose(picker);
  };
  var selectModel = async (opts) => {
    const id = ++loadId;
    const isStale = () => id !== loadId;
    userEditedEditor = false;
    userTouchedPicker = false;
    if (!isAutoSwitchEnabled())
      return;
    const force = opts?.force ?? false;
    const shouldAbort = () => isStale() || userTouchedPicker || !force && (userEditedEditor || !!document.querySelector(EDITOR_SEL)?.textContent?.trim());
    const pattern = (() => {
      try {
        return new RegExp(getModelPattern(), "i");
      } catch {
        return new RegExp(DEFAULT_PATTERN, "i");
      }
    })();
    let picker = null;
    let editor = null;
    let savedNodes = [];
    let hadFocus = false;
    let keys = null;
    const restoreEditor = () => {
      const el = editor;
      if (!el)
        return;
      const restoreFocus = hadFocus || userEditedEditor;
      requestAnimationFrame(() => {
        if (savedNodes.length && !el.textContent?.trim())
          el.replaceChildren(...savedNodes);
        if (restoreFocus)
          focusEnd(el);
        if (!keys)
          return;
        keys.menuOpen = false;
        typeIntoEditor(keys);
        setTimeout(() => {
          if (held !== keys)
            return;
          held = null;
          const stolen = document.activeElement?.closest(MODE_BTN_SEL);
          if (stolen && !userTouchedPicker)
            focusEnd(el);
        }, LATE_FOCUS_MS);
      });
    };
    try {
      await waitForEl(MODE_BTN_SEL, PICKER_TIMEOUT_MS);
      const modeBtn = await pollUntil(() => {
        const btn = document.querySelector(MODE_BTN_SEL);
        return btn?.textContent?.trim() ? btn : null;
      }, 5000);
      if (shouldAbort())
        return;
      const needsModel = !pattern.test(modeBtn.textContent?.trim() ?? "");
      const needsThinking = !hasThinkingLevel(modeBtn, THINKING_LEVEL);
      if (!needsModel && !needsThinking)
        return;
      if (isMenuOpen(modeBtn))
        return;
      editor = document.querySelector(EDITOR_SEL);
      if (editor?.textContent?.trim()) {
        savedNodes = Array.from(editor.childNodes, (node) => node.cloneNode(true));
      }
      hadFocus = !!editor && document.activeElement === editor;
      picker = { modeBtn, opened: false };
      if (hadFocus)
        held = keys = { text: "", menuOpen: true };
      if (needsModel) {
        openScriptPicker(picker);
        const targetOption = await pollUntil(() => findModelOption(pattern), 3000);
        if (shouldAbort()) {
          closeScriptPicker(picker);
          restoreEditor();
          return;
        }
        targetOption.click();
        await waitForMenuClose(picker);
      }
      if (needsThinking && !shouldAbort())
        await selectThinkingLevel(picker, shouldAbort);
      if (shouldAbort()) {
        restoreEditor();
        return;
      }
      usage.trackAction();
      restoreEditor();
    } catch {
      closeScriptPicker(picker);
      restoreEditor();
    }
  };
  var lastPath = window.location.pathname;
  var sentFromPath = null;
  var markSent = () => {
    sentFromPath = window.location.pathname;
  };
  document.addEventListener("click", (e) => {
    if (e.target?.closest?.(SEND_BTN_SEL))
      markSent();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing)
      return;
    const editor = e.target?.closest?.(EDITOR_SEL);
    if (editor?.textContent?.trim())
      markSent();
  }, true);
  var onLocationChange = () => {
    usage.trackActive();
    const path = window.location.pathname;
    if (path === lastPath)
      return;
    const prev = lastPath;
    lastPath = path;
    const sentHere = sentFromPath === prev;
    sentFromPath = null;
    if (sentHere && isFirstMessageMove(prev, path))
      return;
    selectModel();
  };
  registerMenuCommands();
  window.addEventListener("focus", focusEditorOnReturn);
  bindCtrlNToClick(getNewChatLink);
  bindShortcutToClick(getSearchButton, { key: "f", ctrlKey: true });
  watchLocationChange(onLocationChange, { debounceMs: 300 });
  var main = () => {
    usage.trackActive();
    focusEditor();
    selectModel();
  };
  main();
})();
