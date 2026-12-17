/* ==========================================================================
   script.js — Vanilla JS + Live Open-Meteo Telemetry + Auto Desktop Engine
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. STATE & CONFIGURATION
     ------------------------------------------------------------------------ */
  const STORAGE_UNIT = "skybound_v2_unit";
  const STORAGE_CITY = "skybound_v2_city";
  const STORAGE_THEME = "skybound_v2_theme";
  const STORAGE_LAYOUT = "skybound_v2_layout";

  const THEMES = ["auto", "warm", "icy-day", "rain", "night"];
  const THEME_LABELS = {
    auto: "Auto",
    warm: "Warm",
    "icy-day": "Icy Day",
    rain: "Rain",
    night: "Night"
  };

  const LAYOUT_MODES = ["auto", "desktop", "mobile"];

  const state = {
    unit: localStorage.getItem(STORAGE_UNIT) === "fahrenheit" ? "fahrenheit" : "celsius",
    city: loadCity() || {
      name: "New Delhi",
      country: "India",
      latitude: 28.6139,
      longitude: 77.2090
    },
    data: null,
    showAllDays: false,
    themeMode: THEMES.includes(localStorage.getItem(STORAGE_THEME))
      ? localStorage.getItem(STORAGE_THEME)
      : "auto",
    layoutMode: LAYOUT_MODES.includes(localStorage.getItem(STORAGE_LAYOUT))
      ? localStorage.getItem(STORAGE_LAYOUT)
      : "auto",
    detectedDevice: "mobile",
    weatherAbort: null,
    searchAbort: null,
    searchActiveIdx: -1,
    searchItems: [],
    toastTimer: null
  };

  function loadCity() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_CITY));
      if (
        parsed &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number" &&
        !isNaN(parsed.latitude) &&
        !isNaN(parsed.longitude)
      ) {
        return parsed;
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

  /* ------------------------------------------------------------------------
     2. AUTO DESKTOP DETECTION ENGINE
     ------------------------------------------------------------------------ */
  const finePointerMql = window.matchMedia("(pointer: fine) and (hover: hover)");

  function computeAutoDevice() {
    const w = window.innerWidth;
    if (w >= 900) return "desktop";
    if (w >= 768 && finePointerMql.matches) return "desktop";
    return "mobile";
  }

  function applyLayoutMode() {
    const autoDevice = computeAutoDevice();
    const resolved = state.layoutMode === "auto" ? autoDevice : state.layoutMode;
    const prev = state.detectedDevice;
    state.detectedDevice = resolved;

    document.documentElement.setAttribute("data-device", resolved);
    document.body.setAttribute("data-device", resolved);

    const layoutBtn = document.getElementById("layout-btn");
    if (layoutBtn) {
      const cap = resolved.charAt(0).toUpperCase() + resolved.slice(1);
      layoutBtn.textContent =
        state.layoutMode === "auto" ? `View: Auto (${cap})` : `View: ${cap}`;
    }

    // Re-sync hourly curve column geometry when switching between mobile & desktop
    if (prev !== resolved && state.data) {
      renderHourly(state.data);
    }
  }

  /* ------------------------------------------------------------------------
     3. TOAST NOTIFICATIONS
     ------------------------------------------------------------------------ */
  const toastEl = document.getElementById("toast");

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 3200);
  }

  /* ------------------------------------------------------------------------
     4. 3D VOLUMETRIC SVG WEATHER ICONS (HERO + MINI — ALL CONDITIONS COVERED)
     ------------------------------------------------------------------------ */
  function getWeatherMeta(code, isDay = 1) {
    const day = isDay !== 0;
    if (code === 0) return { label: day ? "Clear" : "Clear night", kind: day ? "sun" : "moon" };
    if (code === 1 || code === 2) return { label: "Fair", kind: day ? "fair" : "cloudy-night" };
    if (code === 3) return { label: "Cloudy", kind: "cloud" };
    if (code === 45 || code === 48) return { label: "Fog", kind: "fog" };
    if (code >= 51 && code <= 67) return { label: "Rain", kind: "rain" };
    if (code >= 71 && code <= 77) return { label: "Snow", kind: "snow" };
    if (code >= 80 && code <= 82) return { label: "Showers", kind: "rain" };
    if (code >= 85 && code <= 86) return { label: "Snow showers", kind: "snow" };
    if (code >= 95) return { label: "Thunderstorm", kind: "storm" };
    return { label: "Fair", kind: day ? "fair" : "cloudy-night" };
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
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
        <linearGradient id="heroCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="65%" stop-color="#f4eee8"/>
          <stop offset="100%" stop-color="#dfd5cd"/>
        </linearGradient>
        <linearGradient id="heroStormCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#cbd5e1"/>
          <stop offset="60%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>
    `;

    const sunShape = `
      <path d="M100,22 C110,22 117,29 126,29 C136,29 144,37 144,47 C144,56 151,63 151,73 C151,83 144,90 144,99 C144,109 136,117 126,117 C117,117 110,124 100,124 C90,124 83,117 74,117 C64,117 56,109 56,99 C56,90 49,83 49,73 C49,63 56,56 56,47 C56,37 64,29 74,29 C83,29 90,22 100,22 Z"
        transform="translate(-12, 10) scale(1.12)" fill="url(#heroSunGrad)"/>
    `;

    const cloudLight = `
      <g transform="translate(8, 12)">
        <path d="M84,132 L134,132 C146,132 156,122 156,110 C156,99 148,90 137,89 C135,74 122,63 106,63 C91,63 79,73 76,87 C67,88 60,96 60,106 C60,120 71,132 84,132 Z"
          fill="url(#heroCloudGrad)"/>
        <circle cx="110" cy="88" r="24" fill="#ffffff" fill-opacity="0.52"/>
      </g>
    `;

    const cloudDark = `
      <g transform="translate(-8, -4) scale(1.12)">
        <path d="M74,126 L136,126 C149,126 160,115 160,102 C160,90 151,80 139,79 C137,63 123,51 106,51 C90,51 77,62 74,77 C64,78 56,87 56,98 C56,113 64,126 74,126 Z"
          fill="url(#heroStormCloudGrad)"/>
        <circle cx="108" cy="78" r="22" fill="#e2e8f0" fill-opacity="0.35"/>
      </g>
    `;

    if (kind === "sun") {
      return `<svg class="hero-emblem-svg" viewBox="0 0 200 180">${defs}<g transform="translate(12, 8)">${sunShape}</g></svg>`;
    }
    if (kind === "moon") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          <path d="M126,124 A48,48 0 0,1 78,76 A48,48 0 0,1 85,50 A50,50 0 1,0 148,116 A47,47 0 0,1 126,124 Z" fill="url(#heroMoonGrad)"/>
          <circle cx="136" cy="54" r="3" fill="#fde047" fill-opacity="0.8"/>
          <circle cx="152" cy="72" r="2" fill="#fde047" fill-opacity="0.6"/>
        </svg>`;
    }
    if (kind === "cloudy-night") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          <path d="M112,102 A42,42 0 0,1 70,60 A42,42 0 0,1 76,38 A44,44 0 1,0 132,96 A41,41 0 0,1 112,102 Z" fill="url(#heroMoonGrad)"/>
          ${cloudLight}
        </svg>`;
    }
    if (kind === "rain") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          ${cloudDark}
          <g stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round">
            <line x1="80" y1="144" x2="74" y2="162"/>
            <line x1="104" y1="144" x2="98" y2="166"/>
            <line x1="128" y1="144" x2="122" y2="162"/>
          </g>
        </svg>`;
    }
    if (kind === "storm") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          ${cloudDark}
          <g stroke="#38bdf8" stroke-width="4" stroke-linecap="round">
            <line x1="76" y1="144" x2="70" y2="162"/>
            <line x1="130" y1="144" x2="124" y2="162"/>
          </g>
          <polygon points="108,126 93,149 105,149 98,172 122,144 109,144" fill="#facc15"/>
        </svg>`;
    }
    if (kind === "snow") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          ${cloudLight}
          <g fill="#bae6fd" stroke="#38bdf8" stroke-width="1.2">
            <circle cx="84" cy="154" r="4.5"/>
            <circle cx="106" cy="162" r="5"/>
            <circle cx="128" cy="153" r="4.5"/>
            <circle cx="95" cy="146" r="3"/>
            <circle cx="118" cy="146" r="3"/>
          </g>
        </svg>`;
    }
    if (kind === "fog") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          <g transform="translate(-8, -18)">${cloudLight}</g>
          <g stroke="#94a3b8" stroke-width="5" stroke-linecap="round" stroke-opacity="0.78">
            <line x1="56" y1="138" x2="148" y2="138"/>
            <line x1="68" y1="152" x2="138" y2="152"/>
            <line x1="80" y1="166" x2="126" y2="166"/>
          </g>
        </svg>`;
    }
    if (kind === "cloud") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${defs}
          <g transform="translate(-24, -14) scale(1.02)" opacity="0.72">${cloudDark}</g>
          ${cloudLight}
        </svg>`;
    }
    return `<svg class="hero-emblem-svg" viewBox="0 0 200 180">${defs}${sunShape}${cloudLight}</svg>`;
  }

  let iconSeq = 0;
  function renderMiniIcon(kind) {
    const uid = `m${++iconSeq}`;
    if (kind === "sun") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <defs>
            <radialGradient id="ms_${uid}" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stop-color="#ffd43b"/><stop offset="100%" stop-color="#ea580c"/>
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="10" fill="url(#ms_${uid})"/>
        </svg>`;
    }
    if (kind === "moon") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M23,23 A9,9 0 0,1 14,14 A9,9 0 0,1 15.5,9 A9.5,9.5 0 1,0 27,21.5 A9,9 0 0,1 23,23 Z" fill="#f59e0b"/>
        </svg>`;
    }
    if (kind === "cloudy-night") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M19,17 A7,7 0 0,1 12,10 A7,7 0 0,1 13.2,6.5 A7.5,7.5 0 1,0 22,16 A7,7 0 0,1 19,17 Z" fill="#f59e0b"/>
          <path d="M13,27 L26,27 C28.8,27 31,24.8 31,22 C31,19.5 29.2,17.5 26.8,17.2 C26.2,13.8 23.2,11.2 19.6,11.2 C16.2,11.2 13.4,13.5 12.7,16.7 C10.6,17 9,18.8 9,21 C9,24.3 10.8,27 13,27 Z" fill="#e2e8f0"/>
        </svg>`;
    }
    if (kind === "cloud") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <defs>
            <linearGradient id="mc_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#94a3b8"/>
            </linearGradient>
          </defs>
          <path d="M11,26 L25,26 C28.3,26 31,23.3 31,20 C31,17 28.8,14.5 26,14.2 C25.4,10.2 22,7 17.8,7 C13.8,7 10.5,9.8 9.7,13.6 C7.1,14 5,16.2 5,19 C5,22.9 7.7,26 11,26 Z" fill="url(#mc_${uid})"/>
        </svg>`;
    }
    if (kind === "fog") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M11,21 L25,21 C27.8,21 30,18.8 30,16 C30,13.5 28.2,11.4 25.7,11.1 C25.1,7.8 22.1,5.3 18.4,5.3 C14.9,5.3 12,7.7 11.3,10.9 C9,11.2 7.2,13.1 7.2,15.5 C7.2,18.6 8.8,21 11,21 Z" fill="#cbd5e1"/>
          <line x1="9" y1="25.5" x2="27" y2="25.5" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="12" y1="29.5" x2="24" y2="29.5" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;
    }
    if (kind === "rain") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M11,23 L25,23 C28,23 30.5,20.5 30.5,17.5 C30.5,14.8 28.5,12.5 25.8,12.2 C25.2,8.5 22,5.5 18,5.5 C14.2,5.5 11,8 10.2,11.5 C7.8,11.9 6,14 6,16.5 C6,20.1 8.2,23 11,23 Z" fill="#94a3b8"/>
          <line x1="13" y1="26" x2="11.5" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
          <line x1="18.5" y1="26" x2="17" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
          <line x1="24" y1="26" x2="22.5" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
        </svg>`;
    }
    if (kind === "storm") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M11,22 L25,22 C28,22 30.5,19.5 30.5,16.5 C30.5,13.8 28.5,11.5 25.8,11.2 C25.2,7.5 22,4.5 18,4.5 C14.2,4.5 11,7 10.2,10.5 C7.8,10.9 6,13 6,15.5 C6,19.1 8.2,22 11,22 Z" fill="#64748b"/>
          <polygon points="19,21 15,27 18.2,27 16.8,32.5 22.5,25.5 19.2,25.5" fill="#facc15"/>
        </svg>`;
    }
    if (kind === "snow") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M11,23 L25,23 C28,23 30.5,20.5 30.5,17.5 C30.5,14.8 28.5,12.5 25.8,12.2 C25.2,8.5 22,5.5 18,5.5 C14.2,5.5 11,8 10.2,11.5 C7.8,11.9 6,14 6,16.5 C6,20.1 8.2,23 11,23 Z" fill="#cbd5e1"/>
          <circle cx="13" cy="28" r="1.8" fill="#38bdf8"/>
          <circle cx="18.5" cy="30" r="1.8" fill="#38bdf8"/>
          <circle cx="24" cy="28" r="1.8" fill="#38bdf8"/>
        </svg>`;
    }
    // Default "Fair" (Sun + Volumetric White Cloud)
    return `
      <svg width="28" height="28" viewBox="0 0 36 36">
        <circle cx="15" cy="15" r="8" fill="#f59f00"/>
        <path d="M13,26 L26,26 C28.8,26 31,23.8 31,21 C31,18.5 29.2,16.5 26.8,16.2 C26.2,12.8 23.2,10.2 19.6,10.2 C16.2,10.2 13.4,12.5 12.7,15.7 C10.6,16 9,17.8 9,20 C9,23.3 10.8,26 13,26 Z" fill="#f8f4f0" stroke="rgba(0,0,0,0.06)" stroke-width="0.6"/>
      </svg>`;
  }

  /* ------------------------------------------------------------------------
     5. FORMATTING HELPERS
     ------------------------------------------------------------------------ */
  function fmtTemp(c, withUnit = false) {
    if (c === null || c === undefined || isNaN(c)) return "--°";
    const val = state.unit === "fahrenheit" ? (c * 9) / 5 + 32 : c;
    const r = Math.round(val);
    return withUnit ? `${r}°${state.unit === "fahrenheit" ? "F" : "C"}` : `${r}°`;
  }

  function degToCompass(deg) {
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    const norm = ((Number(deg) || 0) % 360 + 360) % 360;
    return dirs[Math.round(norm / 22.5) % 16];
  }

  function getNowIndex(hourly, currentTime) {
    if (!hourly || !Array.isArray(hourly.time) || !currentTime) return 0;
    const prefix = currentTime.slice(0, 13);
    const found = hourly.time.findIndex((t) => t.startsWith(prefix));
    return found !== -1 ? found : 0;
  }

  /* ------------------------------------------------------------------------
     6. FAST OPEN-METEO FETCH WITH ABORTCONTROLLER
     ------------------------------------------------------------------------ */
  async function fetchWeather() {
    if (state.weatherAbort) state.weatherAbort.abort();
    state.weatherAbort = new AbortController();

    const refreshBtn = document.getElementById("refresh-btn");
    refreshBtn.classList.add("spinning");

    // Immediately reflect selected city in UI (prevents stale city flash)
    document.getElementById("city-name-label").textContent = state.city.name;
    document.getElementById("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";

    const { latitude, longitude } = state.city;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,dew_point_2m` +
      `&hourly=temperature_2m,weather_code,visibility,uv_index,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max` +
      `&timezone=auto&forecast_days=7`;

    try {
      const res = await fetch(url, { signal: state.weatherAbort.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      renderUI();
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("Weather fetch error:", err);
        showToast("Couldn't refresh weather. Check your connection.");
      }
    } finally {
      refreshBtn.classList.remove("spinning");
    }
  }

  /* ------------------------------------------------------------------------
     7. RENDER HOURLY FORECAST (SEPARATED FOR CLEAN DESKTOP/MOBILE RESIZE)
     ------------------------------------------------------------------------ */
  function renderHourly(d) {
    if (!d || !d.hourly || !Array.isArray(d.hourly.time) || !d.hourly.time.length) return;
    const hourly = d.hourly;
    const nowIdx = getNowIndex(hourly, d.current && d.current.time);

    const startH = Math.max(0, nowIdx - 1);
    const countH = 24;
    const hourSlice = [];
    for (let i = 0; i < countH && startH + i < hourly.time.length; i++) {
      const idx = startH + i;
      const iso = hourly.time[idx];
      const timePart = iso.includes("T") ? iso.split("T")[1] : "00:00";
      const hourNum = timePart.split(":")[0];
      hourSlice.push({
        temp: hourly.temperature_2m[idx],
        code: hourly.weather_code[idx],
        isDay: hourly.is_day ? hourly.is_day[idx] : 1,
        label: idx === nowIdx ? "Now" : hourNum,
        isNow: idx === nowIdx
      });
    }

    if (!hourSlice.length) return;

    const hourlyItemsEl = document.getElementById("hourly-items");
    hourlyItemsEl.innerHTML = hourSlice
      .map((h) => {
        const m = getWeatherMeta(h.code, h.isDay);
        return `
          <div class="hourly-col">
            <span class="hourly-temp">${fmtTemp(h.temp)}</span>
            <div class="hourly-icon">${renderMiniIcon(m.kind)}</div>
            <span class="hourly-time ${h.isNow ? "is-now" : ""}">${h.label}</span>
          </div>
        `;
      })
      .join("");

    // Smooth SVG Trend Line matching active device column width
    const colW = state.detectedDevice === "desktop" ? 72 : 68;
    const totalW = hourSlice.length * colW;
    const svgH = 34;
    const hTemps = hourSlice.map((x) => x.temp);
    const minHT = Math.min(...hTemps);
    const maxHT = Math.max(...hTemps);
    const spanHT = Math.max(1, maxHT - minHT);

    const pts = hourSlice.map((h, i) => {
      const x = i * colW + colW / 2;
      const y = svgH - 7 - ((h.temp - minHT) / spanHT) * (svgH - 14);
      return { x, y };
    });

    let dPath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      dPath += ` C ${midX} ${pts[i].y}, ${midX} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }

    const curveSvg = document.getElementById("hourly-curve-svg");
    curveSvg.setAttribute("viewBox", `0 0 ${totalW} ${svgH}`);
    curveSvg.innerHTML = `<path d="${dPath}" fill="none" stroke="var(--accent-terracotta)" stroke-opacity="0.78" stroke-width="2.1" stroke-linecap="round"/>`;
  }

  /* ------------------------------------------------------------------------
     8. SINGLE-PASS DOM RENDERING
     ------------------------------------------------------------------------ */
  function renderUI() {
    const d = state.data;
    if (!d || !d.current) return;

    const cur = d.current;
    const hourly = d.hourly;
    const daily = d.daily;

    applyTheme(cur.weather_code, cur.is_day);

    // Top Bar & Meta
    document.getElementById("city-name-label").textContent = state.city.name;
    document.getElementById("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";

    const updatedTime = cur.time && cur.time.includes("T") ? cur.time.split("T")[1] : "";
    const cityDesktopEl = document.getElementById("hero-city-desktop");
    if (cityDesktopEl) {
      cityDesktopEl.textContent = state.city.country
        ? `${state.city.name}, ${state.city.country}`
        : state.city.name;
    }
    const updatedLabel = updatedTime ? `Local time ${updatedTime}` : "Live weather";
    const lastUpdatedEl = document.getElementById("last-updated-label");
    if (lastUpdatedEl) lastUpdatedEl.textContent = updatedLabel;
    const heroUpdatedEl = document.getElementById("hero-updated-mobile");
    if (heroUpdatedEl) heroUpdatedEl.textContent = updatedLabel;

    const nowIdx = getNowIndex(hourly, cur.time);

    // 1. Hero Section
    const meta = getWeatherMeta(cur.weather_code, cur.is_day);
    document.getElementById("hero-temp").textContent = fmtTemp(cur.temperature_2m, true);
    document.getElementById("hero-condition").textContent = meta.label;
    document.getElementById("hero-low").textContent = fmtTemp(daily.temperature_2m_min[0]);
    document.getElementById("hero-high").textContent = fmtTemp(daily.temperature_2m_max[0]);
    document.getElementById("hero-emblem").innerHTML = renderHeroIllustration(meta.kind);

    // 2. Hourly Forecast
    renderHourly(d);

    // 3. Multi-day Forecast (3 visible on Mobile unless expanded, all 7 on Desktop via CSS)
    const weekMin = Math.min(...daily.temperature_2m_min);
    const weekMax = Math.max(...daily.temperature_2m_max);
    const weekSpan = Math.max(1, weekMax - weekMin);
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const multidayEl = document.getElementById("multiday-list");
    multidayEl.innerHTML = daily.time
      .map((dateStr, idx) => {
        const [y, m, day] = dateStr.split("-").map(Number);
        const dt = new Date(y, m - 1, day);
        const label = idx === 0 ? "Today" : dayNames[dt.getDay()];
        const dMin = daily.temperature_2m_min[idx];
        const dMax = daily.temperature_2m_max[idx];
        const leftPct = ((dMin - weekMin) / weekSpan) * 100;
        const widthPct = Math.max(8, ((dMax - dMin) / weekSpan) * 100);
        const dayMeta = getWeatherMeta(daily.weather_code[idx], 1);

        let dotHtml = "";
        if (idx === 0) {
          const clamped = Math.max(dMin, Math.min(dMax, cur.temperature_2m));
          const dotPct = ((clamped - weekMin) / weekSpan) * 100;
          dotHtml = `<div class="day-range-dot" style="left: ${dotPct.toFixed(1)}%;"></div>`;
        }

        const hiddenClass = !state.showAllDays && idx >= 3 ? "hidden-day" : "";

        return `
          <div class="day-row ${hiddenClass}">
            <span class="day-name">${label}</span>
            <div>${renderMiniIcon(dayMeta.kind)}</div>
            <span class="day-min">${fmtTemp(dMin)}</span>
            <div class="day-range-track">
              <div class="day-range-fill" style="left: ${leftPct.toFixed(1)}%; width: ${widthPct.toFixed(1)}%;"></div>
              ${dotHtml}
            </div>
            <span class="day-max">${fmtTemp(dMax)}</span>
          </div>
        `;
      })
      .join("");

    // Keep multi-day toggle button synced with state
    document.getElementById("multiday-toggle-text").textContent = state.showAllDays ? "Show less" : "Show more";
    document.getElementById("multiday-toggle-icon").style.transform = state.showAllDays ? "rotate(180deg)" : "rotate(0deg)";

    // 4. Bento Grid (8 Cards)
    // Card 1: Feels like
    const feelsC = cur.apparent_temperature;
    const actualC = cur.temperature_2m;
    const diff = Math.round(
      state.unit === "fahrenheit" ? ((feelsC - actualC) * 9) / 5 : feelsC - actualC
    );
    document.getElementById("val-feels").textContent = fmtTemp(feelsC, true);
    document.getElementById("sub-feels").textContent =
      diff === 0 ? "Same as actual" : `Δ ${diff > 0 ? "+" + diff : diff}°`;

    const actualPct = Math.max(6, Math.min(94, ((actualC + 10) / 55) * 100));
    const feelsPct = Math.max(6, Math.min(94, ((feelsC + 10) / 55) * 100));
    document.getElementById("dot-actual-temp").style.left = `${actualPct.toFixed(1)}%`;
    document.getElementById("dot-feels-temp").style.left = `${feelsPct.toFixed(1)}%`;

    // Card 2: UV index
    const rawUv = hourly.uv_index ? hourly.uv_index[nowIdx] : daily.uv_index_max[0];
    const uv = Math.max(0, Math.round(rawUv || 0));
    document.getElementById("val-uv").textContent = uv;
    let uvLabel = "Low";
    if (uv >= 11) uvLabel = "Extreme";
    else if (uv >= 8) uvLabel = "Very High";
    else if (uv >= 6) uvLabel = "High";
    else if (uv >= 3) uvLabel = "Moderate";
    document.getElementById("sub-uv").textContent = uvLabel;
    document.getElementById("fill-uv").style.width = `${Math.min(100, Math.max(8, (uv / 11) * 100))}%`;

    // Card 3: Humidity
    const hum = Math.round(cur.relative_humidity_2m || 0);
    document.getElementById("val-humidity").textContent = `${hum}%`;
    document.getElementById("fill-humidity").style.width = `${Math.max(0, Math.min(100, hum))}%`;

    // Card 4: Wind
    const windKmh = cur.wind_speed_10m || 0;
    const windVal =
      state.unit === "fahrenheit"
        ? `${Math.round(windKmh * 0.621371)} mph`
        : `${Math.round(windKmh)} km/h`;
    const windDeg = ((cur.wind_direction_10m || 0) % 360 + 360) % 360;
    document.getElementById("val-wind").textContent = windVal;
    document.getElementById("sub-wind").textContent = degToCompass(windDeg);
    document.getElementById("wind-compass-arrow").style.transform = `rotate(${windDeg}deg)`;

    // Card 5: Pressure
    const pressHpa = Math.round(cur.surface_pressure || 1013);
    document.getElementById("val-pressure").textContent = pressHpa;
    let pressCat = "Normal";
    if (pressHpa > 1020) pressCat = "High";
    else if (pressHpa < 1005) pressCat = "Low";
    document.getElementById("sub-pressure").textContent = `hPa · ${pressCat}`;
    const pressPct = Math.max(6, Math.min(94, ((pressHpa - 980) / 60) * 100));
    document.getElementById("dot-pressure").style.left = `${pressPct.toFixed(1)}%`;

    // Card 6: Visibility
    const visMeters = hourly.visibility ? hourly.visibility[nowIdx] : 10000;
    const visKm = (visMeters ?? 10000) / 1000;
    const visDisplay =
      state.unit === "fahrenheit"
        ? (visKm * 0.621371).toFixed(1)
        : visKm >= 10
        ? Math.round(visKm)
        : visKm.toFixed(1);
    const visUnit = state.unit === "fahrenheit" ? "mi" : "km";
    let visCat = "Good";
    if (visKm >= 15) visCat = "Clear";
    else if (visKm < 2) visCat = "Poor";
    else if (visKm < 5) visCat = "Moderate";
    document.getElementById("val-visibility").textContent = visDisplay;
    document.getElementById("sub-visibility").textContent = `${visUnit} · ${visCat}`;
    const visPct = Math.max(8, Math.min(94, (visKm / 24) * 100));
    document.getElementById("dot-visibility").style.left = `${visPct.toFixed(1)}%`;

    // Card 7: Sunrise & Sunset
    const riseStr = (daily.sunrise[0] || "T06:00").split("T")[1];
    const setStr = (daily.sunset[0] || "T18:00").split("T")[1];
    document.getElementById("val-sunrise").textContent = riseStr;
    document.getElementById("val-sunset").textContent = setStr;

    const toMins = (t) => {
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const riseM = toMins(riseStr);
    const setM = toMins(setStr);
    const curM = toMins((cur.time || "T12:00").split("T")[1]);
    const diffM = Math.max(0, setM - riseM);
    document.getElementById("sub-daylight").textContent = `${Math.floor(diffM / 60)}h ${diffM % 60}m`;

    const isNightSolar = curM < riseM || curM > setM;
    let tRatio = 0.5;
    if (curM <= riseM) tRatio = 0;
    else if (curM >= setM) tRatio = 1;
    else tRatio = (curM - riseM) / Math.max(1, diffM);

    // Quadratic Bezier point M 10 42 Q 80 -6 150 42
    const sx = (1 - tRatio) * (1 - tRatio) * 10 + 2 * (1 - tRatio) * tRatio * 80 + tRatio * tRatio * 150;
    const sy = (1 - tRatio) * (1 - tRatio) * 42 + 2 * (1 - tRatio) * tRatio * -6 + tRatio * tRatio * 42;
    const sunDot = document.getElementById("solar-sun-dot");
    sunDot.setAttribute("transform", `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
    sunDot.style.opacity = isNightSolar ? "0.45" : "1";

    const arcEl = document.getElementById("solar-progress-arc");
    const arcLen = typeof arcEl.getTotalLength === "function" ? arcEl.getTotalLength() : 159;
    arcEl.setAttribute("stroke-dasharray", arcLen.toFixed(1));
    arcEl.setAttribute("stroke-dashoffset", (arcLen * (1 - tRatio)).toFixed(1));

    // Card 8: Dew point
    const dewC = cur.dew_point_2m ?? cur.temperature_2m - (100 - hum) / 5;
    document.getElementById("val-dew").textContent = fmtTemp(dewC, true);
    let dewComfort = "Comfortable";
    if (dewC < 10) dewComfort = "Dry";
    else if (dewC >= 16 && dewC <= 20) dewComfort = "Slightly humid";
    else if (dewC > 20) dewComfort = "Humid";
    document.getElementById("sub-dew").textContent = dewComfort;
    const dewPct = Math.max(8, Math.min(94, ((dewC + 5) / 35) * 100));
    document.getElementById("dot-dew").style.left = `${dewPct.toFixed(1)}%`;
  }

  function applyTheme(code, isDay) {
    const themeBtn = document.getElementById("theme-btn");
    if (themeBtn) {
      themeBtn.textContent = `Sky: ${THEME_LABELS[state.themeMode] || "Auto"}`;
    }

    if (state.themeMode !== "auto") {
      document.body.setAttribute("data-theme", state.themeMode);
      return;
    }
    if (isDay === 0) {
      document.body.setAttribute("data-theme", "night");
    } else if (code >= 51) {
      document.body.setAttribute("data-theme", "rain");
    } else {
      document.body.setAttribute("data-theme", "warm");
    }
  }

  /* ------------------------------------------------------------------------
     9. SEARCH POPOVER & KEYBOARD NAVIGATION
     ------------------------------------------------------------------------ */
  const cityBtn = document.getElementById("city-btn");
  const searchPopover = document.getElementById("search-popover");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");

  function openSearch() {
    closeAbout();
    searchPopover.classList.add("open");
    cityBtn.setAttribute("aria-expanded", "true");
    searchInput.focus();
    searchInput.select();
  }

  function closeSearch() {
    searchPopover.classList.remove("open");
    cityBtn.setAttribute("aria-expanded", "false");
    state.searchActiveIdx = -1;
  }

  function selectCity(chosen) {
    if (!chosen) return;
    state.city = {
      name: chosen.name,
      country: chosen.country || "",
      latitude: chosen.latitude,
      longitude: chosen.longitude
    };
    localStorage.setItem(STORAGE_CITY, JSON.stringify(state.city));
    closeSearch();
    searchInput.value = "";
    searchResults.innerHTML = "";
    state.searchItems = [];
    fetchWeather();
  }

  function highlightSearchItem(idx) {
    const buttons = searchResults.querySelectorAll(".search-item");
    if (!buttons.length) return;
    state.searchActiveIdx = ((idx % buttons.length) + buttons.length) % buttons.length;
    buttons.forEach((b, i) => b.classList.toggle("active", i === state.searchActiveIdx));
    buttons[state.searchActiveIdx].scrollIntoView({ block: "nearest" });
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
    state.searchActiveIdx = -1;

    if (q.length < 2) {
      state.searchItems = [];
      searchResults.innerHTML = "";
      return;
    }

    searchResults.innerHTML = `<div class="search-status">Searching…</div>`;

    debounceTimer = setTimeout(async () => {
      if (state.searchAbort) state.searchAbort.abort();
      state.searchAbort = new AbortController();
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`,
          { signal: state.searchAbort.signal }
        );
        if (!res.ok) throw new Error("Geocode failed");
        const json = await res.json();
        const items = json.results || [];
        state.searchItems = items;

        if (!items.length) {
          searchResults.innerHTML = `<div class="search-status">No matching cities found</div>`;
          return;
        }

        searchResults.innerHTML = items
          .map(
            (it, i) => `
            <button type="button" class="search-item" role="option" data-idx="${i}">
              <span>${escapeHtml(it.name)}</span>
              <small>${escapeHtml([it.admin1, it.country].filter(Boolean).join(", "))}</small>
            </button>`
          )
          .join("");

        searchResults.querySelectorAll(".search-item").forEach((btn) => {
          btn.addEventListener("click", () => {
            selectCity(items[Number(btn.dataset.idx)]);
          });
        });
      } catch (err) {
        if (err.name !== "AbortError") {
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
        const idx = state.searchActiveIdx >= 0 ? state.searchActiveIdx : 0;
        selectCity(state.searchItems[idx]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearch();
      cityBtn.focus();
    }
  });

  /* ------------------------------------------------------------------------
     10. HOURLY DESKTOP SCROLL ENHANCEMENTS (BUTTONS, WHEEL, DRAG)
     ------------------------------------------------------------------------ */
  const hourlyScrollEl = document.getElementById("hourly-scroll");
  const hourlyPrevBtn = document.getElementById("hourly-prev-btn");
  const hourlyNextBtn = document.getElementById("hourly-next-btn");

  if (hourlyPrevBtn && hourlyNextBtn && hourlyScrollEl) {
    hourlyPrevBtn.addEventListener("click", () => {
      hourlyScrollEl.scrollBy({ left: -288, behavior: "smooth" });
    });
    hourlyNextBtn.addEventListener("click", () => {
      hourlyScrollEl.scrollBy({ left: 288, behavior: "smooth" });
    });

    // Vertical mouse wheel scrolls hourly strip horizontally on desktop
    hourlyScrollEl.addEventListener(
      "wheel",
      (e) => {
        if (state.detectedDevice !== "desktop") return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          const maxScroll = hourlyScrollEl.scrollWidth - hourlyScrollEl.clientWidth;
          if (maxScroll > 0) {
            e.preventDefault();
            hourlyScrollEl.scrollLeft += e.deltaY;
          }
        }
      },
      { passive: false }
    );

    // Click-and-drag scrolling on desktop
    let isDragging = false;
    let dragStartX = 0;
    let scrollStartLeft = 0;

    hourlyScrollEl.addEventListener("mousedown", (e) => {
      if (state.detectedDevice !== "desktop" || e.button !== 0) return;
      isDragging = true;
      dragStartX = e.pageX;
      scrollStartLeft = hourlyScrollEl.scrollLeft;
      hourlyScrollEl.classList.add("dragging");
    });

    window.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      hourlyScrollEl.scrollLeft = scrollStartLeft - (e.pageX - dragStartX);
    });

    window.addEventListener("mouseup", () => {
      if (!isDragging) return;
      isDragging = false;
      hourlyScrollEl.classList.remove("dragging");
    });
  }

  /* ------------------------------------------------------------------------
     11. OTHER CONTROLS (GPS, UNITS, REFRESH, MULTI-DAY, THEME, LAYOUT)
     ------------------------------------------------------------------------ */
  document.getElementById("gps-btn").addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by this browser.");
      return;
    }
    const refreshBtn = document.getElementById("refresh-btn");
    refreshBtn.classList.add("spinning");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let name = "Current Location";
        let country = "";
        try {
          const r = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          if (r.ok) {
            const g = await r.json();
            name = g.city || g.locality || g.principalSubdivision || "Current Location";
            country = g.countryName || "";
          }
        } catch (_) {}
        state.city = { name, country, latitude, longitude };
        localStorage.setItem(STORAGE_CITY, JSON.stringify(state.city));
        fetchWeather();
      },
      (err) => {
        refreshBtn.classList.remove("spinning");
        if (err && err.code === 1) {
          showToast("Location permission denied.");
        } else {
          showToast("Unable to determine your current location.");
        }
      },
      { timeout: 8000 }
    );
  });

  // °C / °F Unit Switch
  document.getElementById("unit-btn").addEventListener("click", () => {
    state.unit = state.unit === "celsius" ? "fahrenheit" : "celsius";
    localStorage.setItem(STORAGE_UNIT, state.unit);
    document.getElementById("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";
    if (state.data) renderUI();
  });

  // Refresh Button
  document.getElementById("refresh-btn").addEventListener("click", fetchWeather);

  // Multi-day Show more / Show less toggle (Mobile)
  document.getElementById("multiday-toggle-btn").addEventListener("click", () => {
    state.showAllDays = !state.showAllDays;
    document.getElementById("multiday-toggle-text").textContent = state.showAllDays ? "Show less" : "Show more";
    document.getElementById("multiday-toggle-icon").style.transform = state.showAllDays ? "rotate(180deg)" : "rotate(0deg)";
    document.querySelectorAll("#multiday-list .day-row").forEach((row, idx) => {
      if (idx >= 3) row.classList.toggle("hidden-day", !state.showAllDays);
    });
  });

  // Sky Atmosphere Cycle Button
  document.getElementById("theme-btn").addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(state.themeMode) + 1) % THEMES.length];
    state.themeMode = next;
    localStorage.setItem(STORAGE_THEME, next);
    const cur = state.data && state.data.current;
    applyTheme(cur ? cur.weather_code : 1, cur ? cur.is_day : 1);
  });

  // Layout Auto / Desktop / Mobile Cycle Button
  document.getElementById("layout-btn").addEventListener("click", () => {
    const next = LAYOUT_MODES[(LAYOUT_MODES.indexOf(state.layoutMode) + 1) % LAYOUT_MODES.length];
    state.layoutMode = next;
    localStorage.setItem(STORAGE_LAYOUT, next);
    applyLayoutMode();
  });

  // Reactive Auto Desktop Detection on Resize / Pointer Change
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyLayoutMode, 90);
  });
  if (typeof finePointerMql.addEventListener === "function") {
    finePointerMql.addEventListener("change", applyLayoutMode);
  }

  /* ------------------------------------------------------------------------
     12. ABOUT DEVELOPER MODAL (i BUTTON)
     ------------------------------------------------------------------------ */
  const infoBtn = document.getElementById("info-btn");
  const aboutOverlay = document.getElementById("about-overlay");
  const aboutCloseBtn = document.getElementById("about-close-btn");
  const aboutAvatarImg = document.getElementById("about-avatar-img");

  if (aboutAvatarImg) {
    aboutAvatarImg.addEventListener("error", () => {
      aboutAvatarImg.parentElement.classList.add("avatar-error");
    });
  }

  function openAbout() {
    closeSearch();
    aboutOverlay.classList.add("open");
    aboutOverlay.setAttribute("aria-hidden", "false");
    infoBtn.setAttribute("aria-expanded", "true");
    document.body.classList.add("modal-open");
    aboutCloseBtn.focus();
  }

  function closeAbout() {
    const wasOpen = aboutOverlay.classList.contains("open");
    aboutOverlay.classList.remove("open");
    aboutOverlay.setAttribute("aria-hidden", "true");
    infoBtn.setAttribute("aria-expanded", "false");
    document.body.classList.remove("modal-open");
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
     13. GLOBAL KEYBOARD SHORTCUTS (DESKTOP-FRIENDLY)
     ------------------------------------------------------------------------ */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (aboutOverlay.classList.contains("open")) {
        closeAbout();
        return;
      }
      if (searchPopover.classList.contains("open")) {
        closeSearch();
        return;
      }
    }

    const activeTag = document.activeElement && document.activeElement.tagName;
    const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearch();
      return;
    }

    if (isTyping || aboutOverlay.classList.contains("open")) return;

    if (e.key === "/") {
      e.preventDefault();
      openSearch();
    } else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      fetchWeather();
    } else if (e.key.toLowerCase() === "u" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      document.getElementById("unit-btn").click();
    }
  });

  /* ------------------------------------------------------------------------
     14. INITIAL LAUNCH
     ------------------------------------------------------------------------ */
  applyLayoutMode();
  applyTheme(1, 1);
  fetchWeather();
})();
