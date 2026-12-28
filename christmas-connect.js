/* Wippix Desktop v0.8.14 — Christmas Edition + Wippix Connect (Phone <-> Desktop Messaging) */
(() => {
  const LS_SNOW = "wippix_christmas_snow";
  const LS_LIGHTS = "wippix_christmas_lights";
  const LS_CODE = "wippix_connect_code";
  const LS_DEVICE = "wippix_connect_device_id";
  const LS_MSGS = "wippix_connect_messages";
  const LS_LAST_TS = "wippix_connect_last_ts";

  function readBool(key, fallback) {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw === "1";
  }

  function getOrCreateCode() {
    let code = (localStorage.getItem(LS_CODE) || "").trim();
    if (!code) {
      code = `WIP-${Math.floor(1000 + Math.random() * 9000)}`;
      localStorage.setItem(LS_CODE, code);
    }
    return code;
  }

  function getDeviceId() {
    let id = localStorage.getItem(LS_DEVICE);
    if (!id) {
      id = `pc-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(LS_DEVICE, id);
    }
    return id;
  }

  function topicForCode(code) {
    const norm = String(code || "").toLowerCase().replace(/[^a-z0-9]/g, "") || "default";
    return `wippix-bridge-${norm}`;
  }

  function loadMessages() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_MSGS) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveMessages(list) {
    const bounded = list.slice(-60);
    localStorage.setItem(LS_MSGS, JSON.stringify(bounded));
    return bounded;
  }

  let snowEnabled = readBool(LS_SNOW, true);
  let lightsEnabled = readBool(LS_LIGHTS, true);
  let activeCode = getOrCreateCode();
  const deviceId = getDeviceId();
  let messages = loadMessages();
  let activeTab = "connect";
  let toastTimer = null;

  function showToast(text) {
    let el = document.getElementById("wippixConnectToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "wippixConnectToast";
      el.className = "wippix-connect-toast";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function applyChristmasClasses() {
    document.documentElement.classList.toggle("wippix-christmas-snow", snowEnabled);
    document.documentElement.classList.toggle("wippix-christmas-lights", lightsEnabled);
    const snowBtn = document.getElementById("wippixMenubarSnowBtn");
    if (snowBtn) snowBtn.classList.toggle("active", snowEnabled || lightsEnabled);
    window.__wippixSyncSnowLoop?.();
  }

  function initSnowCanvas() {
    if (document.getElementById("wippixSnowCanvas")) return;
    const canvas = document.createElement("canvas");
    canvas.id = "wippixSnowCanvas";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const flakes = Array.from({ length: 72 }, (_, i) => {
      const depth = i / 72;
      return {
        x: Math.random(),
        y: Math.random(),
        r: 1.1 + depth * 2.6,
        speed: 0.00035 + depth * 0.00075,
        alpha: 0.24 + depth * 0.56,
        drift: 0.00018 + depth * 0.00035,
        phase: Math.random() * Math.PI * 2
      };
    });

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    let last = performance.now();
    let rafId = 0;
    function tick(now) {
      if (!snowEnabled || !ctx) {
        rafId = 0;
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const dt = Math.min(40, now - last);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const t = now * 0.001;
      for (const f of flakes) {
        f.y = (f.y + f.speed * (dt / 16)) % 1.05;
        f.x = (f.x + Math.sin(t + f.phase) * f.drift + 1) % 1;
        const px = f.x * canvas.width;
        const py = f.y * canvas.height;
        ctx.beginPath();
        ctx.arc(px, py, f.r * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(220, 242, 255, ${f.alpha * 0.24})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    }
    window.__wippixSyncSnowLoop = () => {
      if (snowEnabled && !rafId) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      } else if (!snowEnabled && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    window.__wippixSyncSnowLoop();
  }

  function initHolidayLights() {
    if (document.getElementById("wippixChristmasLights")) return;
    const bar = document.createElement("div");
    bar.id = "wippixChristmasLights";
    const colors = ["#ffd166", "#7dd3fc", "#ff6b6b", "#6ee7b7", "#ffe8a3"];
    for (let i = 0; i < 18; i++) {
      const bulb = document.createElement("span");
      bulb.className = "wippix-holiday-bulb";
      bulb.style.setProperty("--bulb-color", colors[i % colors.length]);
      bulb.style.setProperty("--bulb-delay", `${(i * 0.23).toFixed(2)}s`);
      bar.appendChild(bulb);
    }
    document.body.appendChild(bar);
  }

  function applyChristmasAuroraWallpaper() {
    const canvas = document.getElementById("wallpaperCanvas");
    const w = 1920;
    const h = 1080;
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const c = off.getContext("2d");
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#060f22");
    sky.addColorStop(0.35, "#0b2344");
    sky.addColorStop(0.68, "#103952");
    sky.addColorStop(1, "#081220");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    const blooms = [
      [w * 0.25, h * 0.30, 560, "rgba(32, 224, 178, 0.42)"],
      [w * 0.72, h * 0.36, 540, "rgba(56, 189, 248, 0.38)"],
      [w * 0.50, h * 0.20, 440, "rgba(167, 139, 250, 0.26)"],
      [w * 0.30, h * 0.72, 460, "rgba(251, 191, 36, 0.22)"],
      [w * 0.78, h * 0.74, 460, "rgba(244, 63, 94, 0.24)"]
    ];
    for (const [cx, cy, r, col] of blooms) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, col);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 160; i++) {
      c.fillStyle = `rgba(245, 252, 255, ${0.35 + Math.random() * 0.65})`;
      c.beginPath();
      c.arc(Math.random() * w, Math.random() * h * 0.76, 0.9 + Math.random() * 1.8, 0, Math.PI * 2);
      c.fill();
    }
    const dataUrl = off.toDataURL("image/png");
    document.body.style.backgroundImage = `url(${dataUrl})`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    if (canvas) canvas.style.opacity = "0";
    showToast("❄️ Christmas Aurora wallpaper applied");
  }

  async function sendConnectMessage(text, kind = "chat") {
    const trimmed = String(text || "").trim();
    if (!trimmed) return;
    const msg = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: deviceId,
      from: "desktop",
      device: "Wippix Desktop",
      text: trimmed,
      kind,
      ts: Date.now()
    };
    messages = saveMessages([...messages, msg]);
    renderChat();

    try {
      const res = await fetch(`https://ntfy.sh/${topicForCode(activeCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msg)
      });
      updateStatus(res.ok ? `Connected · ${activeCode}` : "Offline (saved locally)");
    } catch {
      updateStatus("Offline (saved locally)");
    }
  }

  async function pollConnectMessages() {
    const lastTs = Number(localStorage.getItem(LS_LAST_TS) || "0");
    const since = lastTs > 0 ? String(lastTs + 1) : "10m";
    try {
      const res = await fetch(`https://ntfy.sh/${topicForCode(activeCode)}/json?poll=1&since=${since}`);
      if (!res.ok) return;
      const body = await res.text();
      const lines = body.split("\n").filter(Boolean);
      const seenIds = new Set(messages.map((m) => m.id));
      let maxTs = lastTs;
      let added = [];
      for (const line of lines) {
        try {
          const outer = JSON.parse(line);
          if (outer.event !== "message") continue;
          if (Number(outer.time) > maxTs) maxTs = Number(outer.time);
          const inner = JSON.parse(outer.message);
          if (inner && inner.senderId !== deviceId && !seenIds.has(inner.id)) {
            seenIds.add(inner.id);
            added.push({
              id: inner.id || outer.id,
              from: inner.from || "phone",
              device: inner.device || "Wippix Phone",
              text: inner.text || "",
              kind: inner.kind || "chat",
              ts: inner.ts || Date.now()
            });
          }
        } catch {
          // ignore malformed event lines
        }
      }
      if (maxTs > lastTs) localStorage.setItem(LS_LAST_TS, String(maxTs));
      if (added.length > 0) {
        messages = saveMessages([...messages, ...added]);
        renderChat();
        const latest = added[added.length - 1];
        showToast(`📱 ${latest.device}: ${latest.text}`);
      }
      updateStatus(`Connected · ${activeCode}`);
    } catch {
      // silent retry on next interval
    }
  }

  function updateStatus(text) {
    const el = document.getElementById("wippixConnectStatus");
    if (el) el.textContent = text;
  }

  function renderChat() {
    const list = document.getElementById("wippixChatList");
    if (!list) return;
    list.innerHTML = "";
    if (!messages.length) {
      const empty = document.createElement("div");
      empty.style.cssText = "text-align:center;opacity:0.75;font-size:12px;padding:24px 10px;line-height:1.5;";
      empty.textContent = `Enter code ${activeCode} in Wippix Launcher → Settings → Wippix Connect to send messages & pings between your phone and PC.`;
      list.appendChild(empty);
      return;
    }
    for (const m of messages) {
      const bubble = document.createElement("div");
      bubble.className = `wippix-chat-bubble ${m.from === "desktop" ? "from-desktop" : "from-phone"}`;
      const meta = document.createElement("span");
      meta.className = "wippix-chat-meta";
      const t = new Date(m.ts || Date.now());
      const hh = String(t.getHours()).padStart(2, "0");
      const mm = String(t.getMinutes()).padStart(2, "0");
      meta.textContent = `${m.device || "Wippix"} · ${hh}:${mm}`;
      const body = document.createElement("span");
      body.textContent = m.text;
      bubble.appendChild(meta);
      bubble.appendChild(body);
      list.appendChild(bubble);
    }
    list.scrollTop = list.scrollHeight;
  }

  function buildDrawer() {
    if (document.getElementById("wippixConnectDrawer")) return;
    const drawer = document.createElement("section");
    drawer.id = "wippixConnectDrawer";
    drawer.className = "wippix-connect-drawer";
    drawer.innerHTML = `
      <div class="wippix-connect-header">
        <div class="wippix-connect-title">
          <strong>Wippix Connect & Christmas</strong>
          <span id="wippixConnectStatus">Ready · ${activeCode}</span>
        </div>
        <button type="button" class="wippix-connect-close" id="wippixConnectClose" aria-label="Close">✕</button>
      </div>
      <div class="wippix-connect-tabs">
        <button type="button" class="wippix-connect-tab active" data-tab="connect">📱 Wippix Connect</button>
        <button type="button" class="wippix-connect-tab" data-tab="christmas">❄️ Christmas</button>
      </div>
      <div id="wippixConnectTabBody">
        <div class="wippix-pair-card">
          <div class="wippix-pair-row">
            <input id="wippixPairInput" class="wippix-pair-input" value="${activeCode}" maxlength="12" placeholder="WIP-4829" />
            <button type="button" class="wippix-btn-primary" id="wippixPairBtn">Pair</button>
          </div>
          <div class="wippix-pair-row">
            <button type="button" class="wippix-btn-soft" id="wippixPingPhoneBtn">🔔 Ping</button>
            <button type="button" class="wippix-btn-soft" id="wippixSendClipBtn">📋 Send Clipboard</button>
            <button type="button" class="wippix-btn-soft" id="wippixHolidayGreetBtn">🎄 Greet</button>
          </div>
        </div>
        <div class="wippix-chat-list" id="wippixChatList"></div>
        <form class="wippix-chat-compose" id="wippixChatForm">
          <input id="wippixChatInput" class="wippix-chat-input" placeholder="Message Wippix Launcher…" autocomplete="off" />
          <button type="submit" class="wippix-btn-primary">Send</button>
        </form>
      </div>
      <div id="wippixChristmasTabBody" hidden style="display:flex;flex-direction:column;gap:10px;">
        <label class="wippix-christmas-toggle-row">
          <span><strong>❄️ Falling Snowfall</strong><small>Smooth 60fps winter snow overlay</small></span>
          <input type="checkbox" id="wippixSnowToggle" ${snowEnabled ? "checked" : ""} />
        </label>
        <label class="wippix-christmas-toggle-row">
          <span><strong>✨ Holiday Glow Lights</strong><small>Subtle frosted bokeh garland under menu bar</small></span>
          <input type="checkbox" id="wippixLightsToggle" ${lightsEnabled ? "checked" : ""} />
        </label>
        <button type="button" class="wippix-btn-primary" id="wippixApplyXmasWallpaperBtn" style="height:38px;border-radius:14px;">
          🎄 Apply Christmas Aurora Wallpaper
        </button>
      </div>
    `;
    document.body.appendChild(drawer);

    const setTab = (tab) => {
      activeTab = tab;
      drawer.querySelectorAll(".wippix-connect-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === tab);
      });
      const connectBody = document.getElementById("wippixConnectTabBody");
      const xmasBody = document.getElementById("wippixChristmasTabBody");
      if (connectBody) connectBody.style.display = tab === "connect" ? "flex" : "none";
      if (connectBody) connectBody.style.flexDirection = "column";
      if (connectBody) connectBody.style.gap = "10px";
      if (xmasBody) {
        xmasBody.hidden = tab !== "christmas";
        xmasBody.style.display = tab === "christmas" ? "flex" : "none";
      }
    };
    setTab("connect");

    drawer.querySelectorAll(".wippix-connect-tab").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.tab));
    });
    document.getElementById("wippixConnectClose")?.addEventListener("click", () => {
      drawer.classList.remove("open");
    });
    document.getElementById("wippixPairBtn")?.addEventListener("click", () => {
      const inp = document.getElementById("wippixPairInput");
      const next = (inp?.value || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12);
      if (next) {
        activeCode = next;
        localStorage.setItem(LS_CODE, activeCode);
        localStorage.setItem(LS_LAST_TS, "0");
        if (inp) inp.value = activeCode;
        updateStatus(`Paired · ${activeCode}`);
        showToast(`🔗 Paired Wippix Connect room ${activeCode}`);
        pollConnectMessages();
      }
    });
    document.getElementById("wippixPingPhoneBtn")?.addEventListener("click", () => {
      sendConnectMessage("🔔 Ping from Wippix Desktop!", "ping");
      window.playWippixSound?.("ping");
    });
    document.getElementById("wippixSendClipBtn")?.addEventListener("click", async () => {
      try {
        const host = window.chrome?.webview?.hostObjects?.wippixSystem;
        let text = "";
        if (host && typeof host.GetClipboardText === "function") {
          text = String(await host.GetClipboardText() || "").trim();
        } else if (navigator.clipboard?.readText) {
          text = String(await navigator.clipboard.readText() || "").trim();
        }
        if (!text) {
          showToast("📋 Clipboard is empty");
          return;
        }
        await sendConnectMessage(`[CLIPBOARD] ${text.slice(0, 800)}`, "clipboard");
        window.playWippixSound?.("pop");
        showToast("📋 Sent Windows clipboard to Wippix Launcher");
      } catch {
        showToast("📋 Could not read clipboard");
      }
    });
    document.getElementById("wippixHolidayGreetBtn")?.addEventListener("click", () => {
      sendConnectMessage("🎄 Merry Christmas from Wippix Desktop!", "chat");
    });
    document.getElementById("wippixChatForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("wippixChatInput");
      if (inp && inp.value.trim()) {
        sendConnectMessage(inp.value);
        inp.value = "";
      }
    });
    document.getElementById("wippixSnowToggle")?.addEventListener("change", (e) => {
      snowEnabled = Boolean(e.target.checked);
      localStorage.setItem(LS_SNOW, snowEnabled ? "1" : "0");
      applyChristmasClasses();
    });
    document.getElementById("wippixLightsToggle")?.addEventListener("change", (e) => {
      lightsEnabled = Boolean(e.target.checked);
      localStorage.setItem(LS_LIGHTS, lightsEnabled ? "1" : "0");
      applyChristmasClasses();
    });
    document.getElementById("wippixApplyXmasWallpaperBtn")?.addEventListener("click", () => {
      applyChristmasAuroraWallpaper();
    });

    window.openWippixConnectDrawer = (tab = "connect") => {
      setTab(tab);
      drawer.classList.toggle("open");
      if (drawer.classList.contains("open")) {
        renderChat();
        pollConnectMessages();
      }
    };
    renderChat();
  }

  function injectMenubarButtons() {
    const rightCluster = document.querySelector(".tahoe-top-right") || document.querySelector(".top-right-cluster");
    if (!rightCluster || document.getElementById("wippixMenubarConnectBtn")) return;

    const snowBtn = document.createElement("button");
    snowBtn.id = "wippixMenubarSnowBtn";
    snowBtn.type = "button";
    snowBtn.className = "tahoe-menubar-btn wippix-menubar-pill-btn";
    snowBtn.title = "Christmas Edition";
    snowBtn.textContent = "❄️";
    snowBtn.addEventListener("click", () => window.openWippixConnectDrawer?.("christmas"));

    const connectBtn = document.createElement("button");
    connectBtn.id = "wippixMenubarConnectBtn";
    connectBtn.type = "button";
    connectBtn.className = "tahoe-menubar-btn wippix-menubar-pill-btn";
    connectBtn.title = "Wippix Connect (Phone ↔ Desktop)";
    connectBtn.textContent = "📱 Connect";
    connectBtn.addEventListener("click", () => window.openWippixConnectDrawer?.("connect"));

    const anchor = rightCluster.firstElementChild;
    rightCluster.insertBefore(connectBtn, anchor);
    rightCluster.insertBefore(snowBtn, connectBtn);
  }

  function attachSantaHatToSettingsLogo() {
    const targets = document.querySelectorAll(
      ".experience-settings-brand, .settings-brand-mark, .settings-header-logo, .experience-sidebar-brand, .settings-panel .comet-mark"
    );
    const hatSvg = `<svg class="wippix-santa-hat-badge" viewBox="0 0 64 56" aria-hidden="true">
      <path d="M12 42 C16 18, 36 8, 54 14 C46 22, 42 30, 44 42 Z" fill="#e11d48" stroke="#9f1239" stroke-width="2"/>
      <rect x="7" y="38" width="42" height="11" rx="5.5" fill="#ffffff"/>
      <circle cx="55" cy="14" r="6.5" fill="#ffffff"/>
    </svg>`;
    targets.forEach((el) => {
      if (el.querySelector(".wippix-santa-hat-badge")) return;
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      el.insertAdjacentHTML("beforeend", hatSvg);
    });
  }

  window.applyWippixChristmasSettings = (snow, lights, applyWallpaper = false) => {
    snowEnabled = Boolean(snow);
    lightsEnabled = Boolean(lights);
    localStorage.setItem(LS_SNOW, snowEnabled ? "1" : "0");
    localStorage.setItem(LS_LIGHTS, lightsEnabled ? "1" : "0");
    const snowToggle = document.getElementById("wippixSnowToggle");
    const lightsToggle = document.getElementById("wippixLightsToggle");
    if (snowToggle) snowToggle.checked = snowEnabled;
    if (lightsToggle) lightsToggle.checked = lightsEnabled;
    applyChristmasClasses();
    if (applyWallpaper) applyChristmasAuroraWallpaper();
  };

  function boot() {
    initSnowCanvas();
    initHolidayLights();
    buildDrawer();
    injectMenubarButtons();
    attachSantaHatToSettingsLogo();
    setTimeout(attachSantaHatToSettingsLogo, 1200);
    setTimeout(attachSantaHatToSettingsLogo, 3000);
    applyChristmasClasses();
    pollConnectMessages();
    setInterval(pollConnectMessages, 4000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
