/* ==========================================================================
   script.js — SkyBound Soft Glass Engine (Open-Meteo Weather + AQI + Moon)
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. SAFE STORAGE & CONFIGURATION
     ------------------------------------------------------------------------ */
  const KEYS = {
    unit: "skybound_v3_unit",
    city: "skybound_v3_city",
    theme: "skybound_v3_theme",
    layout: "skybound_v3_layout",
    multiView: "skybound_v3_multiday_view",
    lastTheme: "skybound_v3_last_theme",
    cache: "skybound_v3_cache"
  };

  const LEGACY_KEYS = {
    unit: "skybound_v2_unit",
    city: "skybound_v2_city",
    theme: "skybound_v2_theme",
    layout: "skybound_v2_layout"
  };

  const THEMES = ["auto", "night", "warm", "icy-day", "rain"];
  const THEME_LABELS = {
    auto: "Auto",
    night: "Night",
    warm: "Warm",
    "icy-day": "Icy Day",
    rain: "Rain"
  };
  const THEME_META_COLORS = {
    night: "#071124",
    warm: "#f5ddd2",
    "icy-day": "#d2ebfc",
    rain: "#cbd5e1",
    christmas: "#05120f"
  };

  const LAYOUT_MODES = ["auto", "desktop", "mobile"];
  const AUTO_REFRESH_MS = 20 * 60 * 1000;
  const DEFAULT_CITY = {
    name: "New Delhi",
    country: "India",
    latitude: 28.6139,
    longitude: 77.2090
  };

  const NORTH_POLE_PLACE = {
    name: "North Pole",
    admin1: "Santa's Workshop · Rovaniemi",
    country: "Arctic Circle",
    latitude: 66.5039,
    longitude: 25.7294,
    isNorthPole: true
  };

  const NORTH_POLE_QUERY_RE = /^(north\s*pole|santa(\s*claus)?)/i;
  const FESTIVE_STAR_SVG = '<svg class="festive-star" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1l1.8 4.6L14.5 7.4 9.8 9.2 8 14 6.2 9.2 1.5 7.4 6.2 5.6Z"/></svg>';

  function safeGet(key, fallbackKey) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) return val;
      if (fallbackKey) return localStorage.getItem(fallbackKey);
    } catch (_) {}
    return null;
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }

  function loadCity() {
    try {
      const raw = safeGet(KEYS.city, LEGACY_KEYS.city);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number" &&
        Number.isFinite(parsed.latitude) &&
        Number.isFinite(parsed.longitude)
      ) {
        return {
          name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : "Saved Location",
          country: typeof parsed.country === "string" ? parsed.country.trim() : "",
          latitude: parsed.latitude,
          longitude: parsed.longitude
        };
      }
    } catch (_) {}
    return null;
  }

  function loadCacheForCity(city) {
    try {
      const raw = safeGet(KEYS.cache);
      if (!raw || !city) return null;
      const cached = JSON.parse(raw);
      if (
        cached &&
        cached.city &&
        Math.abs(cached.city.latitude - city.latitude) < 0.01 &&
        Math.abs(cached.city.longitude - city.longitude) < 0.01 &&
        cached.data &&
        cached.data.current
      ) {
        return cached;
      }
    } catch (_) {}
    return null;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isFiniteNum(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function toNum(v, fallback = null) {
    if (v === null || v === undefined || typeof v === "boolean") return fallback;
    if (typeof v === "string" && v.trim() === "") return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  /* ------------------------------------------------------------------------
     2. STATE
     ------------------------------------------------------------------------ */
  const storedUnit = safeGet(KEYS.unit, LEGACY_KEYS.unit);
  const storedTheme = safeGet(KEYS.theme, LEGACY_KEYS.theme);
  const storedLayout = safeGet(KEYS.layout, LEGACY_KEYS.layout);
  const storedMultiView = safeGet(KEYS.multiView);

  const state = {
    unit: storedUnit === "fahrenheit" ? "fahrenheit" : "celsius",
    city: loadCity() || { ...DEFAULT_CITY },
    data: null,
    aqi: null,
    fetchedAt: null,
    cacheStatus: "live",
    multiView: storedMultiView === "list" ? "list" : "line",
    showAllDays: false,
    showMultiDetails: false,
    showPollutants: false,
    themeMode: THEMES.includes(storedTheme) ? storedTheme : "auto",
    layoutMode: LAYOUT_MODES.includes(storedLayout) ? storedLayout : "auto",
    detectedDevice: "mobile",
    weatherAbort: null,
    searchAbort: null,
    gpsAbort: null,
    weatherReqSeq: 0,
    gpsReqSeq: 0,
    weatherBusy: false,
    gpsBusy: false,
    searchActiveIdx: -1,
    searchItems: [],
    christmasActive: false,
    snowRafId: null,
    snowLastTs: 0,
    snowSprites: null,
    snowFlakes: [],
    snowGust: 0,
    moonRadarOpen: false,
    keyBuffer: "",
    audioCtx: null,
    jingleBusyUntil: 0,
    toastTimer: null
  };

  /* ------------------------------------------------------------------------
     3. DOM REFERENCES
     ------------------------------------------------------------------------ */
  const el = (id) => document.getElementById(id);

  const toastEl = el("toast");
  const toastTextEl = el("toast-text");
  const refreshBtn = el("refresh-btn");
  const cityBtn = el("city-btn");
  const searchPopover = el("search-popover");
  const searchInput = el("search-input");
  const searchResults = el("search-results");
  const infoBtn = el("info-btn");
  const aboutOverlay = el("about-overlay");
  const aboutCloseBtn = el("about-close-btn");
  const aboutAvatarImg = el("about-avatar-img");
  const hourlyScrollEl = el("hourly-scroll");
  const multidayChartScrollEl = el("multiday-chart-scroll");
  const snowCanvas = el("snow-canvas");
  const sleighEl = el("sleigh-flyby");
  const moonStageEl = el("moon-stage");
  const moonSleighPassEl = el("moon-sleigh-pass");
  const moonRadarEl = el("moon-radar");

  /* ------------------------------------------------------------------------
     4. TOAST & SPINNER HELPERS
     ------------------------------------------------------------------------ */
  function showToast(message) {
    if (!toastEl || !toastTextEl || !message) return;
    toastTextEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function syncBusy() {
    if (!refreshBtn) return;
    const busy = state.weatherBusy || state.gpsBusy;
    refreshBtn.classList.toggle("spinning", busy);
    refreshBtn.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function cancelPendingGps() {
    state.gpsReqSeq += 1;
    if (state.gpsAbort) {
      state.gpsAbort.abort();
      state.gpsAbort = null;
    }
    if (state.gpsBusy) {
      state.gpsBusy = false;
      syncBusy();
    }
  }

  /* ------------------------------------------------------------------------
     4B. HIDDEN CHRISTMAS EASTER EGG ENGINE (OFF UNTIL DISCOVERED)
     ------------------------------------------------------------------------ */
  const reducedMotionMql = window.matchMedia("(prefers-reduced-motion: reduce)");

  function getAudioCtx() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!state.audioCtx) state.audioCtx = new Ctx();
      if (state.audioCtx.state === "suspended") state.audioCtx.resume();
      return state.audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playCrystalTone(ctx, freq, startOffset, duration, gainPeak = 0.038) {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const oscOver = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    oscOver.type = "triangle";
    oscOver.frequency.setValueAtTime(freq * 2, t0);
    overGain.gain.setValueAtTime(0.16, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    oscOver.connect(overGain);
    overGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t0);
    oscOver.start(t0);
    osc.stop(t0 + duration + 0.02);
    oscOver.stop(t0 + duration + 0.02);
  }

  function playSleighChime() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      playCrystalTone(ctx, 1046.5, 0.0, 0.36, 0.032);
      playCrystalTone(ctx, 1318.5, 0.07, 0.42, 0.032);
      playCrystalTone(ctx, 1568.0, 0.14, 0.50, 0.036);
    } catch (_) {}
  }

  function playJingleBells() {
    const nowMs = Date.now();
    if (nowMs < state.jingleBusyUntil) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    state.jingleBusyUntil = nowMs + 3400;
    try {
      const notes = [
        [659.25, 0.00, 0.22], [659.25, 0.24, 0.22], [659.25, 0.48, 0.44],
        [659.25, 0.96, 0.22], [659.25, 1.20, 0.22], [659.25, 1.44, 0.44],
        [659.25, 1.92, 0.22], [783.99, 2.16, 0.22], [523.25, 2.40, 0.30],
        [587.33, 2.72, 0.16], [659.25, 2.90, 0.65]
      ];
      notes.forEach(([freq, offset, dur]) => playCrystalTone(ctx, freq, offset, dur, 0.042));
    } catch (_) {}
  }

  function getSnowSprites() {
    if (state.snowSprites) return state.snowSprites;

    const orb = document.createElement("canvas");
    orb.width = 24;
    orb.height = 24;
    const octx = orb.getContext("2d");
    if (octx) {
      const g = octx.createRadialGradient(12, 12, 1, 12, 12, 11);
      g.addColorStop(0, "rgba(255, 252, 244, 1)");
      g.addColorStop(0.55, "rgba(255, 250, 238, 0.6)");
      g.addColorStop(1, "rgba(255, 250, 238, 0)");
      octx.fillStyle = g;
      octx.fillRect(0, 0, 24, 24);
    }

    const crystal = document.createElement("canvas");
    crystal.width = 24;
    crystal.height = 24;
    const cctx = crystal.getContext("2d");
    if (cctx) {
      cctx.translate(12, 12);
      cctx.strokeStyle = "rgba(255, 252, 244, 0.95)";
      cctx.lineWidth = 1.4;
      cctx.lineCap = "round";
      for (let k = 0; k < 3; k++) {
        cctx.rotate(Math.PI / 3);
        cctx.beginPath();
        cctx.moveTo(-8, 0);
        cctx.lineTo(8, 0);
        cctx.stroke();
      }
    }

    state.snowSprites = { orb, crystal };
    return state.snowSprites;
  }

  function resizeSnowCanvas() {
    if (!snowCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    snowCanvas.width = Math.floor(window.innerWidth * dpr);
    snowCanvas.height = Math.floor(window.innerHeight * dpr);
    const ctx = snowCanvas.getContext("2d");
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedSnowflakes() {
    const count = state.detectedDevice === "desktop" ? 44 : 26;
    const w = window.innerWidth;
    const h = window.innerHeight;
    state.snowFlakes = Array.from({ length: count }, () => {
      const depth = 0.45 + Math.random() * 0.85;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        depth,
        size: (5 + Math.random() * 6.5) * depth,
        vy: (24 + Math.random() * 44) * depth,
        vx: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        crystal: depth > 1.02 && Math.random() < 0.35,
        alpha: 0.28 + Math.random() * 0.52
      };
    });
  }

  function stopSnow() {
    if (state.snowRafId !== null) {
      cancelAnimationFrame(state.snowRafId);
      state.snowRafId = null;
    }
    state.snowLastTs = 0;
    if (snowCanvas) {
      const ctx = snowCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);
    }
  }

  function startSnow() {
    const modalOpen = aboutOverlay && aboutOverlay.classList.contains("open");
    if (!snowCanvas || !state.christmasActive || reducedMotionMql.matches || document.visibilityState !== "visible" || modalOpen) {
      stopSnow();
      return;
    }
    resizeSnowCanvas();
    if (!state.snowFlakes.length) seedSnowflakes();
    if (state.snowRafId !== null) return;

    const ctx = snowCanvas.getContext("2d");
    if (!ctx) return;
    const sprites = getSnowSprites();
    state.snowLastTs = performance.now();

    const tick = (now) => {
      const isModal = aboutOverlay && aboutOverlay.classList.contains("open");
      if (!state.christmasActive || document.visibilityState !== "visible" || reducedMotionMql.matches || isModal) {
        state.snowRafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - state.snowLastTs) / 1000));
      state.snowLastTs = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const cur = state.data && state.data.current;
      const windKmh = cur ? toNum(cur.wind_speed_10m, 6) : 6;
      const windDeg = cur ? toNum(cur.wind_direction_10m, 270) : 270;
      const windPush = clamp((windKmh / 24) * -Math.sin(windDeg * RAD), -1.8, 1.8) * 34;

      if (state.snowGust > 1) state.snowGust *= Math.pow(0.18, dt);
      else state.snowGust = 0;

      for (let i = 0; i < state.snowFlakes.length; i++) {
        const f = state.snowFlakes[i];
        f.phase += dt * 1.1;
        f.y += (f.vy + state.snowGust * 0.35 * f.depth) * dt;
        f.x += ((f.vx + windPush + state.snowGust) * f.depth + Math.sin(f.phase) * 16) * dt;

        if (f.y > h + 14) {
          f.y = -14;
          f.x = Math.random() * w;
        }
        if (f.x < -14) f.x = w + 14;
        else if (f.x > w + 14) f.x = -14;

        ctx.globalAlpha = f.alpha;
        const img = f.crystal ? sprites.crystal : sprites.orb;
        const half = f.size * 0.5;
        ctx.drawImage(img, (f.x - half) | 0, (f.y - half) | 0, f.size, f.size);
      }
      ctx.globalAlpha = 1;
      state.snowRafId = requestAnimationFrame(tick);
    };

    state.snowRafId = requestAnimationFrame(tick);
  }

  function pulseElement(node) {
    if (!node || reducedMotionMql.matches) return;
    node.classList.add("tap-pop");
    setTimeout(() => node.classList.remove("tap-pop"), 150);
  }

  function triggerSleighFlyby() {
    if (!sleighEl || reducedMotionMql.matches) return;
    sleighEl.classList.remove("active");
    void sleighEl.offsetWidth;
    sleighEl.classList.add("active");
  }

  function triggerLunarSleighPass() {
    if (moonStageEl) {
      moonStageEl.classList.add("sleigh-lit");
      setTimeout(() => moonStageEl.classList.remove("sleigh-lit"), 2500);
    }
    if (!moonSleighPassEl || reducedMotionMql.matches) return;
    moonSleighPassEl.classList.remove("active");
    void moonSleighPassEl.offsetWidth;
    moonSleighPassEl.classList.add("active");
  }

  if (sleighEl) {
    sleighEl.addEventListener("animationend", () => sleighEl.classList.remove("active"));
  }
  if (moonSleighPassEl) {
    moonSleighPassEl.addEventListener("animationend", () => moonSleighPassEl.classList.remove("active"));
  }

  function setChristmasSecret(active, toastMessage = "") {
    state.christmasActive = Boolean(active);
    const cur = state.data && state.data.current;
    applyTheme(cur ? cur.weather_code : 1, cur ? cur.is_day : 1, cur ? toNum(cur.temperature_2m, null) : null);
    if (state.data) renderMultiday(state.data, false);
    if (state.christmasActive) {
      state.snowGust = 200;
      playSleighChime();
      triggerSleighFlyby();
    }
    if (toastMessage) showToast(toastMessage);
  }

  function renderMoonRadar() {
    if (!moonRadarEl) return;
    if (!state.moonRadarOpen) {
      moonRadarEl.classList.add("is-hidden");
      return;
    }

    const cur = state.data && state.data.current;
    const dateIso = cur && typeof cur.time === "string" && cur.time.includes("T")
      ? cur.time.split("T")[0]
      : new Date().toISOString().slice(0, 10);
    const [yy, mo, dd] = dateIso.split("-").map(Number);
    const todayUtc = Date.UTC(yy, mo - 1, dd);
    let xmasUtc = Date.UTC(yy, 11, 25);
    if (todayUtc > xmasUtc) xmasUtc = Date.UTC(yy + 1, 11, 25);
    const daysLeft = Math.round((xmasUtc - todayUtc) / DAY_MS);

    const clouds = cur ? Math.round(toNum(cur.cloud_cover, 0)) : 0;
    const windKmh = cur ? toNum(cur.wind_speed_10m, 0) : 0;
    const windStr = state.unit === "fahrenheit"
      ? `${Math.round(windKmh * 0.621371)} mph`
      : `${Math.round(windKmh)} km/h`;

    const corridor = windKmh >= 35
      ? "Crosswinds · Rudolph lead"
      : clouds >= 70
      ? "Cloudy · Red beacon lit"
      : "Clear flight path";

    el("radar-countdown").textContent = daysLeft === 0
      ? "Merry Christmas · Sleigh live"
      : daysLeft === 1
      ? "Christmas Eve · Sleigh in 1d"
      : `Sleigh radar · ${daysLeft}d to Christmas`;
    el("radar-corridor").textContent = corridor;
    el("radar-telemetry").textContent = `Wind ${windStr} · Clouds ${clouds}%`;
    moonRadarEl.classList.remove("is-hidden");
  }

  /* ------------------------------------------------------------------------
     5. AUTO DESKTOP DETECTION
     ------------------------------------------------------------------------ */
  const finePointerMql = window.matchMedia("(pointer: fine) and (hover: hover)");

  function computeAutoDevice() {
    const w = window.innerWidth;
    if (w >= 900) return "desktop";
    if (w >= 768 && finePointerMql.matches) return "desktop";
    return "mobile";
  }

  function applyLayoutMode() {
    const resolved = state.layoutMode === "auto" ? computeAutoDevice() : state.layoutMode;
    const prev = state.detectedDevice;
    state.detectedDevice = resolved;

    document.documentElement.setAttribute("data-device", resolved);

    const layoutBtn = el("layout-btn");
    if (layoutBtn) {
      const cap = resolved.charAt(0).toUpperCase() + resolved.slice(1);
      layoutBtn.textContent = state.layoutMode === "auto" ? `View: Auto (${cap})` : `View: ${cap}`;
    }

    if (prev !== resolved) {
      if (state.data) {
        renderHourly(state.data, false);
        renderMultiday(state.data, false);
      } else {
        syncMultidayModeUI();
      }
    }
  }

  /* ------------------------------------------------------------------------
     6. WEATHER METADATA & SVG ICONS
     ------------------------------------------------------------------------ */
  function getWeatherMeta(code, isDay = 1) {
    const day = isDay !== 0;
    if (code === 0) return { label: day ? "Clear" : "Clear night", short: "Clear", kind: day ? "sun" : "moon" };
    if (code === 1) return { label: day ? "Mostly clear" : "Fair night", short: "Fair", kind: day ? "fair" : "cloudy-night" };
    if (code === 2) return { label: "Partly cloudy", short: "Fair", kind: day ? "fair" : "cloudy-night" };
    if (code === 3) return { label: "Overcast", short: "Cloudy", kind: "cloud" };
    if (code === 45 || code === 48) return { label: "Fog", short: "Fog", kind: "fog" };
    if (code >= 51 && code <= 57) return { label: "Drizzle", short: "Drizzle", kind: "rain" };
    if (code >= 61 && code <= 67) return { label: "Rain", short: "Rain", kind: "rain" };
    if (code >= 71 && code <= 77) return { label: "Snow", short: "Snow", kind: "snow" };
    if (code >= 80 && code <= 82) return { label: "Showers", short: "Showers", kind: "rain" };
    if (code >= 85 && code <= 86) return { label: "Snow showers", short: "Snow", kind: "snow" };
    if (code >= 95) return { label: "Thunderstorm", short: "Storm", kind: "storm" };
    return { label: "Partly cloudy", short: "Fair", kind: day ? "fair" : "cloudy-night" };
  }

  function renderHeroIllustration(kind) {
    const defs = `
      <defs>
        <radialGradient id="heroSunGrad" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="#ffd43b"/>
          <stop offset="55%" stop-color="#f59f00"/>
          <stop offset="100%" stop-color="#e67700"/>
        </radialGradient>
        <linearGradient id="heroMoonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="100%" stop-color="#eab308"/>
        </linearGradient>
        <linearGradient id="heroCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="65%" stop-color="#eef2f6"/>
          <stop offset="100%" stop-color="#cbd5e1"/>
        </linearGradient>
        <linearGradient id="heroStormCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#cbd5e1"/>
          <stop offset="60%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>`;

    const sunShape = `<path d="M100,22 C110,22 117,29 126,29 C136,29 144,37 144,47 C144,56 151,63 151,73 C151,83 144,90 144,99 C144,109 136,117 126,117 C117,117 110,124 100,124 C90,124 83,117 74,117 C64,117 56,109 56,99 C56,90 49,83 49,73 C49,63 56,56 56,47 C56,37 64,29 74,29 C83,29 90,22 100,22 Z" transform="translate(-12, 10) scale(1.12)" fill="url(#heroSunGrad)"/>`;
    const cloudLight = `<g transform="translate(8, 12)"><path d="M84,132 L134,132 C146,132 156,122 156,110 C156,99 148,90 137,89 C135,74 122,63 106,63 C91,63 79,73 76,87 C67,88 60,96 60,106 C60,120 71,132 84,132 Z" fill="url(#heroCloudGrad)"/><circle cx="110" cy="88" r="24" fill="#ffffff" fill-opacity="0.46"/></g>`;
    const cloudDark = `<g transform="translate(-8, -4) scale(1.12)"><path d="M74,126 L136,126 C149,126 160,115 160,102 C160,90 151,80 139,79 C137,63 123,51 106,51 C90,51 77,62 74,77 C64,78 56,87 56,98 C56,113 64,126 74,126 Z" fill="url(#heroStormCloudGrad)"/><circle cx="108" cy="78" r="22" fill="#e2e8f0" fill-opacity="0.3"/></g>`;

    let inner = `${sunShape}${cloudLight}`;
    if (kind === "sun") inner = `<g transform="translate(12, 8)">${sunShape}</g>`;
    else if (kind === "moon") inner = `<path d="M126,124 A48,48 0 0,1 78,76 A48,48 0 0,1 85,50 A50,50 0 1,0 148,116 A47,47 0 0,1 126,124 Z" fill="url(#heroMoonGrad)"/><circle cx="136" cy="54" r="3" fill="#fef08a" fill-opacity="0.8"/><circle cx="152" cy="72" r="2" fill="#fef08a" fill-opacity="0.6"/>`;
    else if (kind === "cloudy-night") inner = `<path d="M112,102 A42,42 0 0,1 70,60 A42,42 0 0,1 76,38 A44,44 0 1,0 132,96 A41,41 0 0,1 112,102 Z" fill="url(#heroMoonGrad)"/>${cloudLight}`;
    else if (kind === "rain") inner = `${cloudDark}<g stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round"><line x1="80" y1="144" x2="74" y2="162"/><line x1="104" y1="144" x2="98" y2="166"/><line x1="128" y1="144" x2="122" y2="162"/></g>`;
    else if (kind === "storm") inner = `${cloudDark}<g stroke="#38bdf8" stroke-width="4" stroke-linecap="round"><line x1="76" y1="144" x2="70" y2="162"/><line x1="130" y1="144" x2="124" y2="162"/></g><polygon points="108,126 93,149 105,149 98,172 122,144 109,144" fill="#facc15"/>`;
    else if (kind === "snow") inner = `${cloudLight}<g fill="#e0f2fe" stroke="#38bdf8" stroke-width="1.2"><circle cx="84" cy="154" r="4.5"/><circle cx="106" cy="162" r="5"/><circle cx="128" cy="153" r="4.5"/><circle cx="95" cy="146" r="3"/><circle cx="118" cy="146" r="3"/></g>`;
    else if (kind === "fog") inner = `<g transform="translate(-8, -18)">${cloudLight}</g><g stroke="#94a3b8" stroke-width="5" stroke-linecap="round" stroke-opacity="0.78"><line x1="56" y1="138" x2="148" y2="138"/><line x1="68" y1="152" x2="138" y2="152"/><line x1="80" y1="166" x2="126" y2="166"/></g>`;
    else if (kind === "cloud") inner = `<g transform="translate(-24, -14) scale(1.02)" opacity="0.68">${cloudDark}</g>${cloudLight}`;

    return `<svg class="hero-emblem-svg" viewBox="0 0 200 180">${defs}${inner}</svg>`;
  }

  let iconSeq = 0;
  function renderMiniIcon(kind) {
    const uid = `m${++iconSeq}`;
    if (kind === "sun") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><defs><radialGradient id="ms_${uid}" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#ea580c"/></radialGradient></defs><circle cx="18" cy="18" r="9.5" fill="url(#ms_${uid})"/></svg>`;
    }
    if (kind === "moon") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M23,23 A9,9 0 0,1 14,14 A9,9 0 0,1 15.5,9 A9.5,9.5 0 1,0 27,21.5 A9,9 0 0,1 23,23 Z" fill="#facc15"/></svg>`;
    }
    if (kind === "cloudy-night") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M19,17 A7,7 0 0,1 12,10 A7,7 0 0,1 13.2,6.5 A7.5,7.5 0 1,0 22,16 A7,7 0 0,1 19,17 Z" fill="#facc15"/><path d="M13,27 L26,27 C28.8,27 31,24.8 31,22 C31,19.5 29.2,17.5 26.8,17.2 C26.2,13.8 23.2,11.2 19.6,11.2 C16.2,11.2 13.4,13.5 12.7,16.7 C10.6,17 9,18.8 9,21 C9,24.3 10.8,27 13,27 Z" fill="#e2e8f0"/></svg>`;
    }
    if (kind === "cloud") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><defs><linearGradient id="mc_${uid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient></defs><path d="M11,26 L25,26 C28.3,26 31,23.3 31,20 C31,17 28.8,14.5 26,14.2 C25.4,10.2 22,7 17.8,7 C13.8,7 10.5,9.8 9.7,13.6 C7.1,14 5,16.2 5,19 C5,22.9 7.7,26 11,26 Z" fill="url(#mc_${uid})"/></svg>`;
    }
    if (kind === "fog") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M11,21 L25,21 C27.8,21 30,18.8 30,16 C30,13.5 28.2,11.4 25.7,11.1 C25.1,7.8 22.1,5.3 18.4,5.3 C14.9,5.3 12,7.7 11.3,10.9 C9,11.2 7.2,13.1 7.2,15.5 C7.2,18.6 8.8,21 11,21 Z" fill="#cbd5e1"/><line x1="9" y1="25.5" x2="27" y2="25.5" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/><line x1="12" y1="29.5" x2="24" y2="29.5" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/></svg>`;
    }
    if (kind === "rain") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M11,23 L25,23 C28,23 30.5,20.5 30.5,17.5 C30.5,14.8 28.5,12.5 25.8,12.2 C25.2,8.5 22,5.5 18,5.5 C14.2,5.5 11,8 10.2,11.5 C7.8,11.9 6,14 6,16.5 C6,20.1 8.2,23 11,23 Z" fill="#cbd5e1"/><line x1="13" y1="26" x2="11.5" y2="30" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/><line x1="18.5" y1="26" x2="17" y2="30" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/><line x1="24" y1="26" x2="22.5" y2="30" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/></svg>`;
    }
    if (kind === "storm") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M11,22 L25,22 C28,22 30.5,19.5 30.5,16.5 C30.5,13.8 28.5,11.5 25.8,11.2 C25.2,7.5 22,4.5 18,4.5 C14.2,4.5 11,7 10.2,10.5 C7.8,10.9 6,13 6,15.5 C6,19.1 8.2,22 11,22 Z" fill="#94a3b8"/><polygon points="19,21 15,27 18.2,27 16.8,32.5 22.5,25.5 19.2,25.5" fill="#facc15"/></svg>`;
    }
    if (kind === "snow") {
      return `<svg width="26" height="26" viewBox="0 0 36 36"><path d="M11,23 L25,23 C28,23 30.5,20.5 30.5,17.5 C30.5,14.8 28.5,12.5 25.8,12.2 C25.2,8.5 22,5.5 18,5.5 C14.2,5.5 11,8 10.2,11.5 C7.8,11.9 6,14 6,16.5 C6,20.1 8.2,23 11,23 Z" fill="#cbd5e1"/><circle cx="13" cy="28" r="1.8" fill="#38bdf8"/><circle cx="18.5" cy="30" r="1.8" fill="#38bdf8"/><circle cx="24" cy="28" r="1.8" fill="#38bdf8"/></svg>`;
    }
    return `<svg width="26" height="26" viewBox="0 0 36 36"><circle cx="14" cy="14" r="7.5" fill="#f59f00"/><path d="M13,26 L26,26 C28.8,26 31,23.8 31,21 C31,18.5 29.2,16.5 26.8,16.2 C26.2,12.8 23.2,10.2 19.6,10.2 C16.2,10.2 13.4,12.5 12.7,15.7 C10.6,16 9,17.8 9,20 C9,23.3 10.8,26 13,26 Z" fill="#f1f5f9"/></svg>`;
  }

  /* ------------------------------------------------------------------------
     7. FORMATTING HELPERS
     ------------------------------------------------------------------------ */
  function convertTemp(c) {
    if (!isFiniteNum(c)) return null;
    return state.unit === "fahrenheit" ? (c * 9) / 5 + 32 : c;
  }

  function fmtTemp(c, withUnit = false) {
    const val = convertTemp(c);
    if (!isFiniteNum(val)) return "--°";
    const r = Math.round(val);
    return withUnit ? `${r}°${state.unit === "fahrenheit" ? "F" : "C"}` : `${r}°`;
  }

  function fmtClock12(hhmm) {
    if (!hhmm || !hhmm.includes(":")) return "--:--";
    const [hRaw, mRaw] = hhmm.split(":").map(Number);
    if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return "--:--";
    const ampm = hRaw < 12 ? "AM" : "PM";
    const h12 = hRaw % 12 || 12;
    return `${h12}:${String(mRaw).padStart(2, "0")} ${ampm}`;
  }

  function fmtHourShort(hhmm) {
    if (!hhmm || !hhmm.includes(":")) return "--";
    const hRaw = Number(hhmm.split(":")[0]);
    if (!Number.isFinite(hRaw)) return "--";
    const ampm = hRaw < 12 ? "AM" : "PM";
    const h12 = hRaw % 12 || 12;
    return `${h12}:00 ${ampm}`;
  }

  function degToCompass(deg) {
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    const norm = ((Number(deg) || 0) % 360 + 360) % 360;
    return dirs[Math.round(norm / 22.5) % 16];
  }

  function parseLocalIsoMs(iso) {
    if (typeof iso !== "string" || !iso.includes("T")) return null;
    const [dPart, tPart] = iso.split("T");
    if (!dPart.includes("-") || !tPart.includes(":")) return null;
    const [yy, mo, dd] = dPart.split("-").map(Number);
    const [hh, mm] = tPart.split(":").map(Number);
    if (!Number.isFinite(yy) || !Number.isFinite(mo) || !Number.isFinite(dd) || !Number.isFinite(hh) || !Number.isFinite(mm)) {
      return null;
    }
    return Date.UTC(yy, mo - 1, dd, hh, mm);
  }

  function getNowIndex(hourly, currentTime) {
    if (!hourly || !Array.isArray(hourly.time) || !hourly.time.length || !currentTime) return 0;
    const prefix = currentTime.slice(0, 13);
    const found = hourly.time.findIndex((t) => typeof t === "string" && t.startsWith(prefix));
    return found !== -1 ? found : 0;
  }

  /* ------------------------------------------------------------------------
     8. ASTRONOMICAL MOON PHASE & MOONRISE / MOONSET (TZ-AWARE)
     ------------------------------------------------------------------------ */
  const RAD = Math.PI / 180;
  const DAY_MS = 86400000;
  const J1970 = 2440588;
  const J2000 = 2451545;
  const OBLIQ = RAD * 23.4397;

  function toDays(unixMs) {
    return unixMs / DAY_MS - 0.5 + J1970 - J2000;
  }

  function rightAscension(l, b) {
    return Math.atan2(Math.sin(l) * Math.cos(OBLIQ) - Math.tan(b) * Math.sin(OBLIQ), Math.cos(l));
  }

  function declination(l, b) {
    return Math.asin(Math.sin(b) * Math.cos(OBLIQ) + Math.cos(b) * Math.sin(OBLIQ) * Math.sin(l));
  }

  function siderealTime(d, lw) {
    return RAD * (280.16 + 360.9856235 * d) - lw;
  }

  function celAltitude(H, phi, dec) {
    return Math.asin(clamp(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H), -1, 1));
  }

  function sunCoords(d) {
    const M = RAD * (357.5291 + 0.98560028 * d);
    const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const L = M + C + RAD * 102.9372 + Math.PI;
    return { dec: declination(L, 0), ra: rightAscension(L, 0) };
  }

  function moonCoords(d) {
    const L = RAD * (218.316 + 13.176396 * d);
    const M = RAD * (134.963 + 13.064993 * d);
    const F = RAD * (93.272 + 13.229350 * d);
    const l = L + RAD * 6.289 * Math.sin(M);
    const b = RAD * 5.128 * Math.sin(F);
    const dist = 385001 - 20905 * Math.cos(M);
    return { dec: declination(l, b), ra: rightAscension(l, b), dist };
  }

  function getMoonIllumination(unixMs) {
    const d = toDays(unixMs);
    const s = sunCoords(d);
    const m = moonCoords(d);
    const sdist = 149598000;
    const phi = Math.acos(clamp(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra), -1, 1));
    const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
    const angle = Math.atan2(
      Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
    );
    const fraction = (1 + Math.cos(inc)) / 2;
    const phase = 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI;
    return { fraction, phase };
  }

  function getMoonPhaseName(phase) {
    if (phase < 0.03 || phase > 0.97) return "New moon";
    if (phase < 0.22) return "Waxing crescent";
    if (phase < 0.28) return "First quarter";
    if (phase < 0.47) return "Waxing gibbous";
    if (phase < 0.53) return "Full moon";
    if (phase < 0.72) return "Waning gibbous";
    if (phase < 0.78) return "Last quarter";
    return "Waning crescent";
  }

  function getMoonTimesLocal(dateStr, utcOffsetSec, lat, lng) {
    if (typeof dateStr !== "string" || !dateStr.includes("-") || !isFiniteNum(lat) || !isFiniteNum(lng)) {
      return { rise: "None today", set: "None today" };
    }
    const [y, m, day] = dateStr.split("-").map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(day)) {
      return { rise: "None today", set: "None today" };
    }
    const t0 = Date.UTC(y, m - 1, day, 0, 0, 0) - (utcOffsetSec || 0) * 1000;
    const lw = RAD * -lng;
    const phi = RAD * lat;
    const hc = 0.133 * RAD;

    const getH = (offsetH) => {
      const d = toDays(t0 + offsetH * 3600000);
      const mc = moonCoords(d);
      const H = siderealTime(d, lw) - mc.ra;
      return celAltitude(H, phi, mc.dec) - hc;
    };

    let h0 = getH(0);
    let rise = null;
    let set = null;

    for (let i = 1; i <= 23; i += 2) {
      const h1 = getH(i);
      const h2 = getH(i + 1);
      const a = (h0 + h2) / 2 - h1;
      const b = (h2 - h0) / 2;
      const xe = Math.abs(a) > 1e-12 ? -b / (2 * a) : 0;
      const ye = (a * xe + b) * xe + h1;
      const disc = b * b - 4 * a * h1;
      let roots = 0;
      let x1 = 0;
      let x2 = 0;

      if (disc >= 0 && Math.abs(a) > 1e-12) {
        const dx = Math.sqrt(disc) / (Math.abs(a) * 2);
        x1 = xe - dx;
        x2 = xe + dx;
        if (Math.abs(x1) <= 1) roots += 1;
        if (Math.abs(x2) <= 1) roots += 1;
        if (x1 < -1) x1 = x2;
      } else if (Math.abs(b) > 1e-12) {
        x1 = -h1 / b;
        if (Math.abs(x1) <= 1) roots = 1;
      }

      if (roots === 1) {
        if (h0 < 0 && rise === null) rise = i + x1;
        else if (h0 >= 0 && set === null) set = i + x1;
      } else if (roots === 2) {
        if (rise === null) rise = i + (ye < 0 ? x2 : x1);
        if (set === null) set = i + (ye < 0 ? x1 : x2);
      }

      if (rise !== null && set !== null) break;
      h0 = h2;
    }

    const fmtH = (h) => {
      if (!isFiniteNum(h) || h < 0 || h >= 23.992) return "None today";
      const totalM = clamp(Math.round(h * 60), 0, 1439);
      const hh = Math.floor(totalM / 60);
      const mm = totalM % 60;
      const ampm = hh < 12 ? "AM" : "PM";
      const h12 = hh % 12 || 12;
      return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
    };

    return { rise: fmtH(rise), set: fmtH(set) };
  }

  function renderMoonSvg(phase, lat) {
    const cx = 50;
    const cy = 50;
    const r = 38;
    const theta = 2 * Math.PI * phase;
    const cosT = Math.cos(theta);
    const rx = r * Math.abs(cosT);
    const flip = lat < 0 ? ` transform="translate(100, 0) scale(-1, 1)"` : "";

    let litShape = "";
    if (phase <= 0.015 || phase >= 0.985) {
      litShape = "";
    } else if (phase >= 0.485 && phase <= 0.515) {
      litShape = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#moonLitGrad)"/>`;
    } else if (phase <= 0.5) {
      const sweep = cosT > 0 ? 0 : 1;
      const returnCmd = rx < 0.35
        ? `L ${cx} ${cy - r}`
        : `A ${rx.toFixed(2)} ${r} 0 0 ${sweep} ${cx} ${cy - r}`;
      litShape = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} ${returnCmd} Z" fill="url(#moonLitGrad)"/>`;
    } else {
      const sweep = cosT > 0 ? 1 : 0;
      const returnCmd = rx < 0.35
        ? `L ${cx} ${cy - r}`
        : `A ${rx.toFixed(2)} ${r} 0 0 ${sweep} ${cx} ${cy - r}`;
      litShape = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} ${returnCmd} Z" fill="url(#moonLitGrad)"/>`;
    }

    return `
      <svg class="moon-svg" viewBox="0 0 100 100">
        <defs>
          <radialGradient id="moonLitGrad" cx="38%" cy="32%" r="72%">
            <stop offset="0%" stop-color="#f1f5f9"/>
            <stop offset="60%" stop-color="#cbd5e1"/>
            <stop offset="100%" stop-color="#94a3b8"/>
          </radialGradient>
          <radialGradient id="moonDarkGrad" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stop-color="#1e293b"/>
            <stop offset="100%" stop-color="#0f172a"/>
          </radialGradient>
          <clipPath id="moonDiskClip">
            <circle cx="${cx}" cy="${cy}" r="${r}"/>
          </clipPath>
        </defs>
        <circle cx="${cx}" cy="${cy}" r="${r + 2.5}" fill="rgba(226,232,240,0.08)"/>
        <g clip-path="url(#moonDiskClip)">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#moonDarkGrad)"/>
          <g${flip}>${litShape}</g>
          <!-- Subtle lunar maria shading -->
          <circle cx="38" cy="36" r="11" fill="#475569" fill-opacity="0.24"/>
          <circle cx="58" cy="32" r="9" fill="#475569" fill-opacity="0.2"/>
          <circle cx="64" cy="52" r="12" fill="#475569" fill-opacity="0.22"/>
          <circle cx="42" cy="60" r="8" fill="#64748b" fill-opacity="0.18"/>
          <circle cx="55" cy="70" r="5" fill="#475569" fill-opacity="0.18"/>
          <circle cx="30" cy="52" r="4.5" fill="#334155" fill-opacity="0.2"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.9"/>
      </svg>`;
  }

  /* ------------------------------------------------------------------------
     9. AIR QUALITY HELPERS
     ------------------------------------------------------------------------ */
  function getAqiMeta(aqi) {
    if (!isFiniteNum(aqi)) {
      return {
        label: "Unavailable",
        color: "#64748b",
        advice: "Live air quality readings are currently unavailable for this area.",
        pct: 0
      };
    }
    const v = Math.max(0, Math.round(aqi));
    if (v <= 50) {
      return {
        label: "Good",
        color: "#22c55e",
        advice: "Air quality is satisfactory with little or no health risk.",
        pct: (v / 50) * 17
      };
    }
    if (v <= 100) {
      return {
        label: "Moderate",
        color: "#eab308",
        advice: "Acceptable air quality. Sensitive individuals may feel mild discomfort.",
        pct: 17 + ((v - 50) / 50) * 16
      };
    }
    if (v <= 150) {
      return {
        label: "Sensitive",
        color: "#f97316",
        advice: "Sensitive groups should reduce prolonged or heavy outdoor exertion.",
        pct: 33 + ((v - 100) / 50) * 17
      };
    }
    if (v <= 200) {
      return {
        label: "Unhealthy",
        color: "#ef4444",
        advice: "Some may experience health effects. Limit prolonged outdoor activities.",
        pct: 50 + ((v - 150) / 50) * 20
      };
    }
    if (v <= 300) {
      return {
        label: "Very Unhealthy",
        color: "#a855f7",
        advice: "Everyone may experience health effects. Refrain from long or intense activities.",
        pct: 70 + ((v - 200) / 100) * 18
      };
    }
    return {
      label: "Hazardous",
      color: "#991b1b",
      advice: "Health warning. Avoid outdoor physical activity and keep windows closed.",
      pct: clamp(88 + ((v - 300) / 200) * 12, 88, 97)
    };
  }

  /* ------------------------------------------------------------------------
     10. THEME APPLICATION (ALL 4 THEMES REACHABLE IN AUTO MODE)
     ------------------------------------------------------------------------ */
  function applyTheme(code, isDay, tempC) {
    const themeBtn = el("theme-btn");

    if (state.christmasActive) {
      if (themeBtn) themeBtn.textContent = "Sky: Christmas";
      document.documentElement.setAttribute("data-theme", "christmas");
      const metaTheme = el("meta-theme-color");
      if (metaTheme) metaTheme.setAttribute("content", THEME_META_COLORS.christmas);
      startSnow();
      return;
    }

    stopSnow();
    if (themeBtn) themeBtn.textContent = `Sky: ${THEME_LABELS[state.themeMode] || "Auto"}`;

    let resolved = state.themeMode;
    if (resolved === "auto") {
      const isSnow = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);
      const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
      if (isDay === 0) resolved = "night";
      else if (isSnow || (isFiniteNum(tempC) && tempC <= 10)) resolved = "icy-day";
      else if (isRain) resolved = "rain";
      else resolved = "warm";
    }

    document.documentElement.setAttribute("data-theme", resolved);
    safeSet(KEYS.lastTheme, resolved);

    const metaTheme = el("meta-theme-color");
    if (metaTheme && THEME_META_COLORS[resolved]) {
      metaTheme.setAttribute("content", THEME_META_COLORS[resolved]);
    }
  }

  /* ------------------------------------------------------------------------
     11. FETCH WEATHER + AIR QUALITY IN PARALLEL (ATOMIC CITY COMMIT)
     ------------------------------------------------------------------------ */
  async function fetchWeather(targetCity = state.city, resetScroll = false) {
    const reqSeq = ++state.weatherReqSeq;
    if (state.weatherAbort) state.weatherAbort.abort();
    const controller = new AbortController();
    state.weatherAbort = controller;

    state.weatherBusy = true;
    syncBusy();

    const lat = targetCity.latitude.toFixed(4);
    const lon = targetCity.longitude.toFixed(4);

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,dew_point_2m,cloud_cover,precipitation` +
      `&hourly=temperature_2m,weather_code,visibility,uv_index,is_day,precipitation_probability` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max` +
      `&timezone=auto&forecast_days=7`;

    const aqiUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide` +
      `&timezone=auto`;

    try {
      const [weatherResult, aqiResult] = await Promise.allSettled([
        fetch(weatherUrl, { signal: controller.signal }).then((r) => {
          if (!r.ok) throw new Error(`Weather HTTP ${r.status}`);
          return r.json();
        }),
        fetch(aqiUrl, { signal: controller.signal }).then((r) => {
          if (!r.ok) throw new Error(`AQI HTTP ${r.status}`);
          return r.json();
        })
      ]);

      if (reqSeq !== state.weatherReqSeq) return;

      if (weatherResult.status !== "fulfilled") {
        const err = weatherResult.reason;
        if (err && err.name === "AbortError") return;
        console.error("Weather fetch error:", err);
        if (state.data && state.cacheStatus === "updating") {
          state.cacheStatus = "cached";
          syncUpdatedMeta();
        }
        showToast(state.data ? "Couldn't refresh weather. Showing cached data." : "Unable to load weather. Check your connection.");
        return;
      }

      const weatherJson = weatherResult.value;
      const sameCity =
        state.city &&
        Math.abs(state.city.latitude - targetCity.latitude) < 0.01 &&
        Math.abs(state.city.longitude - targetCity.longitude) < 0.01;
      const aqiJson = aqiResult.status === "fulfilled"
        ? aqiResult.value
        : (sameCity ? state.aqi : null);

      // Commit city, data, and cache atomically so label & telemetry never desync
      state.city = {
        name: targetCity.name,
        country: targetCity.country || "",
        latitude: targetCity.latitude,
        longitude: targetCity.longitude
      };
      state.data = weatherJson;
      state.aqi = aqiJson;
      state.fetchedAt = Date.now();
      state.cacheStatus = "live";

      safeSet(KEYS.city, JSON.stringify(state.city));
      safeSet(KEYS.cache, JSON.stringify({
        city: state.city,
        data: weatherJson,
        aqi: aqiJson,
        fetchedAt: state.fetchedAt
      }));

      renderUI(resetScroll);
    } catch (err) {
      if (err && err.name !== "AbortError" && reqSeq === state.weatherReqSeq) {
        console.error("Fetch pipeline error:", err);
        if (state.data && state.cacheStatus === "updating") {
          state.cacheStatus = "cached";
          syncUpdatedMeta();
        }
        showToast("Couldn't refresh weather. Check your connection.");
      }
    } finally {
      if (reqSeq === state.weatherReqSeq) {
        state.weatherBusy = false;
        syncBusy();
      }
    }
  }

  /* ------------------------------------------------------------------------
     12. RENDER HOURLY FORECAST
     ------------------------------------------------------------------------ */
  function renderHourly(d, resetScroll = false) {
    if (!d || !d.hourly || !Array.isArray(d.hourly.time) || !d.hourly.time.length) return;
    const hourly = d.hourly;
    const nowIdx = getNowIndex(hourly, d.current && d.current.time);

    const startH = nowIdx;
    const countH = 24;
    const hourSlice = [];
    for (let i = 0; i < countH && startH + i < hourly.time.length; i++) {
      const idx = startH + i;
      const iso = hourly.time[idx];
      const timePart = iso && iso.includes("T") ? iso.split("T")[1] : "00:00";
      hourSlice.push({
        temp: toNum(hourly.temperature_2m && hourly.temperature_2m[idx], null),
        code: toNum(hourly.weather_code && hourly.weather_code[idx], 1),
        isDay: hourly.is_day ? hourly.is_day[idx] : 1,
        rainProb: toNum(hourly.precipitation_probability && hourly.precipitation_probability[idx], 0),
        label: idx === nowIdx ? "Now" : fmtHourShort(timePart),
        isNow: idx === nowIdx
      });
    }

    if (!hourSlice.length) return;

    const hourlyItemsEl = el("hourly-items");
    hourlyItemsEl.innerHTML = hourSlice
      .map((h) => {
        const m = getWeatherMeta(h.code, h.isDay);
        const rainText = h.rainProb >= 15 ? `${Math.round(h.rainProb)}%` : "";
        return `
          <div class="hourly-col">
            <span class="hourly-time ${h.isNow ? "is-now" : ""}">${h.label}</span>
            <div class="hourly-icon">${renderMiniIcon(m.kind)}</div>
            <span class="hourly-rain">${rainText}</span>
            <span class="hourly-temp">${fmtTemp(h.temp)}</span>
          </div>`;
      })
      .join("");

    // Null-safe smooth trend line
    const curveSvg = el("hourly-curve-svg");
    const validTemps = hourSlice.map((x) => x.temp).filter(isFiniteNum);
    if (validTemps.length < 2) {
      curveSvg.innerHTML = "";
    } else {
      const colW = state.detectedDevice === "desktop" ? 72 : 68;
      const totalW = hourSlice.length * colW;
      const svgH = 32;
      const minHT = Math.min(...validTemps);
      const maxHT = Math.max(...validTemps);
      const spanHT = Math.max(1, maxHT - minHT);

      const pts = [];
      hourSlice.forEach((h, i) => {
        if (!isFiniteNum(h.temp)) return;
        pts.push({
          x: i * colW + colW / 2,
          y: svgH - 6 - ((h.temp - minHT) / spanHT) * (svgH - 12)
        });
      });

      let dPath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        dPath += ` C ${midX.toFixed(1)} ${pts[i].y.toFixed(1)}, ${midX.toFixed(1)} ${pts[i + 1].y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
      }
      curveSvg.setAttribute("viewBox", `0 0 ${totalW} ${svgH}`);
      curveSvg.innerHTML = `<path d="${dPath}" fill="none" stroke="var(--accent)" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round"/>`;
    }

    if (resetScroll && hourlyScrollEl) {
      hourlyScrollEl.scrollLeft = 0;
    }
  }

  /* ------------------------------------------------------------------------
     13. RENDER MULTI-DAY FORECAST (LINE CHART + LIST + DETAILS DRAWER)
     ------------------------------------------------------------------------ */
  function renderMultiday(d, resetScroll = false) {
    if (!d || !d.daily || !Array.isArray(d.daily.time) || !d.daily.time.length) return;
    const daily = d.daily;
    const curTemp = toNum(d.current && d.current.temperature_2m, null);
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const days = daily.time.map((dateStr, idx) => {
      const [y, m, day] = dateStr.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, day, 12));
      const isXmasEve = state.christmasActive && m === 12 && day === 24;
      const isXmasDay = state.christmasActive && m === 12 && day === 25;
      let label = idx === 0 ? "Today" : idx === 1 ? "Tomorrow" : dayNames[dt.getUTCDay()];
      if (isXmasDay) label = "Christmas";
      else if (isXmasEve) label = "Xmas Eve";
      return {
        label,
        isFestiveDay: isXmasEve || isXmasDay,
        dateShort: `${m}/${day}`,
        code: toNum(daily.weather_code && daily.weather_code[idx], 1),
        min: toNum(daily.temperature_2m_min && daily.temperature_2m_min[idx], null),
        max: toNum(daily.temperature_2m_max && daily.temperature_2m_max[idx], null),
        rainProb: toNum(daily.precipitation_probability_max && daily.precipitation_probability_max[idx], 0),
        uvMax: toNum(daily.uv_index_max && daily.uv_index_max[idx], null),
        sunrise: (daily.sunrise && daily.sunrise[idx] && daily.sunrise[idx].includes("T")) ? daily.sunrise[idx].split("T")[1] : "",
        sunset: (daily.sunset && daily.sunset[idx] && daily.sunset[idx].includes("T")) ? daily.sunset[idx].split("T")[1] : ""
      };
    });

    syncMultidayModeUI();

    // A) LINE CHART VIEW (Dual Smooth High / Low Curves)
    const colsEl = el("multiday-chart-cols");
    const svgEl = el("multiday-chart-svg");
    const colW = 78;

    colsEl.innerHTML = days
      .map((dy) => {
        const meta = getWeatherMeta(dy.code, 1);
        return `
          <div class="chart-day-col">
            <span class="chart-day-name ${dy.isFestiveDay ? "festive-day-label" : ""}">${dy.label}${dy.isFestiveDay ? FESTIVE_STAR_SVG : ""}</span>
            <span class="chart-day-date">${dy.dateShort}</span>
            <span class="chart-day-cond">${meta.short}</span>
            <div class="chart-day-icon">${renderMiniIcon(meta.kind)}</div>
          </div>`;
      })
      .join("");

    // Match SVG width cleanly to container inner width or 7-column minimum width
    const innerW = multidayChartScrollEl ? multidayChartScrollEl.clientWidth : 0;
    const availableW = Math.max(days.length * colW, innerW);
    const actualColW = availableW / days.length;
    const svgH = 132;

    const validHighs = days.map((x) => x.max).filter(isFiniteNum);
    const validLows = days.map((x) => x.min).filter(isFiniteNum);

    if (validHighs.length && validLows.length) {
      const globalMax = Math.max(...validHighs);
      const globalMin = Math.min(...validLows);
      const globalSpan = Math.max(1, globalMax - globalMin);
      const minGap = Math.min(...days.map((dy) => (isFiniteNum(dy.max) && isFiniteNum(dy.min) ? dy.max - dy.min : globalSpan)));

      // Separate bands automatically if temperatures are narrowly clustered to avoid overlapping labels
      const splitBands = minGap < globalSpan * 0.25 || globalSpan <= 4;
      const highMax = Math.max(...validHighs);
      const highMin = Math.min(...validHighs);
      const lowMax = Math.max(...validLows);
      const lowMin = Math.min(...validLows);

      const yHighFor = (val) => {
        if (splitBands) return 54 - ((val - highMin) / Math.max(1, highMax - highMin)) * 24;
        return 100 - ((val - globalMin) / globalSpan) * 70;
      };
      const yLowFor = (val) => {
        if (splitBands) return 104 - ((val - lowMin) / Math.max(1, lowMax - lowMin)) * 22;
        return 104 - ((val - globalMin) / globalSpan) * 66;
      };

      const highPts = [];
      const lowPts = [];
      days.forEach((dy, i) => {
        const cx = i * actualColW + actualColW / 2;
        if (isFiniteNum(dy.max)) highPts.push({ x: cx, y: yHighFor(dy.max), label: fmtTemp(dy.max) });
        if (isFiniteNum(dy.min)) lowPts.push({ x: cx, y: yLowFor(dy.min), label: fmtTemp(dy.min) });
      });

      const makeSmoothPath = (pts) => {
        if (pts.length < 2) return "";
        let p = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let i = 0; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          p += ` C ${mx.toFixed(1)} ${pts[i].y.toFixed(1)}, ${mx.toFixed(1)} ${pts[i + 1].y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
        }
        return p;
      };

      svgEl.setAttribute("viewBox", `0 0 ${availableW.toFixed(1)} ${svgH}`);
      svgEl.style.width = `${availableW.toFixed(1)}px`;
      svgEl.innerHTML = `
        <path d="${makeSmoothPath(highPts)}" fill="none" stroke="var(--chart-high)" stroke-opacity="0.72" stroke-width="1.9" stroke-linecap="round"/>
        <path d="${makeSmoothPath(lowPts)}" fill="none" stroke="var(--chart-low)" stroke-opacity="0.62" stroke-width="1.9" stroke-linecap="round"/>
        ${highPts.map((pt) => `
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3" fill="var(--chart-high)"/>
          <text x="${pt.x.toFixed(1)}" y="${(pt.y - 10).toFixed(1)}" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="500">${pt.label}</text>
        `).join("")}
        ${lowPts.map((pt) => `
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3" fill="var(--chart-low)"/>
          <text x="${pt.x.toFixed(1)}" y="${(pt.y + 19).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="13" font-weight="400">${pt.label}</text>
        `).join("")}
      `;
    } else {
      svgEl.innerHTML = "";
    }

    // B) LIST RANGE-BAR VIEW (Overflow-proof range bars)
    const weekMin = validLows.length ? Math.min(...validLows) : 0;
    const weekMax = validHighs.length ? Math.max(...validHighs) : 1;
    const weekSpan = Math.max(1, weekMax - weekMin);

    el("multiday-list").innerHTML = days
      .map((dy, idx) => {
        const dMin = isFiniteNum(dy.min) ? dy.min : weekMin;
        const dMax = isFiniteNum(dy.max) ? dy.max : weekMax;
        const rawLeft = ((dMin - weekMin) / weekSpan) * 100;
        const widthPct = clamp(((dMax - dMin) / weekSpan) * 100, 8, 100);
        const leftPct = clamp(rawLeft, 0, 100 - widthPct);
        const meta = getWeatherMeta(dy.code, 1);

        let dotHtml = "";
        if (idx === 0 && isFiniteNum(curTemp)) {
          const dotPct = clamp(((clamp(curTemp, dMin, dMax) - weekMin) / weekSpan) * 100, 0, 100);
          dotHtml = `<div class="day-range-dot" style="left: ${dotPct.toFixed(1)}%;"></div>`;
        }

        const hiddenClass = !state.showAllDays && idx >= 3 ? "hidden-day" : "";
        return `
          <div class="day-row ${hiddenClass}">
            <div class="day-label-stack">
              <span class="day-name ${dy.isFestiveDay ? "festive-day-label" : ""}">${dy.label}${dy.isFestiveDay ? FESTIVE_STAR_SVG : ""}</span>
              <span class="day-date-mini">${dy.dateShort}</span>
            </div>
            <div>${renderMiniIcon(meta.kind)}</div>
            <span class="day-min">${fmtTemp(dy.min)}</span>
            <div class="day-range-track">
              <div class="day-range-fill" style="left: ${leftPct.toFixed(1)}%; width: ${widthPct.toFixed(1)}%;"></div>
              ${dotHtml}
            </div>
            <span class="day-max">${fmtTemp(dy.max)}</span>
          </div>`;
      })
      .join("");

    // C) Expandable Daily Breakdown Panel (hidden cleanly when mobile List uses button for 7-day expand)
    const canShowDetails = !(state.multiView === "list" && state.detectedDevice === "mobile");
    const showDetailsNow = state.showMultiDetails && canShowDetails;
    const detailsEl = el("multiday-details");
    detailsEl.classList.toggle("is-hidden", !showDetailsNow);
    if (showDetailsNow) {
      detailsEl.innerHTML = days
        .map((dy) => `
          <div class="detail-day-row">
            <strong class="${dy.isFestiveDay ? "festive-day-label" : ""}">${dy.label}${dy.isFestiveDay ? FESTIVE_STAR_SVG : ""}</strong>
            <span>${getWeatherMeta(dy.code, 1).label}</span>
            <span class="detail-chip-rain">Rain ${Math.round(dy.rainProb)}%</span>
            <span>UV ${isFiniteNum(dy.uvMax) ? Math.round(dy.uvMax) : "--"}</span>
          </div>`)
        .join("");
    }

    syncMultidayActionBtn();

    if (resetScroll && multidayChartScrollEl) {
      multidayChartScrollEl.scrollLeft = 0;
    }
  }

  function syncMultidayModeUI() {
    const isLine = state.multiView === "line";
    el("mode-line-btn").classList.toggle("active", isLine);
    el("mode-line-btn").setAttribute("aria-pressed", isLine ? "true" : "false");
    el("mode-list-btn").classList.toggle("active", !isLine);
    el("mode-list-btn").setAttribute("aria-pressed", !isLine ? "true" : "false");
    el("multiday-line-view").classList.toggle("is-hidden", !isLine);
    el("multiday-list-view").classList.toggle("is-hidden", isLine);
    if (!isLine && state.detectedDevice === "mobile") {
      el("multiday-details").classList.add("is-hidden");
    }
    syncMultidayActionBtn();
  }

  function syncMultidayActionBtn() {
    const textEl = el("multiday-action-text");
    const iconEl = el("multiday-action-icon");
    if (state.multiView === "list" && state.detectedDevice === "mobile") {
      textEl.textContent = state.showAllDays ? "Show less" : "Show all 7 days";
      iconEl.style.transform = state.showAllDays ? "rotate(180deg)" : "rotate(0deg)";
    } else {
      textEl.textContent = state.showMultiDetails ? "Hide details" : "View details";
      iconEl.style.transform = state.showMultiDetails ? "rotate(180deg)" : "rotate(0deg)";
    }
  }

  /* ------------------------------------------------------------------------
     14. MAIN SINGLE-PASS RENDER
     ------------------------------------------------------------------------ */
  function syncUpdatedMeta() {
    const cur = state.data && state.data.current;
    const updatedTimeStr = cur && cur.time && cur.time.includes("T") ? cur.time.split("T")[1] : "";
    const clockText = updatedTimeStr ? `Local ${fmtClock12(updatedTimeStr)}` : "Live weather";
    let metaText = clockText;
    if (state.cacheStatus === "updating") metaText = `${clockText} · Updating…`;
    else if (state.cacheStatus === "cached") metaText = `${clockText} · Cached`;
    el("last-updated-label").textContent = metaText;
    el("hero-updated-meta").textContent = metaText;
  }

  function renderUI(resetScroll = false) {
    const d = state.data;
    if (!d || !d.current) return;

    const cur = d.current;
    const hourly = d.hourly || {};
    const daily = d.daily || {};
    const curTemp = toNum(cur.temperature_2m, null);
    const curCode = toNum(cur.weather_code, 1);
    const curIsDay = cur.is_day;

    applyTheme(curCode, curIsDay, curTemp);

    // Header & Meta
    el("city-name-label").textContent = state.city.name;
    el("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";
    el("hero-unit-tag").textContent = state.unit === "fahrenheit" ? "F" : "C";

    const updatedTimeStr = cur.time && cur.time.includes("T") ? cur.time.split("T")[1] : "";
    syncUpdatedMeta();
    el("hero-city-desktop").textContent = state.city.country
      ? `${state.city.name}, ${state.city.country}`
      : state.city.name;

    const nowIdx = getNowIndex(hourly, cur.time);

    // 1. Hero
    const meta = getWeatherMeta(curCode, curIsDay);
    el("hero-temp").textContent = fmtTemp(curTemp, false);
    el("hero-condition").textContent = meta.label;
    el("hero-low").textContent = fmtTemp(daily.temperature_2m_min && daily.temperature_2m_min[0]);
    el("hero-high").textContent = fmtTemp(daily.temperature_2m_max && daily.temperature_2m_max[0]);
    el("hero-emblem").innerHTML = renderHeroIllustration(meta.kind);

    // Air Quality Extraction
    const aqCur = state.aqi && state.aqi.current ? state.aqi.current : null;
    const aqiVal = aqCur ? toNum(aqCur.us_aqi, null) : null;
    const aqiMeta = getAqiMeta(aqiVal);

    const heroAqiChip = el("hero-aqi-chip");
    if (isFiniteNum(aqiVal)) {
      heroAqiChip.classList.remove("is-hidden");
      el("hero-aqi-dot").style.background = aqiMeta.color;
      el("hero-aqi-text").textContent = `Air quality: ${Math.round(aqiVal)} - ${aqiMeta.label}`;
    } else {
      heroAqiChip.classList.add("is-hidden");
    }

    // 2. Hourly Forecast
    renderHourly(d, resetScroll);

    // 3. Multi-Day Forecast
    renderMultiday(d, resetScroll);

    // 4. Compact 9-Tile Metrics Grid
    // UV
    const rawUv = (hourly.uv_index && isFiniteNum(hourly.uv_index[nowIdx]))
      ? hourly.uv_index[nowIdx]
      : (daily.uv_index_max ? toNum(daily.uv_index_max[0], 0) : 0);
    const uv = Math.max(0, Math.round(rawUv || 0));
    let uvLabel = "Low";
    if (uv >= 11) uvLabel = "Extreme";
    else if (uv >= 8) uvLabel = "Very high";
    else if (uv >= 6) uvLabel = "High";
    else if (uv >= 3) uvLabel = "Moderate";
    el("val-uv").textContent = uv;
    el("sub-uv").textContent = uvLabel;
    el("fill-uv").style.width = `${clamp((uv / 11) * 100, 6, 100)}%`;

    // Feels like (delta calculated from rounded displayed integers!)
    const feelsC = toNum(cur.apparent_temperature, curTemp);
    const dispActual = isFiniteNum(curTemp) ? Math.round(convertTemp(curTemp)) : null;
    const dispFeels = isFiniteNum(feelsC) ? Math.round(convertTemp(feelsC)) : null;
    const diff = isFiniteNum(dispActual) && isFiniteNum(dispFeels) ? dispFeels - dispActual : 0;
    el("val-feels").textContent = fmtTemp(feelsC, false);
    el("sub-feels").textContent = diff === 0 ? "Same" : `${diff > 0 ? "+" + diff : diff}°`;
    el("dot-actual-temp").style.left = `${clamp((((curTemp ?? 20) + 10) / 55) * 100, 6, 94).toFixed(1)}%`;
    el("dot-feels-temp").style.left = `${clamp((((feelsC ?? 20) + 10) / 55) * 100, 6, 94).toFixed(1)}%`;

    // Humidity
    const hum = Math.round(toNum(cur.relative_humidity_2m, 0));
    el("val-humidity").textContent = hum;
    el("fill-humidity").style.width = `${clamp(hum, 0, 100)}%`;

    // Wind
    const windKmh = toNum(cur.wind_speed_10m, 0);
    const windDeg = ((toNum(cur.wind_direction_10m, 0) % 360) + 360) % 360;
    const dirLabel = degToCompass(windDeg);
    el("label-wind-dir").textContent = `${dirLabel} wind`;
    el("val-wind").textContent = Math.round(state.unit === "fahrenheit" ? windKmh * 0.621371 : windKmh);
    el("unit-wind").textContent = state.unit === "fahrenheit" ? "mph" : "km/h";
    el("wind-compass-arrow").style.transform = `rotate(${windDeg}deg)`;
    el("fill-wind").style.width = `${clamp((windKmh / 60) * 100, 4, 100)}%`;

    // Pressure
    const pressHpa = Math.round(toNum(cur.surface_pressure, 1013));
    let pressNote = "hPa";
    if (pressHpa > 1020) pressNote = "hPa · High";
    else if (pressHpa < 1005) pressNote = "hPa · Low";
    el("val-pressure").textContent = pressHpa;
    el("sub-pressure").textContent = pressNote;
    el("dot-pressure").style.left = `${clamp(((pressHpa - 980) / 60) * 100, 6, 94).toFixed(1)}%`;

    // Visibility
    const visMeters = toNum(hourly.visibility && hourly.visibility[nowIdx], 10000);
    const visKm = visMeters / 1000;
    if (state.unit === "fahrenheit") {
      el("val-visibility").textContent = (visKm * 0.621371).toFixed(1);
      el("sub-visibility").textContent = "mi";
    } else if (visKm < 1) {
      el("val-visibility").textContent = Math.round(visMeters);
      el("sub-visibility").textContent = "m";
    } else {
      el("val-visibility").textContent = visKm >= 10 ? Math.round(visKm) : visKm.toFixed(1);
      el("sub-visibility").textContent = "km";
    }
    el("tile-visibility").title = `Exact visibility: ${Math.round(visMeters)} m`;
    el("dot-visibility").style.left = `${clamp((visKm / 24) * 100, 6, 94).toFixed(1)}%`;

    // Dew point
    const dewC = toNum(cur.dew_point_2m, isFiniteNum(curTemp) ? curTemp - (100 - hum) / 5 : 10);
    let dewComfort = "Comfort";
    if (dewC < 10) dewComfort = "Dry";
    else if (dewC > 20) dewComfort = "Humid";
    else if (dewC >= 16) dewComfort = "Muggy";
    el("val-dew").textContent = fmtTemp(dewC, false);
    el("sub-dew").textContent = dewComfort;
    el("dot-dew").style.left = `${clamp(((dewC + 5) / 35) * 100, 6, 94).toFixed(1)}%`;

    // Clouds
    const clouds = Math.round(toNum(cur.cloud_cover, 0));
    el("val-clouds").textContent = clouds;
    el("sub-clouds").textContent = "%";
    el("fill-clouds").style.width = `${clamp(clouds, 0, 100)}%`;

    // Rain probability + current precipitation
    const rainProb = Math.round(toNum(hourly.precipitation_probability && hourly.precipitation_probability[nowIdx], 0));
    const precipMm = toNum(cur.precipitation, 0);
    el("val-rain-prob").textContent = rainProb;
    el("sub-rain-mm").textContent = precipMm > 0
      ? (state.unit === "fahrenheit" ? `% · ${(precipMm * 0.03937).toFixed(2)} in` : `% · ${precipMm.toFixed(1)} mm`)
      : "%";
    el("fill-rain").style.width = `${clamp(rainProb, 0, 100)}%`;

    // 5. Air Quality Card
    el("val-aqi-label").textContent = aqiMeta.label;
    el("val-aqi-num").textContent = isFiniteNum(aqiVal) ? Math.round(aqiVal) : "--";
    el("sub-aqi-advice").textContent = aqiMeta.advice;
    el("dot-aqi").style.left = `${clamp(aqiMeta.pct, 3, 97).toFixed(1)}%`;

    const fmtPol = (v) => (isFiniteNum(v) ? `${v < 10 ? v.toFixed(1) : Math.round(v)} µg/m³` : "--");
    el("pol-pm25").textContent = fmtPol(aqCur ? toNum(aqCur.pm2_5, null) : null);
    el("pol-pm10").textContent = fmtPol(aqCur ? toNum(aqCur.pm10, null) : null);
    el("pol-o3").textContent = fmtPol(aqCur ? toNum(aqCur.ozone, null) : null);
    el("pol-no2").textContent = fmtPol(aqCur ? toNum(aqCur.nitrogen_dioxide, null) : null);
    el("pol-so2").textContent = fmtPol(aqCur ? toNum(aqCur.sulphur_dioxide, null) : null);
    el("pol-co").textContent = fmtPol(aqCur ? toNum(aqCur.carbon_monoxide, null) : null);

    // 6. Sunrise & Sunset Card (polar & post-midnight safe)
    const riseIso = daily.sunrise && typeof daily.sunrise[0] === "string" ? daily.sunrise[0] : "";
    const setIso = daily.sunset && typeof daily.sunset[0] === "string" ? daily.sunset[0] : "";
    const riseRaw = riseIso.includes("T") ? riseIso.split("T")[1] : "";
    const setRaw = setIso.includes("T") ? setIso.split("T")[1] : "";
    el("val-sunrise").textContent = riseRaw ? fmtClock12(riseRaw) : "--:--";
    el("val-sunset").textContent = setRaw ? fmtClock12(setRaw) : "--:--";

    const riseMs = parseLocalIsoMs(riseIso);
    const setMs = parseLocalIsoMs(setIso);
    const curLocalMs = parseLocalIsoMs(cur.time);
    const sunDot = el("solar-sun-dot");
    const arcEl = el("solar-progress-arc");
    const arcLen = typeof arcEl.getTotalLength === "function" ? arcEl.getTotalLength() : 210;
    arcEl.setAttribute("stroke-dasharray", arcLen.toFixed(1));

    if (isFiniteNum(riseMs) && isFiniteNum(setMs) && setMs > riseMs) {
      const daylightM = Math.round((setMs - riseMs) / 60000);
      el("sub-daylight").textContent = `${Math.floor(daylightM / 60)}h ${daylightM % 60}m`;
      const nowMs = isFiniteNum(curLocalMs) ? curLocalMs : (riseMs + setMs) / 2;
      const isNightSolar = nowMs < riseMs || nowMs > setMs;
      const tRatio = nowMs <= riseMs ? 0 : nowMs >= setMs ? 1 : (nowMs - riseMs) / (setMs - riseMs);

      // Quadratic Bezier M 16 46 Q 110 -8 204 46
      const sx = (1 - tRatio) * (1 - tRatio) * 16 + 2 * (1 - tRatio) * tRatio * 110 + tRatio * tRatio * 204;
      const sy = (1 - tRatio) * (1 - tRatio) * 46 + 2 * (1 - tRatio) * tRatio * -8 + tRatio * tRatio * 46;
      sunDot.setAttribute("transform", `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
      sunDot.style.opacity = isNightSolar ? "0.42" : "1";
      arcEl.setAttribute("stroke-dashoffset", (arcLen * (1 - tRatio)).toFixed(1));
    } else {
      const isPolarDay = curIsDay === 1;
      el("sub-daylight").textContent = isPolarDay ? "24h daylight" : curIsDay === 0 ? "Polar night" : "--";
      sunDot.style.opacity = "0";
      arcEl.setAttribute("stroke-dashoffset", isPolarDay ? "0" : arcLen.toFixed(1));
    }

    // 7. Moon Phase Card (City TZ & Coordinates)
    const utcOffsetSec = toNum(d.utc_offset_seconds, 0);
    const dateIso = (daily.time && daily.time[0]) || (cur.time && cur.time.includes("T") ? cur.time.split("T")[0] : "");
    const cityNowMs = isFiniteNum(curLocalMs) ? curLocalMs - utcOffsetSec * 1000 : Date.now();

    const moonIllum = getMoonIllumination(cityNowMs);
    const moonTimes = getMoonTimesLocal(dateIso, utcOffsetSec, state.city.latitude, state.city.longitude);
    el("val-moon-phase").textContent = getMoonPhaseName(moonIllum.phase);
    el("sub-moon-illum").textContent = `${Math.round(moonIllum.fraction * 100)}% illuminated`;
    el("val-moonset").textContent = moonTimes.set;
    el("val-moonrise").textContent = moonTimes.rise;
    el("moon-graphic").innerHTML = renderMoonSvg(moonIllum.phase, state.city.latitude);
    renderMoonRadar();
  }

  /* ------------------------------------------------------------------------
     15. SEARCH COMBOBOX (ACCESSIBLE + DEBOUNCED + ABORTABLE)
     ------------------------------------------------------------------------ */
  function openSearch() {
    closeAbout();
    searchPopover.classList.add("open");
    cityBtn.setAttribute("aria-expanded", "true");
    searchInput.setAttribute("aria-expanded", "true");
    searchInput.focus();
    searchInput.select();
  }

  function closeSearch() {
    searchPopover.classList.remove("open");
    cityBtn.setAttribute("aria-expanded", "false");
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
    state.searchActiveIdx = -1;
  }

  function selectCity(chosen) {
    if (!chosen) return;
    // Cancel any in-flight GPS lookup so it cannot overwrite manual selection
    cancelPendingGps();
    closeSearch();
    searchInput.value = "";
    searchResults.innerHTML = "";
    state.searchItems = [];
    if (chosen.isNorthPole) {
      setChristmasSecret(true, "North Pole · Arctic Circle");
    }
    fetchWeather({
      name: chosen.name,
      country: chosen.country || "",
      latitude: chosen.latitude,
      longitude: chosen.longitude
    }, true);
  }

  function highlightSearchItem(idx) {
    const buttons = searchResults.querySelectorAll(".search-item");
    if (!buttons.length) return;
    state.searchActiveIdx = ((idx % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((b, i) => {
      const isAct = i === state.searchActiveIdx;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", isAct ? "true" : "false");
      if (isAct) {
        searchInput.setAttribute("aria-activedescendant", b.id);
        b.scrollIntoView({ block: "nearest" });
      }
    });
  }

  cityBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (searchPopover.classList.contains("open")) closeSearch();
    else openSearch();
  });

  document.addEventListener("click", (e) => {
    if (!searchPopover.contains(e.target) && !cityBtn.contains(e.target)) {
      closeSearch();
    }
  });

  let debounceTimer = null;
  searchInput.addEventListener("input", (e) => {
    const q = e.target.value.trim();
    clearTimeout(debounceTimer);
    if (state.searchAbort) {
      state.searchAbort.abort();
      state.searchAbort = null;
    }
    state.searchActiveIdx = -1;
    state.searchItems = [];
    searchInput.removeAttribute("aria-activedescendant");

    if (q.length < 2) {
      searchResults.innerHTML = "";
      return;
    }

    searchResults.innerHTML = `<div class="search-status">Searching…</div>`;

    debounceTimer = setTimeout(async () => {
      const controller = new AbortController();
      state.searchAbort = controller;
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Geocode failed");
        const json = await res.json();
        if (state.searchAbort !== controller) return;
        const items = [...(json.results || [])];
        if (NORTH_POLE_QUERY_RE.test(q)) {
          items.unshift({ ...NORTH_POLE_PLACE });
        }
        state.searchItems = items;

        if (!items.length) {
          searchResults.innerHTML = `<div class="search-status">No matching cities found</div>`;
          return;
        }

        searchResults.innerHTML = items
          .map((it, i) => `
            <button type="button" id="search-opt-${i}" class="search-item" role="option" aria-selected="false" data-idx="${i}">
              <span>${escapeHtml(it.name)}</span>
              <small>${escapeHtml([it.admin1, it.country].filter(Boolean).join(", "))}</small>
            </button>`)
          .join("");

        searchResults.querySelectorAll(".search-item").forEach((btn) => {
          btn.addEventListener("click", () => selectCity(items[Number(btn.dataset.idx)]));
        });
      } catch (err) {
        if (err && err.name !== "AbortError") {
          searchResults.innerHTML = `<div class="search-status">Search unavailable offline</div>`;
        }
      }
    }, 220);
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      highlightSearchItem(state.searchActiveIdx + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlightSearchItem(state.searchActiveIdx - 1);
    } else if (e.key === "Enter") {
      if (state.searchItems.length) {
        e.preventDefault();
        selectCity(state.searchItems[state.searchActiveIdx >= 0 ? state.searchActiveIdx : 0]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearch();
      cityBtn.focus();
    }
  });

  /* ------------------------------------------------------------------------
     16. POINTER-CAPTURE HORIZONTAL SCROLL (NO STUCK DRAG)
     ------------------------------------------------------------------------ */
  function attachHorizontalScroll(container) {
    if (!container) return;

    container.addEventListener(
      "wheel",
      (e) => {
        if (state.detectedDevice !== "desktop") return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          const maxScroll = container.scrollWidth - container.clientWidth;
          if (maxScroll > 0) {
            e.preventDefault();
            container.scrollLeft += e.deltaY;
          }
        }
      },
      { passive: false }
    );

    let pointerId = null;
    let startX = 0;
    let startLeft = 0;

    container.addEventListener("pointerdown", (e) => {
      if (state.detectedDevice !== "desktop" || e.pointerType !== "mouse" || e.button !== 0) return;
      if (container.scrollWidth <= container.clientWidth) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startLeft = container.scrollLeft;
      container.setPointerCapture(pointerId);
      container.classList.add("dragging");
    });

    container.addEventListener("pointermove", (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      container.scrollLeft = startLeft - (e.clientX - startX);
    });

    const endDrag = (e) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      try {
        container.releasePointerCapture(pointerId);
      } catch (_) {}
      pointerId = null;
      container.classList.remove("dragging");
    };

    container.addEventListener("pointerup", endDrag);
    container.addEventListener("pointercancel", endDrag);
    container.addEventListener("lostpointercapture", () => {
      pointerId = null;
      container.classList.remove("dragging");
    });
  }

  attachHorizontalScroll(hourlyScrollEl);
  attachHorizontalScroll(multidayChartScrollEl);

  const hourlyPrevBtn = el("hourly-prev-btn");
  const hourlyNextBtn = el("hourly-next-btn");
  if (hourlyPrevBtn && hourlyNextBtn && hourlyScrollEl) {
    hourlyPrevBtn.addEventListener("click", () => hourlyScrollEl.scrollBy({ left: -288, behavior: "smooth" }));
    hourlyNextBtn.addEventListener("click", () => hourlyScrollEl.scrollBy({ left: 288, behavior: "smooth" }));
  }

  /* ------------------------------------------------------------------------
     17. CONTROLS (GPS, UNITS, REFRESH, TOGGLES, THEME, LAYOUT)
     ------------------------------------------------------------------------ */
  el("gps-btn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by this browser.");
      return;
    }
    cancelPendingGps();
    const gpsSeq = state.gpsReqSeq;
    state.gpsBusy = true;
    syncBusy();

    const finishGps = () => {
      if (gpsSeq === state.gpsReqSeq) {
        state.gpsBusy = false;
        syncBusy();
      }
    };

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (gpsSeq !== state.gpsReqSeq) return;
        const { latitude, longitude } = pos.coords;
        let name = "Current Location";
        let country = "";

        const geoController = new AbortController();
        state.gpsAbort = geoController;
        const geoTimeout = setTimeout(() => geoController.abort(), 5000);
        try {
          const r = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
            { signal: geoController.signal }
          );
          if (r.ok) {
            const g = await r.json();
            name = g.city || g.locality || g.principalSubdivision || "Current Location";
            country = g.countryName || "";
          }
        } catch (_) {}
        clearTimeout(geoTimeout);
        if (state.gpsAbort === geoController) state.gpsAbort = null;

        finishGps();
        if (gpsSeq !== state.gpsReqSeq) return;
        fetchWeather({ name, country, latitude, longitude }, true);
      },
      (err) => {
        finishGps();
        if (gpsSeq !== state.gpsReqSeq) return;
        showToast(err && err.code === 1 ? "Location permission denied." : "Unable to determine your location.");
      },
      { timeout: 8000 }
    );
  });

  el("unit-btn").addEventListener("click", () => {
    state.unit = state.unit === "celsius" ? "fahrenheit" : "celsius";
    safeSet(KEYS.unit, state.unit);
    el("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";
    el("hero-unit-tag").textContent = state.unit === "fahrenheit" ? "F" : "C";
    if (state.data) renderUI(false);
  });

  refreshBtn.addEventListener("click", () => {
    cancelPendingGps();
    fetchWeather(state.city, false);
  });

  el("hero-aqi-chip").addEventListener("click", () => {
    const aqiCard = el("aqi-card");
    if (aqiCard) aqiCard.scrollIntoView({ behavior: "smooth", block: "center" });
    state.showPollutants = true;
    el("aqi-pollutants").classList.remove("is-hidden");
    el("aqi-toggle-btn").setAttribute("aria-expanded", "true");
  });

  el("aqi-toggle-btn").addEventListener("click", () => {
    state.showPollutants = !state.showPollutants;
    el("aqi-pollutants").classList.toggle("is-hidden", !state.showPollutants);
    el("aqi-toggle-btn").setAttribute("aria-expanded", state.showPollutants ? "true" : "false");
  });

  el("mode-line-btn").addEventListener("click", () => {
    if (state.multiView === "line") return;
    state.multiView = "line";
    safeSet(KEYS.multiView, "line");
    if (state.data) renderMultiday(state.data, false);
    else syncMultidayModeUI();
  });

  el("mode-list-btn").addEventListener("click", () => {
    if (state.multiView === "list") return;
    state.multiView = "list";
    safeSet(KEYS.multiView, "list");
    if (state.data) renderMultiday(state.data, false);
    else syncMultidayModeUI();
  });

  el("multiday-action-btn").addEventListener("click", () => {
    if (state.multiView === "list" && state.detectedDevice === "mobile") {
      state.showAllDays = !state.showAllDays;
      document.querySelectorAll("#multiday-list .day-row").forEach((row, idx) => {
        if (idx >= 3) row.classList.toggle("hidden-day", !state.showAllDays);
      });
      syncMultidayActionBtn();
    } else {
      state.showMultiDetails = !state.showMultiDetails;
      if (state.data) renderMultiday(state.data, false);
      else syncMultidayActionBtn();
    }
  });

  el("theme-btn").addEventListener("click", () => {
    const cur = state.data && state.data.current;
    if (state.christmasActive) {
      state.christmasActive = false;
      applyTheme(cur ? cur.weather_code : 1, cur ? cur.is_day : 1, cur ? toNum(cur.temperature_2m, null) : null);
      if (state.data) renderMultiday(state.data, false);
      return;
    }
    const next = THEMES[(THEMES.indexOf(state.themeMode) + 1) % THEMES.length];
    state.themeMode = next;
    safeSet(KEYS.theme, next);
    applyTheme(cur ? cur.weather_code : 1, cur ? cur.is_day : 1, cur ? toNum(cur.temperature_2m, null) : null);
  });

  el("layout-btn").addEventListener("click", () => {
    const next = LAYOUT_MODES[(LAYOUT_MODES.indexOf(state.layoutMode) + 1) % LAYOUT_MODES.length];
    state.layoutMode = next;
    safeSet(KEYS.layout, next);
    applyLayoutMode();
  });

  // Hidden Easter Egg #1: Tap the Hero Weather Emblem (Sun) 5 times to unlock/exit Christmas Theme
  const heroEmblemWrap = el("hero-emblem-trigger");
  if (heroEmblemWrap) {
    let sunTapCount = 0;
    let sunResetTimer = null;
    let gustDelayTimer = null;
    heroEmblemWrap.addEventListener("click", () => {
      sunTapCount += 1;
      clearTimeout(sunResetTimer);
      clearTimeout(gustDelayTimer);

      if (sunTapCount >= 5) {
        sunTapCount = 0;
        pulseElement(heroEmblemWrap);
        const nextActive = !state.christmasActive;
        setChristmasSecret(nextActive, nextActive ? "Merry Christmas" : "");
        return;
      }

      // If already in Christmas theme, a calm single tap swirls the snow without spamming on 5-tap exit
      if (state.christmasActive && sunTapCount === 1) {
        gustDelayTimer = setTimeout(() => {
          if (sunTapCount === 1 && state.christmasActive) {
            pulseElement(heroEmblemWrap);
            state.snowGust = 220;
            playSleighChime();
          }
        }, 280);
      }

      sunResetTimer = setTimeout(() => {
        sunTapCount = 0;
      }, 1600);
    });
  }

  // Hidden Easter Egg #2: Tap the Moon 3 times for Sleigh across the Moon + inline Sleigh Radar
  if (moonStageEl) {
    let moonTapCount = 0;
    let moonResetTimer = null;
    moonStageEl.addEventListener("click", () => {
      moonTapCount += 1;
      clearTimeout(moonResetTimer);
      if (moonTapCount >= 3) {
        moonTapCount = 0;
        pulseElement(moonStageEl);
        state.moonRadarOpen = true;
        renderMoonRadar();
        triggerLunarSleighPass();
        triggerSleighFlyby();
        playSleighChime();
      } else {
        moonResetTimer = setTimeout(() => {
          moonTapCount = 0;
        }, 1200);
      }
    });
  }

  const radarCloseBtn = el("moon-radar-close");
  if (radarCloseBtn) {
    radarCloseBtn.addEventListener("click", () => {
      state.moonRadarOpen = false;
      renderMoonRadar();
    });
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      applyLayoutMode();
      if (state.data && state.multiView === "line") renderMultiday(state.data, false);
      if (state.christmasActive) {
        resizeSnowCanvas();
        seedSnowflakes();
      }
    }, 100);
  });
  if (typeof finePointerMql.addEventListener === "function") {
    finePointerMql.addEventListener("change", applyLayoutMode);
  }
  if (typeof reducedMotionMql.addEventListener === "function") {
    reducedMotionMql.addEventListener("change", () => {
      if (state.christmasActive) startSnow();
      else stopSnow();
    });
  }

  /* ------------------------------------------------------------------------
     18. ABOUT DEVELOPER MODAL (WITH FOCUS TRAP & AVATAR FALLBACK)
     ------------------------------------------------------------------------ */
  if (aboutAvatarImg) {
    const markAvatarBroken = () => aboutAvatarImg.parentElement.classList.add("avatar-error");
    aboutAvatarImg.addEventListener("error", markAvatarBroken);
    aboutAvatarImg.addEventListener("load", () => aboutAvatarImg.parentElement.classList.remove("avatar-error"));
    if (aboutAvatarImg.complete && aboutAvatarImg.naturalWidth === 0) markAvatarBroken();
  }

  function getFocusableInModal() {
    return Array.from(
      aboutOverlay.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
    );
  }

  function openAbout() {
    closeSearch();
    aboutOverlay.classList.add("open");
    aboutOverlay.setAttribute("aria-hidden", "false");
    infoBtn.setAttribute("aria-expanded", "true");
    document.body.classList.add("modal-open");
    stopSnow();
    aboutCloseBtn.focus();
  }

  function closeAbout() {
    const wasOpen = aboutOverlay.classList.contains("open");
    aboutOverlay.classList.remove("open");
    aboutOverlay.setAttribute("aria-hidden", "true");
    infoBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("modal-open");
    if (state.christmasActive) startSnow();
    if (wasOpen) infoBtn.focus();
  }

  infoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openAbout();
  });
  aboutCloseBtn.addEventListener("click", closeAbout);
  aboutOverlay.addEventListener("click", (e) => {
    if (e.target === aboutOverlay) closeAbout();
  });

  /* ------------------------------------------------------------------------
     19. GLOBAL KEYBOARD SHORTCUTS & MODAL FOCUS TRAP
     ------------------------------------------------------------------------ */
  document.addEventListener("keydown", (e) => {
    if (aboutOverlay.classList.contains("open")) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAbout();
        return;
      }
      if (e.key === "Tab") {
        const focusables = getFocusableInModal();
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (e.key === "Escape" && searchPopover.classList.contains("open")) {
      closeSearch();
      cityBtn.focus();
      return;
    }

    const activeTag = document.activeElement && document.activeElement.tagName;
    const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearch();
      return;
    }

    if (isTyping) return;

    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openSearch();
    } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      refreshBtn.click();
    } else if (e.key.toLowerCase() === "u" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      el("unit-btn").click();
    } else if (e.key.length === 1 && /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      state.keyBuffer = (state.keyBuffer + e.key.toLowerCase()).slice(-6);
      if (state.keyBuffer === "jingle") {
        state.keyBuffer = "";
        playJingleBells();
        if (state.christmasActive) state.snowGust = 200;
      }
    }
  });

  /* ------------------------------------------------------------------------
     20. VISIBILITY-AWARE AUTO-REFRESH (EVERY 20 MIN)
     ------------------------------------------------------------------------ */
  setInterval(() => {
    if (document.visibilityState === "visible" && !state.weatherBusy && !state.gpsBusy) {
      fetchWeather(state.city, false);
    }
  }, AUTO_REFRESH_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (state.christmasActive) startSnow();
      if (
        state.fetchedAt &&
        Date.now() - state.fetchedAt > AUTO_REFRESH_MS &&
        !state.weatherBusy &&
        !state.gpsBusy
      ) {
        fetchWeather(state.city, false);
      }
    } else {
      stopSnow();
    }
  });

  /* ------------------------------------------------------------------------
     21. INITIAL LAUNCH (CACHE-FIRST + BACKGROUND REVALIDATE)
     ------------------------------------------------------------------------ */
  applyLayoutMode();
  syncMultidayModeUI();

  const cached = loadCacheForCity(state.city);
  if (cached) {
    state.data = cached.data;
    state.aqi = cached.aqi || null;
    state.fetchedAt = cached.fetchedAt || null;
    state.cacheStatus = "updating";
    renderUI(false);
  } else {
    el("city-name-label").textContent = state.city.name;
    el("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";
    el("hero-unit-tag").textContent = state.unit === "fahrenheit" ? "F" : "C";
    const themeBtn = el("theme-btn");
    if (themeBtn) themeBtn.textContent = `Sky: ${THEME_LABELS[state.themeMode] || "Auto"}`;
    if (state.themeMode !== "auto") {
      applyTheme(1, 0, null);
    }
  }

  fetchWeather(state.city, false);
})();
