/* Wippix Desktop v0.8.16 — macOS 27 Cursors, 3-Layer Depth Lock Screen, Dock Window Picker, Dynamic Pill, Mission Control & Settings Controls */
(() => {
  "use strict";

  const bridge = () => window.chrome?.webview?.hostObjects?.wippixSystem || null;
  const CURSOR_KEY = "desktop.macos27-cursor.v1";
  const PERF_KEY = "desktop.perf-boost.v1";
  const LOCK_PRO_KEY = "desktop.lock-v0816.v1";

  // ---------------------------------------------------------------------------
  // 1. macOS 27 Cursor Theme (Web Shell + Native System-Wide Windows .CUR)
  // ---------------------------------------------------------------------------
  async function setMacOS27Cursor(enabled, applyNative = true) {
    const on = Boolean(enabled);
    try { localStorage.setItem(CURSOR_KEY, on ? "1" : "0"); } catch {}
    document.documentElement.dataset.wippixCursor = on ? "macos27" : "default";
    if (applyNative) {
      const host = bridge();
      if (host && typeof host.ApplyMacOS27CursorTheme === "function") {
        try { await host.ApplyMacOS27CursorTheme(on); } catch {}
      }
    }
    window.dispatchEvent(new CustomEvent("wippix:cursor-changed", { detail: { enabled: on } }));
  }

  function isMacOS27CursorOn() {
    return localStorage.getItem(CURSOR_KEY) === "1";
  }

  // ---------------------------------------------------------------------------
  // 2. Windows + Shell Performance Boost Mode
  // ---------------------------------------------------------------------------
  async function setPerformanceBoost(enabled, applyNative = true) {
    const on = Boolean(enabled);
    try { localStorage.setItem(PERF_KEY, on ? "1" : "0"); } catch {}
    document.documentElement.dataset.wippixPerf = on ? "boost" : "balanced";
    if (applyNative) {
      const host = bridge();
      if (host && typeof host.ApplyWindowsPerformanceBoost === "function") {
        try { await host.ApplyWindowsPerformanceBoost(on); } catch {}
      }
    }
    window.dispatchEvent(new CustomEvent("wippix:perf-changed", { detail: { enabled: on } }));
  }

  function isPerformanceBoostOn() {
    return localStorage.getItem(PERF_KEY) === "1";
  }

  window.WippixV0816 = {
    setMacOS27Cursor,
    isMacOS27CursorOn,
    setPerformanceBoost,
    isPerformanceBoostOn,
    openMissionControl: () => toggleMissionControl(true)
  };

  // Apply persisted cursor & perf state immediately on boot
  setMacOS27Cursor(isMacOS27CursorOn(), false);
  setPerformanceBoost(isPerformanceBoostOn(), false);

  // ---------------------------------------------------------------------------
  // 3. Multi-Window Dock Context / Window Switcher Popover
  // ---------------------------------------------------------------------------
  function closeDockWindowMenu() {
    document.getElementById("wippixDockWindowMenu")?.remove();
  }

  async function openDockWindowMenu(anchorEl, appLabel, filterHint) {
    closeDockWindowMenu();
    const host = bridge();
    let windows = [];
    if (host && typeof host.GetOpenWindowsJson === "function") {
      try {
        const all = JSON.parse(await host.GetOpenWindowsJson() || "[]");
        if (Array.isArray(all)) {
          const hint = String(filterHint || appLabel || "").toLowerCase();
          windows = all.filter((w) => {
            const p = String(w.process || "").toLowerCase();
            const t = String(w.title || "").toLowerCase();
            if (hint === "finder" || hint === "explorer") return p === "explorer";
            return !hint || p.includes(hint) || t.includes(hint);
          });
        }
      } catch {}
    }

    const menu = document.createElement("div");
    menu.id = "wippixDockWindowMenu";
    const head = document.createElement("div");
    head.className = "wippix-winmenu-head";
    head.textContent = windows.length ? `${appLabel} · ${windows.length} Open` : appLabel;
    menu.appendChild(head);

    if (windows.length) {
      windows.slice(0, 8).forEach((win) => {
        const row = document.createElement("div");
        row.className = "wippix-winmenu-row";
        const title = document.createElement("span");
        title.className = "wippix-winmenu-title";
        title.textContent = win.title || win.process || "Window";
        title.addEventListener("click", async () => {
          window.playWippixSound?.("pop");
          try { await host?.FocusWindowByHandle?.(String(win.handle)); } catch {}
          closeDockWindowMenu();
        });
        const actions = document.createElement("span");
        actions.className = "wippix-winmenu-mini";
        const tileL = document.createElement("button");
        tileL.type = "button";
        tileL.textContent = "◧";
        tileL.title = "Tile Left";
        tileL.addEventListener("click", async (e) => {
          e.stopPropagation();
          window.playWippixSound?.("click");
          try { await host?.TileWindowByHandle?.(String(win.handle), "left"); } catch {}
          closeDockWindowMenu();
        });
        const tileR = document.createElement("button");
        tileR.type = "button";
        tileR.textContent = "◨";
        tileR.title = "Tile Right";
        tileR.addEventListener("click", async (e) => {
          e.stopPropagation();
          window.playWippixSound?.("click");
          try { await host?.TileWindowByHandle?.(String(win.handle), "right"); } catch {}
          closeDockWindowMenu();
        });
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "is-danger";
        closeBtn.textContent = "✕";
        closeBtn.title = "Close Window";
        closeBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          window.playWippixSound?.("close");
          try { await host?.CloseWindowByHandle?.(String(win.handle)); } catch {}
          row.remove();
        });
        actions.append(tileL, tileR, closeBtn);
        row.append(title, actions);
        menu.appendChild(row);
      });
    } else {
      const empty = document.createElement("div");
      empty.className = "wippix-winmenu-row";
      empty.textContent = "No open windows";
      menu.appendChild(empty);
    }

    const mcBtn = document.createElement("button");
    mcBtn.type = "button";
    mcBtn.className = "wippix-winmenu-row";
    mcBtn.innerHTML = '<span class="wippix-winmenu-title">⊞ Show All Windows (Mission Control)</span>';
    mcBtn.addEventListener("click", () => {
      closeDockWindowMenu();
      toggleMissionControl(true);
    });
    menu.appendChild(mcBtn);

    document.body.appendChild(menu);
    const rect = anchorEl.getBoundingClientRect();
    const left = Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, rect.left + rect.width / 2 - menu.offsetWidth / 2));
    const top = Math.max(40, rect.top - menu.offsetHeight - 12);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function initDockWindowMenus() {
    document.addEventListener("contextmenu", (e) => {
      const btn = e.target.closest?.(".dock-app.windows-installed-app, #startMenuButton");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const rawLabel = (btn.dataset.dockLabel || btn.getAttribute("aria-label") || "App")
        .replace(/^Launch\s+/i, "")
        .replace(/\s*\(\d+\)$/, "");
      const hint = btn.id === "startMenuButton" ? "explorer" : rawLabel;
      openDockWindowMenu(btn, rawLabel, hint);
    }, true);
    document.addEventListener("click", (e) => {
      if (!e.target.closest?.("#wippixDockWindowMenu")) closeDockWindowMenu();
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Mission Control / Window Tiling Exposé Overlay (Alt+Up)
  // ---------------------------------------------------------------------------
  async function toggleMissionControl(forceOpen = null) {
    let mc = document.getElementById("wippixMissionControl");
    if (!mc) {
      mc = document.createElement("section");
      mc.id = "wippixMissionControl";
      mc.hidden = true;
      mc.innerHTML =
        '<div class="wippix-mc-header">' +
          '<h2>Mission Control · Open Windows</h2>' +
          '<button type="button" class="wippix-btn-soft" id="wippixMcClose" style="padding:7px 14px;border-radius:999px;">Done</button>' +
        '</div>' +
        '<div class="wippix-mc-grid" id="wippixMcGrid"></div>';
      document.body.appendChild(mc);
      document.getElementById("wippixMcClose")?.addEventListener("click", () => toggleMissionControl(false));
      mc.addEventListener("click", (e) => {
        if (e.target === mc) toggleMissionControl(false);
      });
    }
    const open = forceOpen === null ? mc.hidden : Boolean(forceOpen);
    mc.hidden = !open;
    if (!open) return;

    const grid = document.getElementById("wippixMcGrid");
    if (!grid) return;
    grid.innerHTML = "";
    const host = bridge();
    let wins = [];
    if (host && typeof host.GetOpenWindowsJson === "function") {
      try { wins = JSON.parse(await host.GetOpenWindowsJson() || "[]") || []; } catch {}
    }
    if (!wins.length) {
      grid.innerHTML = '<div style="opacity:.7;font-size:14px;">No active Windows apps open right now.</div>';
      return;
    }
    wins.forEach((win) => {
      const card = document.createElement("div");
      card.className = "wippix-mc-card";
      card.innerHTML =
        `<div class="wippix-mc-card-title">${String(win.title || win.process || "Window").replace(/[<>&"]/g, "")}</div>` +
        `<div class="wippix-mc-card-sub">${String(win.process || "App").replace(/[<>&"]/g, "")}</div>` +
        '<div class="wippix-mc-actions">' +
          '<button type="button" data-act="focus">Focus</button>' +
          '<button type="button" data-act="left">Snap Left</button>' +
          '<button type="button" data-act="right">Snap Right</button>' +
          '<button type="button" data-act="max">Max</button>' +
          '<button type="button" data-act="close">Close</button>' +
        '</div>';
      card.querySelectorAll("button").forEach((b) => {
        b.addEventListener("click", async () => {
          const act = b.dataset.act;
          window.playWippixSound?.(act === "close" ? "close" : "pop");
          try {
            if (act === "focus") await host?.FocusWindowByHandle?.(String(win.handle));
            else if (act === "left" || act === "right") await host?.TileWindowByHandle?.(String(win.handle), act);
            else if (act === "max") await host?.TileWindowByHandle?.(String(win.handle), "maximize");
            else if (act === "close") {
              await host?.CloseWindowByHandle?.(String(win.handle));
              card.remove();
              return;
            }
          } catch {}
          toggleMissionControl(false);
        });
      });
      grid.appendChild(card);
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault();
      toggleMissionControl();
    } else if (e.key === "Escape") {
      closeDockWindowMenu();
      toggleMissionControl(false);
    }
  });

  // ---------------------------------------------------------------------------
  // 6. 1:1 iOS 27 / macOS 27 Lock Screen (Height-First Stretch + 3-Layer Depth)
  // ---------------------------------------------------------------------------
  function loadLockPro() {
    try {
      return { stretch: 1.18, width: 0.94, offsetY: 0, glass: true, depth: true, ...JSON.parse(localStorage.getItem(LOCK_PRO_KEY) || "{}") };
    } catch {
      return { stretch: 1.18, width: 0.94, offsetY: 0, glass: true, depth: true };
    }
  }
  function saveLockPro(p) {
    try { localStorage.setItem(LOCK_PRO_KEY, JSON.stringify(p)); } catch {}
  }

  function initLockScreenV0816() {
    const lockScreen = document.getElementById("lockScreen");
    const lockTime = document.getElementById("lockTime");
    if (!lockScreen || !lockTime) return;
    document.getElementById("wippixLockDepthCanvas")?.remove();
    let state = loadLockPro();

    const applyState = () => {
      const autoCondense = Math.max(0.78, Math.min(1, 1 - (state.stretch - 1) * 0.11));
      lockScreen.style.setProperty("--wippix-lock-stretch", state.stretch.toFixed(3));
      lockScreen.style.setProperty("--wippix-lock-width", (state.width * autoCondense).toFixed(3));
      lockScreen.style.setProperty("--wippix-lock-offset-y", `${Math.round(state.offsetY)}px`);
      lockScreen.classList.toggle("wippix-lock-glass", state.glass);
      lockScreen.classList.toggle("wippix-lock-solid", !state.glass);
    };

    // Minimal fading bottom stretch pill under #lockTime (height-first vertical stretch!)
    if (!document.getElementById("wippixLockStretchPill")) {
      const pill = document.createElement("div");
      pill.id = "wippixLockStretchPill";
      pill.title = "Drag vertically to stretch clock";
      lockTime.insertAdjacentElement("afterend", pill);
      let dragging = false, startY = 0, startStretch = 1.18;
      pill.addEventListener("pointerdown", (e) => {
        dragging = true;
        startY = e.clientY;
        startStretch = state.stretch;
        pill.classList.add("is-dragging");
        pill.setPointerCapture(e.pointerId);
      });
      pill.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        state.stretch = Math.max(1.0, Math.min(2.45, startStretch + (e.clientY - startY) / 140));
        applyState();
      });
      const finish = () => {
        if (!dragging) return;
        dragging = false;
        pill.classList.remove("is-dragging");
        saveLockPro(state);
      };
      pill.addEventListener("pointerup", finish);
      pill.addEventListener("pointercancel", finish);
    }

    applyState();
    window.WippixV0816.getLockPro = () => ({ ...state });
    window.WippixV0816.setLockPro = (patch) => {
      state = { ...state, ...patch };
      saveLockPro(state);
      applyState();
    };
  }

  // ---------------------------------------------------------------------------
  // 7. Inject Clean Controls into Settings (Cursor, Sounds, Startup, Perf, Lock)
  // ---------------------------------------------------------------------------
  function injectSettingsControls() {
    const target = document.querySelector("#settingsWindow .settings-content, #settingsPanel, .settings-body");
    if (!target || document.getElementById("wippixV0816SettingsCard")) return;
    const audio = window.WippixProAudio?.getPrefs?.() || { enabled: true, startupEnabled: true, profile: "pro-glass", volume: 0.72 };
    const lockPro = window.WippixV0816.getLockPro?.() || { glass: true, depth: true };

    const card = document.createElement("section");
    card.id = "wippixV0816SettingsCard";
    card.style.cssText = "margin:14px 0;padding:16px;border-radius:18px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);display:flex;flex-direction:column;gap:12px;";
    card.innerHTML = `
      <div style="font-size:14px;font-weight:700;color:#fff;">macOS 27 Cursor, Sounds & Performance (v0.8.16)</div>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>macOS 27 Mouse Cursor</strong><small style="display:block;opacity:.7;">Exact macOS 27 pointer across Wippix & Windows (reversible)</small></span>
        <input type="checkbox" id="wippixSetCursorToggle" ${isMacOS27CursorOn() ? "checked" : ""}>
      </label>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>Windows & Shell Performance Boost</strong><small style="display:block;opacity:.7;">Zero-delay Windows menus, trimmed RAM & smoother 120Hz frames</small></span>
        <input type="checkbox" id="wippixSetPerfToggle" ${isPerformanceBoostOn() ? "checked" : ""}>
      </label>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>System Sound Effects</strong><small style="display:block;opacity:.7;">Harmonic glass UI sounds</small></span>
        <input type="checkbox" id="wippixSetAudioToggle" ${audio.enabled ? "checked" : ""}>
      </label>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>Startup Sound Chime</strong><small style="display:block;opacity:.7;">Play harmonic chime on Wippix Desktop launch</small></span>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" id="wippixTestStartupSoundBtn" style="padding:4px 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.12);color:#fff;font-size:11.5px;">Preview</button>
          <input type="checkbox" id="wippixSetStartupSoundToggle" ${audio.startupEnabled ? "checked" : ""}>
        </div>
      </label>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>Sound Profile</strong><small style="display:block;opacity:.7;">Choose your sound character</small></span>
        <select id="wippixSetAudioProfile" style="border-radius:10px;padding:5px 10px;background:rgba(20,22,30,0.85);color:#fff;border:1px solid rgba(255,255,255,0.2);">
          <option value="pro-glass" ${audio.profile === "pro-glass" ? "selected" : ""}>Crystal Glass</option>
          <option value="studio-warm" ${audio.profile === "studio-warm" ? "selected" : ""}>Warm Harmonic</option>
          <option value="minimal" ${audio.profile === "minimal" ? "selected" : ""}>Minimal Soft</option>
        </select>
      </label>
      <label class="setting-row" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <span><strong>Lock Screen Clock Material</strong><small style="display:block;opacity:.7;">Subtle monochrome Glass or genuinely opaque Solid</small></span>
        <select id="wippixSetLockMaterial" style="border-radius:10px;padding:5px 10px;background:rgba(20,22,30,0.85);color:#fff;border:1px solid rgba(255,255,255,0.2);">
          <option value="glass" ${lockPro.glass ? "selected" : ""}>Monochrome Glass</option>
          <option value="solid" ${!lockPro.glass ? "selected" : ""}>Opaque Solid</option>
        </select>
      </label>
    `;
    target.prepend(card);

    document.getElementById("wippixSetCursorToggle")?.addEventListener("change", (e) => {
      window.playWippixSound?.("switch");
      setMacOS27Cursor(e.target.checked, true);
    });
    document.getElementById("wippixSetPerfToggle")?.addEventListener("change", (e) => {
      window.playWippixSound?.("switch");
      setPerformanceBoost(e.target.checked, true);
    });
    document.getElementById("wippixSetAudioToggle")?.addEventListener("change", (e) => {
      window.WippixProAudio?.setPrefs({ enabled: e.target.checked });
      if (e.target.checked) window.playWippixSound?.("switch");
    });
    document.getElementById("wippixSetStartupSoundToggle")?.addEventListener("change", (e) => {
      window.WippixProAudio?.setPrefs({ startupEnabled: e.target.checked });
      window.playWippixSound?.("switch");
    });
    document.getElementById("wippixTestStartupSoundBtn")?.addEventListener("click", () => {
      window.WippixProAudio?.playStartup(true);
    });
    document.getElementById("wippixSetAudioProfile")?.addEventListener("change", (e) => {
      window.WippixProAudio?.setPrefs({ profile: e.target.value });
      window.playWippixSound?.("notification");
    });
    document.getElementById("wippixSetLockMaterial")?.addEventListener("change", (e) => {
      window.playWippixSound?.("switch");
      window.WippixV0816.setLockPro?.({ glass: e.target.value === "glass" });
    });
  }

  function boot() {
    document.getElementById("wippixDynamicPill")?.remove();
    initDockWindowMenus();
    initLockScreenV0816();
    setTimeout(injectSettingsControls, 800);
    document.getElementById("openSettings")?.addEventListener("click", () => {
      setTimeout(injectSettingsControls, 220);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
