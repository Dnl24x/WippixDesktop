(() => {
  "use strict";
  const bridge = () => window.chrome?.webview?.hostObjects?.wippixSystem;
  const dock = document.querySelector(".dock-apps");
  if (!dock) return;
  const KEY = "desktop.windows-app-dock.v1";
  const SYNCED_KEY = "desktop.windows-app-dock.synced.v4";
  const fallbackIcon = name => '<span class="windows-app-monogram" aria-hidden="true">' + String(name || "A").trim().slice(0, 1).toUpperCase().replace(/[&<>"]/g, "") + '</span>';
  let catalog = [];
  let pinned = [];
  let bridgeAttempts = 0;
  let catalogAttempts = 0;
  let running = new Set();
  let windowCounts = {};
  let explorerOpen = false;
  let explorerCount = 0;
  let lastRenderSignature = "";
  let runningRefreshInFlight = false;
  try { pinned = JSON.parse(localStorage.getItem(KEY) || "null") || []; } catch { pinned = []; }
  let initialPinSyncPending = localStorage.getItem(SYNCED_KEY) !== "1" || !pinned.length;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pinned)); } catch {} }

  function syncFinderIndicator() {
    const finderBtn = document.getElementById("startMenuButton");
    if (!finderBtn) return;
    finderBtn.classList.toggle("is-running", explorerOpen);
    finderBtn.dataset.dockLabel = explorerCount > 1 ? `Finder (${explorerCount})` : "Finder";
    if (explorerCount > 1) {
      finderBtn.dataset.windowCount = String(explorerCount);
    } else {
      delete finderBtn.dataset.windowCount;
    }
  }

  function mergeCatalog(baseApps, dynamicApps) {
    const byId = new Map();
    for (const app of (Array.isArray(baseApps) ? baseApps : [])) {
      if (app?.id) byId.set(app.id, app);
    }
    for (const app of (Array.isArray(dynamicApps) ? dynamicApps : [])) {
      if (app?.id && !byId.has(app.id)) byId.set(app.id, app);
    }
    catalog = [...byId.values()];
  }

  function formatDockLabel(app) {
    const count = Number(windowCounts?.[app.id] || 0);
    return count > 1 ? `${app.name} (${count})` : app.name;
  }

  function makeButton(app) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dock-app windows-installed-app is-entering" + (running.has(app.id) ? " is-running" : "");
    button.dataset.windowsAppId = app.id;
    button.dataset.dockLabel = formatDockLabel(app);
    button.setAttribute("aria-label", "Launch " + app.name);
    const art = document.createElement("span");
    art.className = "windows-app-art";
    if (app.icon) {
      const img = document.createElement("img");
      img.className = "dock-app-icon";
      img.src = app.icon;
      img.alt = "";
      img.draggable = false;
      img.onload = () => {
        /* macOS Tahoe icon normalisation: measure the real opaque artwork.
         * Full-bleed squircle icons are scaled to a uniform size; small/odd-shaped
         * Windows icons are placed on a consistent glass squircle plate. */
        try {
          const S = 64;
          const c = document.createElement("canvas");
          c.width = S; c.height = S;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(img, 0, 0, S, S);
          const px = g.getImageData(0, 0, S, S).data;
          let minX = S, minY = S, maxX = -1, maxY = -1, opaque = 0;
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            if (px[(y * S + x) * 4 + 3] > 40) {
              opaque++;
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
          if (maxX < 0) return;
          const bw = (maxX - minX + 1) / S, bh = (maxY - minY + 1) / S;
          const fill = opaque / ((maxX - minX + 1) * (maxY - minY + 1));
          const coverage = Math.max(bw, bh);
          // Treat as a proper app tile only if it is roughly square and densely filled
          const isTile = Math.abs(bw - bh) < 0.12 && fill > 0.78 && coverage > 0.6;
          if (isTile) {
            const zoom = Math.min(1.35, 0.94 / coverage);
            img.style.setProperty("transform", `scale(${zoom.toFixed(3)})`, "important");
          } else {
            art.classList.add("has-squircle-plate");
          }
        } catch {
          const ratio = (img.naturalWidth || 48) / Math.max(1, img.naturalHeight || 48);
          if (ratio < 0.72 || ratio > 1.38) art.classList.add("has-squircle-plate");
        }
      };
      img.onerror = () => { img.remove(); art.innerHTML = fallbackIcon(app.name); };
      art.append(img);
    } else art.innerHTML = fallbackIcon(app.name);
    button.append(art);
    window.setTimeout(() => button.classList.remove("is-entering"), 320);
    button.addEventListener("click", async () => {
      button.classList.remove("is-bouncing");
      void button.offsetWidth;
      button.classList.add("is-bouncing");
      window.setTimeout(() => button.classList.remove("is-bouncing"), 580);
      try {
        const host = bridge();
        if (!host || typeof host.LaunchInstalledApp !== "function") throw new Error("Windows app launching is unavailable.");
        if (typeof host.ActivateInstalledApp === "function" && await host.ActivateInstalledApp(app.id)) {
          window.playWippixSound?.("pop");
          window.setTimeout(refreshRunning, 180);
          return;
        }
        window.playWippixSound?.("open");
        await host.LaunchInstalledApp(app.id);
        window.setTimeout(refreshRunning, 380);
        window.setTimeout(refreshRunning, 1100);
      } catch (error) {
        window.dispatchEvent(new CustomEvent("wippix:toast", { detail: { message: "Could not open " + app.name + ": " + (error?.message || "Windows app unavailable") } }));
      }
    });
    button.addEventListener("contextmenu", event => {
      event.preventDefault();
      pinned = pinned.filter(id => id !== app.id);
      lastRenderSignature = "";
      save(); render();
      window.dispatchEvent(new CustomEvent("wippix:toast", { detail: { message: app.name + " removed from the dock." } }));
    });
    // Drag-to-reorder pinned dock icons
    button.draggable = true;
    button.addEventListener("dragstart", event => {
      if (!pinned.includes(app.id)) { event.preventDefault(); return; }
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/wippix-dock-id", app.id);
      button.classList.add("is-dragging");
    });
    button.addEventListener("dragend", () => button.classList.remove("is-dragging"));
    button.addEventListener("dragover", event => {
      if (pinned.includes(app.id)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }
    });
    button.addEventListener("drop", event => {
      const fromId = event.dataTransfer.getData("text/wippix-dock-id");
      if (!fromId || fromId === app.id) return;
      const fromIdx = pinned.indexOf(fromId);
      const toIdx = pinned.indexOf(app.id);
      if (fromIdx < 0 || toIdx < 0) return;
      event.preventDefault();
      pinned.splice(fromIdx, 1);
      pinned.splice(toIdx, 0, fromId);
      lastRenderSignature = "";
      save();
      render(true);
    });
    return button;
  }

  function fitDockToViewport() {
    const nav = dock.closest(".dock");
    if (!nav) return;
    const totalIcons = nav.querySelectorAll(".dock-app").length;
    const maxW = Math.max(320, window.innerWidth - 48);
    const idealPerIcon = 68;
    if (totalIcons * idealPerIcon > maxW) {
      const slot = Math.max(38, Math.floor((maxW - 44) / Math.max(1, totalIcons)) - 6);
      nav.style.setProperty("--dock-icon-slot", slot + "px");
    } else {
      nav.style.removeProperty("--dock-icon-slot");
    }
  }

  function render(forceReorder = false) {
    syncFinderIndicator();
    const byId = new Map(catalog.map(app => [app.id, app]));
    pinned = pinned.filter(id => byId.has(id));
    const pinnedSet = new Set(pinned);
    const unpinnedRunning = [...running].filter(id => !pinnedSet.has(id) && byId.has(id)).sort();

    // Zero-glitch fast path: skip ALL DOM work when pinned/running/counts haven't changed!
    const sig = JSON.stringify([
      pinned,
      unpinnedRunning,
      [...running].sort(),
      explorerOpen,
      explorerCount,
      Object.entries(windowCounts).sort((a, b) => a[0].localeCompare(b[0]))
    ]);
    if (!forceReorder && sig === lastRenderSignature) return;
    lastRenderSignature = sig;

    const wanted = new Set([...pinned, ...unpinnedRunning]);
    const existing = new Map([...dock.querySelectorAll(".windows-installed-app")]
      .map(button => [button.dataset.windowsAppId, button]));

    for (const [id, button] of existing) {
      if (!wanted.has(id) || !byId.has(id)) {
        button.remove();
        existing.delete(id);
      }
    }

    const desiredNodes = [];
    for (const id of pinned) {
      const app = byId.get(id);
      if (!app) continue;
      let button = existing.get(id);
      if (!button) button = makeButton(app);
      button.classList.toggle("is-running", running.has(id));
      button.dataset.dockLabel = formatDockLabel(app);
      const pinCount = Number(windowCounts?.[id] || 0);
      if (pinCount > 1) button.dataset.windowCount = String(pinCount);
      else delete button.dataset.windowCount;
      button.removeAttribute("title");
      desiredNodes.push(button);
    }

    let sep = dock.querySelector(".dock-divider[data-win-running-sep]");
    if (unpinnedRunning.length && pinned.length) {
      if (!sep) {
        sep = document.createElement("span");
        sep.className = "dock-divider";
        sep.dataset.winRunningSep = "1";
        sep.setAttribute("aria-hidden", "true");
      }
      desiredNodes.push(sep);
    } else if (sep) {
      sep.remove();
    }

    for (const id of unpinnedRunning) {
      const app = byId.get(id);
      if (!app) continue;
      let button = existing.get(id);
      if (!button) button = makeButton(app);
      button.classList.add("is-running");
      button.dataset.dockLabel = formatDockLabel(app);
      const runCount = Number(windowCounts?.[id] || 0);
      if (runCount > 1) button.dataset.windowCount = String(runCount);
      else delete button.dataset.windowCount;
      button.removeAttribute("title");
      desiredNodes.push(button);
    }

    // Only move/insert nodes that are actually out of order — prevents animation restarts & hover glitches!
    for (let i = 0; i < desiredNodes.length; i++) {
      const node = desiredNodes[i];
      const currentAtI = dock.children[i];
      if (currentAtI !== node) {
        dock.insertBefore(node, currentAtI || null);
      }
    }

    save();
    fitDockToViewport();
  }

  function autoPinOpenAndTaskbarApps(replaceWithTaskbarOrder = true) {
    const taskbarApps = catalog
      .filter(app => app.taskbarPinned)
      .sort((a, b) => {
        const ao = Number.isFinite(Number(a.taskbarOrder)) ? Number(a.taskbarOrder) : 99999;
        const bo = Number.isFinite(Number(b.taskbarOrder)) ? Number(b.taskbarOrder) : 99999;
        return ao - bo || String(a.name || "").localeCompare(String(b.name || ""));
      });

    // Pin ONLY actual Windows 11 Taskbar pinned apps; running unpinned apps appear cleanly after the divider.
    const next = new Set(replaceWithTaskbarOrder ? [] : pinned);
    for (const app of taskbarApps) next.add(app.id);
    pinned = [...next];
    lastRenderSignature = "";
    try { localStorage.setItem(SYNCED_KEY, "1"); } catch {}
    save();
    render(true);
  }

  async function refreshRunning() {
    if (runningRefreshInFlight) return;
    const host = bridge();
    if (!host) return;
    runningRefreshInFlight = true;
    try {
      if (typeof host.GetRunningAppsDeltaJson === "function") {
        const delta = JSON.parse(await host.GetRunningAppsDeltaJson()) || {};
        if (Array.isArray(delta.dynamicApps) && delta.dynamicApps.length) {
          mergeCatalog(catalog, delta.dynamicApps);
        }
        running = new Set(Array.isArray(delta.runningIds) ? delta.runningIds : []);
        windowCounts = (delta.windowCounts && typeof delta.windowCounts === "object") ? delta.windowCounts : {};
        explorerOpen = Boolean(delta.explorerOpen);
        explorerCount = Number(delta.explorerCount || 0);
        if (initialPinSyncPending && catalog.length) {
          initialPinSyncPending = false;
          autoPinOpenAndTaskbarApps();
        } else {
          render();
        }
        window.dispatchEvent(new CustomEvent("wippix:apps-running", {
          detail: { ids: [...running], explorerOpen, explorerCount, windowCounts }
        }));
        return;
      }
      if (typeof host.GetRunningAppsJson !== "function") return;
      const ids = JSON.parse(await host.GetRunningAppsJson()) || [];
      running = new Set(Array.isArray(ids) ? ids : []);
      render();
      window.dispatchEvent(new CustomEvent("wippix:apps-running", { detail: { ids: [...running] } }));
    } catch (error) {
      console.warn("Could not refresh running Windows apps.", error);
    } finally {
      runningRefreshInFlight = false;
    }
  }

  async function init() {
    const host = bridge();
    if (!host) {
      if (++bridgeAttempts < 20) {
        window.setTimeout(init, 500);
      } else {
        window.dispatchEvent(new CustomEvent("wippix:toast", { detail: { message: "Windows app integration is unavailable. Restart Wippix to reconnect it." } }));
      }
      return;
    }
    bridgeAttempts = 0;
    try {
      if (typeof host.GetDockSnapshotJson === "function") {
        const snap = JSON.parse(await host.GetDockSnapshotJson()) || {};
        if (!snap.ready && catalogAttempts++ < 60) {
          window.setTimeout(init, 350);
          return;
        }
        mergeCatalog(snap.apps, snap.dynamicApps);
        running = new Set(Array.isArray(snap.runningIds) ? snap.runningIds : []);
        windowCounts = (snap.windowCounts && typeof snap.windowCounts === "object") ? snap.windowCounts : {};
        explorerOpen = Boolean(snap.explorerOpen);
        explorerCount = Number(snap.explorerCount || 0);
      } else if (typeof host.GetInstalledAppsStateJson === "function") {
        const state = JSON.parse(await host.GetInstalledAppsStateJson()) || {};
        if (!state.ready && catalogAttempts++ < 60) {
          window.setTimeout(init, 350);
          return;
        }
        mergeCatalog(state.apps, []);
      } else {
        mergeCatalog(JSON.parse(await host.GetInstalledAppsJson()) || [], []);
      }
      catalogAttempts = 0;

      if (initialPinSyncPending) {
        initialPinSyncPending = false;
        autoPinOpenAndTaskbarApps();
      } else {
        render(true);
      }

      window.WippixWindowsApps = {
        list: () => catalog.slice(),
        pin: id => { if (catalog.some(app => app.id === id) && !pinned.includes(id)) { pinned.push(id); lastRenderSignature = ""; render(true); } },
        unpin: id => { pinned = pinned.filter(item => item !== id); lastRenderSignature = ""; render(true); },
        pinned: () => pinned.slice(),
        running: () => [...running],
        explorerOpen: () => explorerOpen,
        explorerCount: () => explorerCount,
        syncOpenApps: autoPinOpenAndTaskbarApps,
        refreshRunning,
        launch: async id => {
          const app = catalog.find(item => item.id === id);
          if (!app) throw new Error("This app is no longer in the Windows catalogue.");
          const system = bridge();
          if (!system || typeof system.LaunchInstalledApp !== "function") throw new Error("Windows app launching is unavailable.");
          if (typeof system.ActivateInstalledApp === "function" && await system.ActivateInstalledApp(id)) {
            window.setTimeout(refreshRunning, 180);
            return true;
          }
          const result = await system.LaunchInstalledApp(id);
          window.setTimeout(refreshRunning, 380);
          window.setTimeout(refreshRunning, 1100);
          return result;
        }
      };
      window.dispatchEvent(new CustomEvent("wippix:apps-ready", { detail: { count: catalog.length } }));
      await refreshRunning();
      window.setInterval(refreshRunning, 550);
      window.addEventListener("focus", refreshRunning);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refreshRunning();
      });
    } catch (error) {
      console.warn("Windows app discovery unavailable.", error);
      window.dispatchEvent(new CustomEvent("wippix:toast", { detail: { message: "Windows apps could not be loaded into the dock." } }));
    }
  }

  window.addEventListener("wippix:sync-open-apps", () => {
    autoPinOpenAndTaskbarApps(false);
    refreshRunning();
  });

  window.addEventListener("wippix:pin-desktop-app", event => {
    const app = event?.detail;
    if (!app?.id) return;
    mergeCatalog(catalog, [app]);
    if (!pinned.includes(app.id)) {
      pinned.push(app.id);
      save();
      render();
    }
  });

  window.addEventListener("wippix:resync-taskbar-dock", async () => {
    const host = bridge();
    if (host && typeof host.GetDockSnapshotJson === "function") {
      try {
        await new Promise(r => setTimeout(r, 500));
        const snap = JSON.parse(await host.GetDockSnapshotJson()) || {};
        mergeCatalog(snap.apps, snap.dynamicApps);
        running = new Set(Array.isArray(snap.runningIds) ? snap.runningIds : []);
      } catch {}
    }
    autoPinOpenAndTaskbarApps(true);
    refreshRunning();
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(init, 400), { once: true });
  else setTimeout(init, 400);
})();
