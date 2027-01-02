// ==UserScript==
// @name                 Booking Photo Zoom
// @author               AZ
// @description          open any Booking.com property or room photo full screen at full resolution, with wheel zoom, drag to pan, and a magnifier loupe
// @downloadURL          https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-photo-zoom.user.js
// @grant                none
// @license              MIT
// @match                https://www.booking.com/hotel/*
// @namespace            https://latentbyte.com/products
// @run-at               document-start
// @updateURL            https://raw.githubusercontent.com/hamidzr/user-scripts/refs/heads/master/userscripts/booking.com/booking-photo-zoom.user.js
// @version              0.1.0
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

  // src/lib/page-lifecycle.ts
  var runWhenReady = (fn) => {
    if (document.body) {
      fn();
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  };

  // src/booking.com/booking-photo-zoom.helpers.ts
  var PHOTO_RE = /^(https:\/\/[^/]*bstatic\.com\/xdata\/images\/hotel\/)([^/]+)\/(\d+)\.(\w+)/;
  var HI_RES_SIZES = ["max3000", "max1920x1080"];
  var isHotelPhotoUrl = (url) => PHOTO_RE.test(url);
  var photoIdFromUrl = (url) => PHOTO_RE.exec(url)?.[3] ?? null;
  var photoUrlAtSize = (url, size) => {
    const m = PHOTO_RE.exec(url);
    if (!m)
      return null;
    return url.replace(`/${m[2]}/${m[3]}.`, `/${size}/${m[3]}.`);
  };
  var hiResCandidates = (url) => {
    const out = [];
    for (const size of HI_RES_SIZES) {
      const next = photoUrlAtSize(url, size);
      if (next && !out.includes(next))
        out.push(next);
    }
    if (!out.includes(url))
      out.push(url);
    return out;
  };
  var urlFromBackgroundImage = (value) => {
    const m = /url\(\s*(['"]?)(.*?)\1\s*\)/.exec(value);
    return m?.[2] || null;
  };
  var dedupePhotoUrls = (urls) => {
    const seen = new Set;
    const out = [];
    for (const url of urls) {
      const id = photoIdFromUrl(url);
      if (!id || seen.has(id))
        continue;
      seen.add(id);
      out.push(url);
    }
    return out;
  };
  var MAX_SCALE_FACTOR = 8;
  var fitScale = (img, vp) => Math.min(vp.w / img.w, vp.h / img.h, 1) || 1;
  var centerView = (img, vp, scale) => ({
    scale,
    x: (vp.w - img.w * scale) / 2,
    y: (vp.h - img.h * scale) / 2
  });
  var clampAxis = (pos, imgLen, vpLen) => {
    if (imgLen <= vpLen)
      return (vpLen - imgLen) / 2;
    return Math.min(0, Math.max(vpLen - imgLen, pos));
  };
  var clampView = (view, img, vp) => {
    const min = fitScale(img, vp);
    const max = Math.max(min * MAX_SCALE_FACTOR, 4);
    const scale = Math.min(max, Math.max(min, view.scale));
    return {
      scale,
      x: clampAxis(view.x, img.w * scale, vp.w),
      y: clampAxis(view.y, img.h * scale, vp.h)
    };
  };
  var zoomAt = (view, factor, px, py, img, vp) => {
    const target = clampView({ ...view, scale: view.scale * factor }, img, vp).scale;
    const k = target / view.scale;
    return clampView({ scale: target, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, img, vp);
  };

  // src/booking.com/booking-photo-zoom.user.ts
  var STYLE_ID = "lb-bpz-styles";
  var MIN_PHOTO_PX = 80;
  var LOUPE_PX = 260;
  var LOUPE_ZOOMS = [2, 3, 4, 6];
  var ZOOM_STEP = 1.5;
  var CSS = `
.lb-bpz-hover {
  position: fixed; z-index: 2147483646; display: none; align-items: center; gap: 4px;
  padding: 6px 10px; border: 0; border-radius: 999px; cursor: zoom-in;
  background: rgba(0,0,0,.72); color: #fff; font: 600 13px/1 system-ui, sans-serif;
  box-shadow: 0 2px 8px rgba(0,0,0,.35);
}
.lb-bpz-hover:hover { background: #006ce4; }
.lb-bpz {
  position: fixed; inset: 0; z-index: 2147483647; background: rgba(10,10,10,.96);
  overflow: hidden; touch-action: none; user-select: none; cursor: grab;
  font: 13px/1.3 system-ui, sans-serif; color: #fff;
}
.lb-bpz.dragging { cursor: grabbing; }
.lb-bpz.loupe { cursor: crosshair; }
.lb-bpz img.lb-bpz-img {
  position: absolute; left: 0; top: 0; transform-origin: 0 0; max-width: none; max-height: none;
  image-rendering: auto; pointer-events: none;
}
.lb-bpz-bar {
  position: absolute; top: 12px; left: 50%; transform: translateX(-50%); display: flex; gap: 4px;
  align-items: center; padding: 4px; border-radius: 10px; background: rgba(0,0,0,.6);
  cursor: default;
}
.lb-bpz-bar button, .lb-bpz-nav {
  border: 0; border-radius: 7px; background: rgba(255,255,255,.12); color: #fff;
  font: 600 13px/1 system-ui, sans-serif; padding: 8px 10px; cursor: pointer;
}
.lb-bpz-bar button:hover, .lb-bpz-nav:hover { background: rgba(255,255,255,.28); }
.lb-bpz-bar button.on { background: #006ce4; }
.lb-bpz-info { padding: 0 8px; min-width: 120px; text-align: center; opacity: .85; white-space: nowrap; }
.lb-bpz-nav {
  position: absolute; top: 50%; transform: translateY(-50%); font-size: 26px; padding: 14px 12px;
  background: rgba(0,0,0,.45);
}
.lb-bpz-prev { left: 12px; }
.lb-bpz-next { right: 12px; }
.lb-bpz-help {
  position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); opacity: .6;
  font-size: 12px; white-space: nowrap; pointer-events: none;
}
.lb-bpz-loupe {
  position: absolute; width: ${LOUPE_PX}px; height: ${LOUPE_PX}px; border-radius: 50%;
  border: 2px solid #fff; box-shadow: 0 4px 24px rgba(0,0,0,.6); pointer-events: none;
  background-repeat: no-repeat; background-color: #000; display: none;
}
`;
  var photoUrlOf = (el) => {
    if (el instanceof HTMLImageElement) {
      const src = el.currentSrc || el.src;
      return isHotelPhotoUrl(src) ? src : null;
    }
    const inline = el.style?.backgroundImage;
    const bg = inline || getComputedStyle(el).backgroundImage;
    const url = bg && bg !== "none" ? urlFromBackgroundImage(bg) : null;
    return url && isHotelPhotoUrl(url) ? url : null;
  };
  var isBigEnough = (el) => {
    const r = el.getBoundingClientRect();
    return r.width >= MIN_PHOTO_PX && r.height >= MIN_PHOTO_PX * 0.6;
  };
  var findPhoto = (target) => {
    let el = target;
    for (let depth = 0;el && depth < 5; depth++, el = el.parentElement) {
      if (el.closest(".lb-bpz, .lb-bpz-hover"))
        return null;
      const url = photoUrlOf(el);
      if (url)
        return isBigEnough(el) ? { el, url } : null;
      const img = el.querySelector("img");
      if (img && el.querySelectorAll("img").length === 1) {
        const imgUrl = photoUrlOf(img);
        if (imgUrl && isBigEnough(img))
          return { el: img, url: imgUrl };
      }
    }
    return null;
  };
  var collectPhotos = (from) => {
    const scope = from.closest('[role="dialog"], [data-testid="GalleryUnifiedDesktop-wrapper"]') ?? document.body;
    const urls = [];
    const els = [
      ...scope.querySelectorAll("img"),
      ...scope.querySelectorAll('[style*="bstatic.com"]')
    ];
    for (const el of els) {
      if (el.closest('[data-testid^="room-filter"]'))
        continue;
      const url = photoUrlOf(el);
      if (url)
        urls.push(url);
    }
    return dedupePhotoUrls(urls);
  };
  var viewerKeys = null;
  var swallowedKeys = new Set;
  var guardKeys = () => {
    const stop = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", (e) => {
      if (viewerKeys?.(e)) {
        swallowedKeys.add(e.key);
        stop(e);
      }
    }, true);
    for (const type of ["keypress", "keyup"]) {
      window.addEventListener(type, (e) => {
        if (!swallowedKeys.has(e.key))
          return;
        if (type === "keyup")
          swallowedKeys.delete(e.key);
        stop(e);
      }, true);
    }
  };
  var btn = (label, title, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.title = title;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  };
  var openViewer = (urls, startIndex) => {
    document.querySelector(".lb-bpz")?.remove();
    const root = document.createElement("div");
    root.className = "lb-bpz";
    root.tabIndex = -1;
    const img = document.createElement("img");
    img.className = "lb-bpz-img";
    img.alt = "";
    img.draggable = false;
    const loupe = document.createElement("div");
    loupe.className = "lb-bpz-loupe";
    const info = document.createElement("span");
    info.className = "lb-bpz-info";
    let index = startIndex;
    let natural = { w: 1, h: 1 };
    let view = { scale: 1, x: 0, y: 0 };
    let loupeOn = false;
    let loupeZoomIdx = 1;
    let loadToken = 0;
    let lastPointer = { x: innerWidth / 2, y: innerHeight / 2 };
    const vp = () => ({
      w: root.clientWidth || innerWidth,
      h: root.clientHeight || innerHeight
    });
    const render = () => {
      img.style.width = `${natural.w}px`;
      img.style.height = `${natural.h}px`;
      img.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
      const fit = fitScale(natural, vp());
      const pct = Math.round(view.scale * 100);
      info.textContent = `${index + 1} / ${urls.length} · ${natural.w}×${natural.h} · ${pct}%${view.scale > fit + 0.000001 ? "" : " (fit)"}`;
      updateLoupe();
    };
    const fit = () => {
      view = centerView(natural, vp(), fitScale(natural, vp()));
      render();
    };
    const zoomBy = (factor, px = vp().w / 2, py = vp().h / 2) => {
      view = zoomAt(view, factor, px, py, natural, vp());
      render();
    };
    const actualSize = (px = vp().w / 2, py = vp().h / 2) => zoomBy(1 / view.scale, px, py);
    const updateLoupe = () => {
      if (!loupeOn) {
        loupe.style.display = "none";
        return;
      }
      const { x, y } = lastPointer;
      const ix = (x - view.x) / view.scale;
      const iy = (y - view.y) / view.scale;
      if (ix < 0 || iy < 0 || ix > natural.w || iy > natural.h) {
        loupe.style.display = "none";
        return;
      }
      const mag = Math.min(view.scale * LOUPE_ZOOMS[loupeZoomIdx], 3);
      loupe.style.display = "block";
      loupe.style.left = `${x - LOUPE_PX / 2}px`;
      loupe.style.top = `${y - LOUPE_PX / 2}px`;
      loupe.style.backgroundImage = `url("${img.src}")`;
      loupe.style.backgroundSize = `${natural.w * mag}px ${natural.h * mag}px`;
      loupe.style.backgroundPosition = `${LOUPE_PX / 2 - ix * mag}px ${LOUPE_PX / 2 - iy * mag}px`;
    };
    const load = (i) => {
      index = (i + urls.length) % urls.length;
      const token = ++loadToken;
      const pageUrl = urls[index];
      let shown = false;
      const show = (url, size) => {
        const k = natural.w / size.w;
        natural = size;
        img.src = url;
        if (shown) {
          view = clampView({ ...view, scale: view.scale * k }, natural, vp());
          render();
        } else {
          fit();
        }
        shown = true;
      };
      const previewUrl = photoUrlAtSize(pageUrl, "max1024x768") ?? pageUrl;
      const first = new Image;
      first.onload = () => {
        if (token !== loadToken || shown)
          return;
        show(first.src, { w: first.naturalWidth, h: first.naturalHeight });
      };
      first.onerror = () => {
        if (first.src !== pageUrl)
          first.src = pageUrl;
      };
      first.src = previewUrl;
      const candidates = hiResCandidates(pageUrl).filter((u) => u !== pageUrl);
      const tryNext = () => {
        const url = candidates.shift();
        if (!url)
          return;
        const hi = new Image;
        hi.onload = () => {
          if (token !== loadToken)
            return;
          if (shown && hi.naturalWidth <= natural.w)
            return;
          show(url, { w: hi.naturalWidth, h: hi.naturalHeight });
        };
        hi.onerror = tryNext;
        hi.src = url;
      };
      tryNext();
    };
    const toggleLoupe = () => {
      loupeOn = !loupeOn;
      root.classList.toggle("loupe", loupeOn);
      loupeBtn.classList.toggle("on", loupeOn);
      updateLoupe();
    };
    const close = () => {
      loadToken++;
      root.remove();
      viewerKeys = null;
      window.removeEventListener("resize", onResize);
    };
    const loupeBtn = btn("Loupe", "Magnifier loupe (L); scroll to change its power", toggleLoupe);
    const bar = document.createElement("div");
    bar.className = "lb-bpz-bar";
    bar.append(btn("−", "Zoom out (-)", () => zoomBy(1 / ZOOM_STEP)), btn("Fit", "Fit to screen (0)", fit), btn("1:1", "Actual pixels (1)", () => actualSize()), btn("+", "Zoom in (+)", () => zoomBy(ZOOM_STEP)), loupeBtn, info, btn("Open", "Open full-size image in a new tab", () => window.open(img.src, "_blank")), btn("✕", "Close (Esc)", close));
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    const prev = btn("‹", "Previous photo (←)", () => load(index - 1));
    prev.className = "lb-bpz-nav lb-bpz-prev";
    const next = btn("›", "Next photo (→)", () => load(index + 1));
    next.className = "lb-bpz-nav lb-bpz-next";
    for (const nav of [prev, next]) {
      nav.addEventListener("pointerdown", (e) => e.stopPropagation());
      nav.hidden = urls.length < 2;
    }
    const help = document.createElement("div");
    help.className = "lb-bpz-help";
    help.textContent = "scroll or pinch to zoom · drag to pan · double-click to zoom in/out · L loupe · ← → photos · Esc close";
    root.append(img, loupe, bar, prev, next, help);
    let drag = null;
    root.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (loupeOn && !e.ctrlKey) {
        const dir = e.deltaY < 0 ? 1 : -1;
        loupeZoomIdx = Math.min(LOUPE_ZOOMS.length - 1, Math.max(0, loupeZoomIdx + dir));
        updateLoupe();
        return;
      }
      const speed = e.ctrlKey ? 0.01 : 0.0015;
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomBy(Math.exp(-delta * speed), e.clientX, e.clientY);
    }, { passive: false });
    for (const type of ["mousedown", "mouseup", "click", "touchstart"]) {
      root.addEventListener(type, (e) => e.stopPropagation());
    }
    root.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.button !== 0)
        return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      root.setPointerCapture(e.pointerId);
      root.classList.add("dragging");
    });
    root.addEventListener("pointermove", (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 2)
          drag.moved = true;
        drag.x = e.clientX;
        drag.y = e.clientY;
        view = clampView({ ...view, x: view.x + dx, y: view.y + dy }, natural, vp());
        render();
        return;
      }
      updateLoupe();
    });
    const endDrag = (e) => {
      if (!drag || drag.id !== e.pointerId)
        return;
      drag = null;
      root.classList.remove("dragging");
    };
    root.addEventListener("pointerup", endDrag);
    root.addEventListener("pointercancel", endDrag);
    root.addEventListener("pointerleave", () => {
      if (loupeOn)
        loupe.style.display = "none";
    });
    root.addEventListener("dblclick", (e) => {
      const fitted = view.scale <= fitScale(natural, vp()) + 0.000001;
      if (fitted) {
        const target = Math.max(1, view.scale * 2.5);
        zoomBy(target / view.scale, e.clientX, e.clientY);
      } else {
        fit();
      }
    });
    const onKey = (e) => {
      if (e.metaKey || e.altKey)
        return false;
      if (e.ctrlKey && e.key !== "0" && e.key !== "=" && e.key !== "-")
        return false;
      const handlers = {
        "Escape": close,
        "ArrowLeft": () => load(index - 1),
        "ArrowRight": () => load(index + 1),
        "+": () => zoomBy(ZOOM_STEP, lastPointer.x, lastPointer.y),
        "=": () => zoomBy(ZOOM_STEP, lastPointer.x, lastPointer.y),
        "-": () => zoomBy(1 / ZOOM_STEP, lastPointer.x, lastPointer.y),
        "0": fit,
        "1": () => actualSize(lastPointer.x, lastPointer.y),
        "l": toggleLoupe,
        "L": toggleLoupe
      };
      const fn = handlers[e.key];
      if (!fn)
        return false;
      fn();
      return true;
    };
    const onResize = () => {
      view = clampView(view, natural, vp());
      render();
    };
    viewerKeys = onKey;
    window.addEventListener("resize", onResize);
    document.body.appendChild(root);
    root.focus();
    load(startIndex);
  };
  var openFor = (found) => {
    const urls = collectPhotos(found.el);
    const id = photoIdFromUrl(found.url);
    let start = urls.findIndex((u) => photoIdFromUrl(u) === id);
    if (start < 0) {
      urls.unshift(found.url);
      start = 0;
    }
    openViewer(urls, start);
  };
  var main = () => {
    injectCSS(STYLE_ID, CSS);
    const hoverBtn = document.createElement("button");
    hoverBtn.type = "button";
    hoverBtn.className = "lb-bpz-hover";
    hoverBtn.textContent = "⤢ Zoom";
    hoverBtn.title = "Open full screen with zoom (Z)";
    document.body.appendChild(hoverBtn);
    let current = null;
    let lastTarget = null;
    let lastCheck = 0;
    document.addEventListener("pointermove", (e) => {
      const target = e.target;
      if (target === hoverBtn)
        return;
      const now = performance.now();
      if (target === lastTarget && now - lastCheck < 150)
        return;
      lastTarget = target;
      lastCheck = now;
      current = findPhoto(target);
      if (!current) {
        hoverBtn.style.display = "none";
        return;
      }
      const r = current.el.getBoundingClientRect();
      hoverBtn.style.display = "flex";
      hoverBtn.style.top = `${Math.max(4, r.top + 10)}px`;
      hoverBtn.style.left = `${Math.max(4, r.right - hoverBtn.offsetWidth - 10)}px`;
    }, { passive: true });
    const openCurrent = () => {
      const found = (lastTarget && findPhoto(lastTarget)) ?? current;
      if (!found)
        return;
      hoverBtn.style.display = "none";
      openFor(found);
    };
    for (const type of ["pointerdown", "mousedown", "click"]) {
      hoverBtn.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (type === "click")
          openCurrent();
      });
    }
    window.addEventListener("keydown", (e) => {
      if (e.key !== "z" || e.metaKey || e.ctrlKey || e.altKey)
        return;
      const t = e.target;
      if (t?.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      if (!current || document.querySelector(".lb-bpz"))
        return;
      e.preventDefault();
      openCurrent();
    });
    window.addEventListener("scroll", () => {
      hoverBtn.style.display = "none";
      lastTarget = null;
    }, { passive: true, capture: true });
  };
  guardKeys();
  runWhenReady(main);
})();
