/* =========================================================================
 * Wippix Real Liquid Glass Refraction Engine (v0.8.10 port of Wippix Launcher
 * LiquidGlassEngine / lens-test Snell shader to the desktop).
 *
 * For every glass surface (Dock, Control Centre modules, Widgets) it builds a
 * per-element SVG displacement map from the rounded-rect SDF (same dome-slope
 * rim math as the launcher shader) and applies it through
 * `backdrop-filter: url(#filter)` so the wallpaper genuinely bends at the
 * edges like Apple Liquid Glass. Chromium/WebView2 only; falls back to CSS.
 * ========================================================================= */
(() => {
  "use strict";

  const TARGETS = [
    ".desktop-shell .dock-area nav.dock.tahoe-dock",
    "#controlCentre .tahoe-cc-pill",
    "#controlCentre .tahoe-cc-circle",
    "#controlCentre .tahoe-cc-media",
    "#controlCentre .tahoe-cc-slider",
    "#controlCentre .tahoe-cc-foot button",
    "#widgetSidebar .tahoe-widget"
  ].join(",");

  /* Feature test: Chromium accepts url() inside backdrop-filter */
  const supported = typeof CSS !== "undefined" &&
    (CSS.supports("backdrop-filter", "url(#a)") || CSS.supports("-webkit-backdrop-filter", "url(#a)")) &&
    /Chrome|Edg/.test(navigator.userAgent);
  if (!supported) return;

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none";
  const defs = document.createElementNS(NS, "defs");
  svg.appendChild(defs);
  document.body.appendChild(svg);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  const state = new WeakMap();
  let uid = 0;

  const isDisabled = () =>
    document.body.classList.contains("wippix-eco-mode") ||
    document.body.classList.contains("reduce-transparency") ||
    document.body.classList.contains("liquid-glass-off");

  /* Rounded-rect displacement map (launcher shader: dome slope + rim gradient) */
  function buildMap(w, h, radius) {
    const scaleDown = w * h > 160000 ? 2 : 1; // keep large widgets cheap
    const mw = Math.max(2, Math.round(w / scaleDown));
    const mh = Math.max(2, Math.round(h / scaleDown));
    canvas.width = mw;
    canvas.height = mh;
    const img = ctx.createImageData(mw, mh);
    const data = img.data;

    const hx = w / 2, hy = h / 2;
    const r = Math.min(radius, hx, hy);
    const minHalf = Math.min(hx, hy);
    const rim = Math.max(6, Math.min(26, minHalf * 0.46));

    let i = 0;
    for (let y = 0; y < mh; y++) {
      const py = (y + 0.5) * scaleDown - hy;
      const ay = Math.abs(py);
      for (let x = 0; x < mw; x++) {
        const px = (x + 0.5) * scaleDown - hx;
        const ax = Math.abs(px);
        const qx = ax - hx + r;
        const qy = ay - hy + r;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const outLen = Math.hypot(ox, oy);
        const d = outLen + Math.min(Math.max(qx, qy), 0) - r;

        let dx = 0, dy = 0;
        if (d < 0) {
          let gx, gy;
          if (outLen > 0.0001) { gx = (ox / outLen) * Math.sign(px); gy = (oy / outLen) * Math.sign(py); }
          else if (qx > qy) { gx = Math.sign(px); gy = 0; }
          else { gx = 0; gy = Math.sign(py); }
          const t = Math.min(1, -d / rim);
          const o = 1 - t;
          const slope = o * o * (3 - 2 * o); // smooth dome
          // sample inward toward the centre -> magnified, bent rim like a real lens
          dx = -gx * slope;
          dy = -gy * slope;
        }
        data[i++] = 128 + dx * 127;
        data[i++] = 128 + dy * 127;
        data[i++] = 128;
        data[i++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { url: canvas.toDataURL("image/png"), rim };
  }

  function parseRadius(el, w, h) {
    const raw = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    return Math.min(raw, w / 2, h / 2);
  }

  function ensureFilter(el) {
    let s = state.get(el);
    if (!s) {
      const id = `wippixLens${++uid}`;
      const filter = document.createElementNS(NS, "filter");
      filter.setAttribute("id", id);
      filter.setAttribute("x", "0");
      filter.setAttribute("y", "0");
      filter.setAttribute("width", "100%");
      filter.setAttribute("height", "100%");
      filter.setAttribute("color-interpolation-filters", "sRGB");
      const feImage = document.createElementNS(NS, "feImage");
      feImage.setAttribute("x", "0");
      feImage.setAttribute("y", "0");
      feImage.setAttribute("preserveAspectRatio", "none");
      feImage.setAttribute("result", "lensMap");
      const disp = document.createElementNS(NS, "feDisplacementMap");
      disp.setAttribute("in", "SourceGraphic");
      disp.setAttribute("in2", "lensMap");
      disp.setAttribute("xChannelSelector", "R");
      disp.setAttribute("yChannelSelector", "G");
      filter.append(feImage, disp);
      defs.appendChild(filter);
      s = { id, filter, feImage, disp, w: 0, h: 0, r: -1 };
      state.set(el, s);
    }
    return s;
  }

  function apply(el) {
    if (isDisabled()) { el.style.removeProperty("backdrop-filter"); el.style.removeProperty("-webkit-backdrop-filter"); return; }
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8) return;
    const radius = parseRadius(el, w, h);
    const s = ensureFilter(el);
    if (Math.abs(s.w - w) < 2 && Math.abs(s.h - h) < 2 && Math.abs(s.r - radius) < 1) return;
    s.w = w; s.h = h; s.r = radius;
    const { url, rim } = buildMap(w, h, radius);
    s.feImage.setAttribute("width", String(w));
    s.feImage.setAttribute("height", String(h));
    s.feImage.setAttribute("href", url);
    s.feImage.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", url);
    s.disp.setAttribute("scale", String(Math.round(rim * 1.9)));
    const isDock = el.matches("nav.dock");
    const blur = isDock ? 3 : el.closest("#widgetSidebar") ? 5 : 6;
    const value = `blur(${blur}px) url(#${s.id}) saturate(185%) brightness(1.06)`;
    el.style.setProperty("backdrop-filter", value, "important");
    el.style.setProperty("-webkit-backdrop-filter", value, "important");
  }

  /* Batch updates per animation frame (Dock resizes every frame while magnifying) */
  const pending = new Set();
  let raf = 0;
  const flush = () => { raf = 0; pending.forEach(apply); pending.clear(); };
  const queue = el => { pending.add(el); if (!raf) raf = requestAnimationFrame(flush); };

  const ro = new ResizeObserver(entries => entries.forEach(e => queue(e.target)));
  const observed = new WeakSet();
  function scan() {
    document.querySelectorAll(TARGETS).forEach(el => {
      if (observed.has(el)) return;
      observed.add(el);
      el.classList.add("has-real-refraction");
      ro.observe(el);
      queue(el);
    });
  }

  scan();
  let scanTimer = 0;
  new MutationObserver(() => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = 0; scan(); }, 400);
  }).observe(document.body, { childList: true, subtree: true });
  document.getElementById("controlCentreButton")?.addEventListener("click", () => setTimeout(() => {
    document.querySelectorAll("#controlCentre " + "[class*='tahoe-cc-']").forEach(el => { const s = state.get(el); if (s) s.w = 0; });
    scan();
    document.querySelectorAll(TARGETS).forEach(queue);
  }, 30));
})();
