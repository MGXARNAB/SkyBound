/* ==========================================================================
   script.js – Vanilla JS + Live Open-Meteo Telemetry
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     1. STATE & CONFIGURATION
     ------------------------------------------------------------------------ */
  const STORAGE_UNIT = "skybound_v2_unit";
  const STORAGE_CITY = "skybound_v2_city";

  const state = {
    unit: localStorage.getItem(STORAGE_UNIT) || "celsius",
    city: loadCity() || {
      name: "New Delhi",
      country: "India",
      latitude: 28.6139,
      longitude: 77.2090
    },
    data: null,
    showAllDays: false,
    themeMode: "auto", // 'auto' | 'warm' | 'icy-day' | 'Night'
    weatherAbort: null,
    searchAbort: null
  };

  function loadCity() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_CITY));
      if (parsed && typeof parsed.latitude === "number") return parsed;
    } catch (_) {}
    return null;
  }

  /* ------------------------------------------------------------------------
     2. 3D VOLUMETRIC SVG WEATHER ICONS (HERO + MINI)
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
    return { label: "Fair", kind: "fair" };
  }

  /* Large 3D Volumetric Hero Illustration (Matches Scalloped Sun + Soft 3D Cloud in Screenshot) */
  function renderHeroIllustration(kind) {
    const sunBadge = `
      <defs>
        <radialGradient id="heroSunGrad" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stop-color="#ffd43b"/>
          <stop offset="55%" stop-color="#f59f00"/>
          <stop offset="100%" stop-color="#e67700"/>
        </radialGradient>
        <linearGradient id="heroCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="65%" stop-color="#f4eee8"/>
          <stop offset="100%" stop-color="#dfd5cd"/>
        </linearGradient>
        <linearGradient id="darkCloudGrad" x1="20%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#cbd5e1"/>
          <stop offset="100%" stop-color="#64748b"/>
        </linearGradient>
      </defs>
      <!-- Scalloped 8-lobe Volumetric Sun -->
      <path d="M100,22 C110,22 117,29 126,29 C136,29 144,37 144,47 C144,56 151,63 151,73 C151,83 144,90 144,99 C144,109 136,117 126,117 C117,117 110,124 100,124 C90,124 83,117 74,117 C64,117 56,109 56,99 C56,90 49,83 49,73 C49,63 56,56 56,47 C56,37 64,29 74,29 C83,29 90,22 100,22 Z"
        transform="translate(-12, 10) scale(1.12)" fill="url(#heroSunGrad)"/>
    `;

    const cloudFront = `
      <g transform="translate(8, 12)">
        <path d="M84,132 L134,132 C146,132 156,122 156,110 C156,99 148,90 137,89 C135,74 122,63 106,63 C91,63 79,73 76,87 C67,88 60,96 60,106 C60,120 71,132 84,132 Z"
          fill="url(#heroCloudGrad)"/>
        <circle cx="110" cy="88" r="24" fill="#ffffff" fill-opacity="0.55"/>
      </g>
    `;

    if (kind === "sun") {
      return `<svg class="hero-emblem-svg" viewBox="0 0 200 180">${sunBadge}</svg>`;
    }
    if (kind === "moon" || kind === "cloudy-night") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          <defs>
            <linearGradient id="moonHero" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fde047"/>
              <stop offset="100%" stop-color="#f59e0b"/>
            </linearGradient>
          </defs>
          <path d="M122,115 A46,46 0 0,1 76,69 A46,46 0 0,1 83,44 A48,48 0 1,0 142,108 A45,45 0 0,1 122,115 Z" fill="url(#moonHero)"/>
          ${kind === "cloudy-night" ? sunBadge.split("<!--")[0] + cloudFront : ""}
        </svg>`;
    }
    if (kind === "rain" || kind === "storm") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${sunBadge}
          ${cloudFront}
          <g stroke="#38bdf8" stroke-width="4" stroke-linecap="round">
            <line x1="90" y1="148" x2="84" y2="164"/>
            <line x1="112" y1="148" x2="106" y2="166"/>
            <line x1="134" y1="148" x2="128" y2="164"/>
          </g>
          ${kind === "storm" ? `<polygon points="112,126 98,148 110,148 104,170 126,144 113,144" fill="#facc15"/>` : ""}
        </svg>`;
    }
    if (kind === "cloud" || kind === "fog") {
      return `
        <svg class="hero-emblem-svg" viewBox="0 0 200 180">
          ${sunBadge.split("<!--")[0]}
          <g transform="translate(-18, -14) scale(1.05)" opacity="0.7">${cloudFront}</g>
          ${cloudFront}
        </svg>`;
    }
    return `<svg class="hero-emblem-svg" viewBox="0 0 200 180">${sunBadge}${cloudFront}</svg>`;
  }

  /* Mini Volumetric Icon for Hourly & Multi-day Rows */
  function renderMiniIcon(kind) {
    const uid = Math.random().toString(36).slice(2, 6);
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
    if (kind === "moon" || kind === "cloudy-night") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M23,23 A9,9 0 0,1 14,14 A9,9 0 0,1 15.5,9 A9.5,9.5 0 1,0 27,21.5 A9,9 0 0,1 23,23 Z" fill="#f59e0b"/>
        </svg>`;
    }
    if (kind === "cloud" || kind === "fog") {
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
    if (kind === "rain" || kind === "storm") {
      return `
        <svg width="28" height="28" viewBox="0 0 36 36">
          <path d="M11,23 L25,23 C28,23 30.5,20.5 30.5,17.5 C30.5,14.8 28.5,12.5 25.8,12.2 C25.2,8.5 22,5.5 18,5.5 C14.2,5.5 11,8 10.2,11.5 C7.8,11.9 6,14 6,16.5 C6,20.1 8.2,23 11,23 Z" fill="#94a3b8"/>
          <line x1="13" y1="26" x2="11.5" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
          <line x1="18.5" y1="26" x2="17" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
          <line x1="24" y1="26" x2="22.5" y2="30" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>
        </svg>`;
    }
    // Default "Fair" (Sun + Volumetric White Cloud matching screenshot)
    return `
      <svg width="28" height="28" viewBox="0 0 36 36">
        <circle cx="15" cy="15" r="8" fill="#f59f00"/>
        <path d="M13,26 L26,26 C28.8,26 31,23.8 31,21 C31,18.5 29.2,16.5 26.8,16.2 C26.2,12.8 23.2,10.2 19.6,10.2 C16.2,10.2 13.4,12.5 12.7,15.7 C10.6,16 9,17.8 9,20 C9,23.3 10.8,26 13,26 Z" fill="#f8f4f0" stroke="rgba(0,0,0,0.06)" stroke-width="0.6"/>
      </svg>`;
  }

  /* ------------------------------------------------------------------------
     3. FORMATTING HELPERS
     ------------------------------------------------------------------------ */
  function fmtTemp(c, withUnit = false) {
    if (c === null || c === undefined || isNaN(c)) return "--°";
    const val = state.unit === "fahrenheit" ? (c * 9) / 5 + 32 : c;
    const r = Math.round(val);
    return withUnit ? `${r}°${state.unit === "fahrenheit" ? "F" : "C"}` : `${r}°`;
  }

  function degToCompass(deg) {
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    return dirs[Math.round((deg || 0) / 22.5) % 16];
  }

  /* ------------------------------------------------------------------------
     4. FAST OPEN-METEO FETCH WITH ABORTCONTROLLER
     ------------------------------------------------------------------------ */
  async function fetchWeather() {
    if (state.weatherAbort) state.weatherAbort.abort();
    state.weatherAbort = new AbortController();

    const refreshBtn = document.getElementById("refresh-btn");
    refreshBtn.classList.add("spinning");

    const { latitude, longitude } = state.city;
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,dew_point_2m` +
      `&hourly=temperature_2m,weather_code,visibility,uv_index,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max` +
      `&timezone=auto&forecast_days=7`;

    try {
      const res = await fetch(url, { signal: state.weatherAbort.signal });
      if (!res.ok) throw new Error("Network error");
      state.data = await res.json();
      renderUI();
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("Weather fetch error:", err);
      }
    } finally {
      refreshBtn.classList.remove("spinning");
    }
  }

  /* ------------------------------------------------------------------------
     5. SINGLE-PASS DOM RENDERING (ZERO LAYOUT THRASHING)
     ------------------------------------------------------------------------ */
  function renderUI() {
    const d = state.data;
    if (!d || !d.current) return;

    const cur = d.current;
    const hourly = d.hourly;
    const daily = d.daily;

    // Apply Sky Theme
    applyTheme(cur.weather_code, cur.is_day);

    // Top Bar
    document.getElementById("city-name-label").textContent = state.city.name;
    document.getElementById("unit-btn").textContent = state.unit === "fahrenheit" ? "°F" : "°C";

    // Find current hour index in hourly array
    let nowIdx = 0;
    if (hourly && hourly.time && cur.time) {
      const prefix = cur.time.slice(0, 13);
      const found = hourly.time.findIndex((t) => t.startsWith(prefix));
      if (found !== -1) nowIdx = found;
    }

    // 1. Hero Section
    const meta = getWeatherMeta(cur.weather_code, cur.is_day);
    document.getElementById("hero-temp").textContent = fmtTemp(cur.temperature_2m, true);
    document.getElementById("hero-condition").textContent = meta.label;
    document.getElementById("hero-low").textContent = fmtTemp(daily.temperature_2m_min[0]);
    document.getElementById("hero-high").textContent = fmtTemp(daily.temperature_2m_max[0]);
    document.getElementById("hero-emblem").innerHTML = renderHeroIllustration(meta.kind);

    // 2. Hourly Forecast (Start 1 hour before Now if possible so 2nd item is 'Now' like screenshot)
    const startH = Math.max(0, nowIdx - 1);
    const countH = 24;
    const hourSlice = [];
    for (let i = 0; i < countH && startH + i < hourly.time.length; i++) {
      const idx = startH + i;
      const iso = hourly.time[idx];
      const hourNum = iso.split("T")[1].split(":")[0];
      hourSlice.push({
        temp: hourly.temperature_2m[idx],
        code: hourly.weather_code[idx],
        isDay: hourly.is_day ? hourly.is_day[idx] : 1,
        label: idx === nowIdx ? "Now" : hourNum,
        isNow: idx === nowIdx
      });
    }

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

    // Smooth SVG Trend Line underneath hourly columns
    const colW = 68;
    const totalW = hourSlice.length * colW;
    const svgH = 32;
    const hTemps = hourSlice.map((x) => x.temp);
    const minHT = Math.min(...hTemps);
    const maxHT = Math.max(...hTemps);
    const spanHT = Math.max(1, maxHT - minHT);

    const pts = hourSlice.map((h, i) => {
      const x = i * colW + colW / 2;
      const y = svgH - 6 - ((h.temp - minHT) / spanHT) * (svgH - 14);
      return { x, y };
    });

    let dPath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      dPath += ` C ${midX} ${pts[i].y}, ${midX} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }

    const curveSvg = document.getElementById("hourly-curve-svg");
    curveSvg.setAttribute("viewBox", `0 0 ${totalW} ${svgH}`);
    curveSvg.innerHTML = `<path d="${dPath}" fill="none" stroke="var(--accent-terracotta)" stroke-opacity="0.75" stroke-width="2" stroke-linecap="round"/>`;

    // 3. Multi-day Forecast (3 visible by default, 7 when expanded)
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

    // 4. Bento Grid (8 Cards)
    // Card 1: Feels like
    const feelsC = cur.apparent_temperature;
    const actualC = cur.temperature_2m;
    const diff = Math.round(
      state.unit === "fahrenheit" ? ((feelsC - actualC) * 9) / 5 : feelsC - actualC
    );
    document.getElementById("val-feels").textContent = fmtTemp(feelsC, true);
    document.getElementById("sub-feels").textContent = `Δ ${diff >= 0 ? "+" + diff : diff}°`;

    const actualPct = Math.max(6, Math.min(94, ((actualC + 10) / 55) * 100));
    const feelsPct = Math.max(6, Math.min(94, ((feelsC + 10) / 55) * 100));
    document.getElementById("dot-actual-temp").style.left = `${actualPct.toFixed(1)}%`;
    document.getElementById("dot-feels-temp").style.left = `${feelsPct.toFixed(1)}%`;

    // Card 2: UV index
    const rawUv = hourly.uv_index ? hourly.uv_index[nowIdx] : daily.uv_index_max[0];
    const uv = Math.max(0, Math.round(rawUv || 0));
    document.getElementById("val-uv").textContent = uv;
    let uvLabel = "Low";
    if (uv >= 8) uvLabel = "Very High";
    else if (uv >= 5) uvLabel = "High";
    else if (uv >= 3) uvLabel = "Moderate";
    document.getElementById("sub-uv").textContent = uvLabel;
    document.getElementById("fill-uv").style.width = `${Math.min(100, Math.max(8, (uv / 11) * 100))}%`;

    // Card 3: Humidity
    const hum = Math.round(cur.relative_humidity_2m || 0);
    document.getElementById("val-humidity").textContent = `${hum}%`;
    document.getElementById("fill-humidity").style.width = `${hum}%`;

    // Card 4: Wind
    const windKmh = cur.wind_speed_10m || 0;
    const windVal = state.unit === "fahrenheit" ? `${Math.round(windKmh * 0.621371)} mph` : `${Math.round(windKmh)} km/h`;
    const windDeg = cur.wind_direction_10m || 0;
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
    const visKm = visMeters / 1000;
    const visDisplay = state.unit === "fahrenheit" ? (visKm * 0.621371).toFixed(1) : (visKm >= 10 ? Math.round(visKm) : visKm.toFixed(1));
    const visUnit = state.unit === "fahrenheit" ? "mi" : "km";
    let visCat = "Good";
    if (visKm >= 15) visCat = "Clear";
    else if (visKm < 4) visCat = "Moderate";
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
      return h * 60 + (m || 0);
    };
    const riseM = toMins(riseStr);
    const setM = toMins(setStr);
    const curM = toMins((cur.time || "T12:00").split("T")[1]);
    const diffM = Math.max(0, setM - riseM);
    document.getElementById("sub-daylight").textContent = `${Math.floor(diffM / 60)}h ${diffM % 60}m`;

    let tRatio = 0.5;
    if (curM <= riseM) tRatio = 0.05;
    else if (curM >= setM) tRatio = 0.95;
    else tRatio = (curM - riseM) / Math.max(1, diffM);

    // Quadratic Bezier point M 10 42 Q 80 -6 150 42
    const sx = (1 - tRatio) * (1 - tRatio) * 10 + 2 * (1 - tRatio) * tRatio * 80 + tRatio * tRatio * 150;
    const sy = (1 - tRatio) * (1 - tRatio) * 42 + 2 * (1 - tRatio) * tRatio * -6 + tRatio * tRatio * 42;
    document.getElementById("solar-sun-dot").setAttribute("transform", `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`);
    document.getElementById("solar-progress-arc").setAttribute("stroke-dashoffset", (170 - tRatio * 170).toFixed(1));

    // Card 8: Dew point
    const dewC = cur.dew_point_2m ?? (cur.temperature_2m - (100 - hum) / 5);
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
     6. EVENT LISTENERS (SEARCH, GEOLOCATION, UNITS, MULTI-DAY EXPAND)
     ------------------------------------------------------------------------ */
  const cityBtn = document.getElementById("city-btn");
  const searchPopover = document.getElementById("search-popover");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");

  cityBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    searchPopover.classList.toggle("open");
    if (searchPopover.classList.contains("open")) {
      searchInput.focus();
    }
  });

  document.addEventListener("click", (e) => {
    if (!searchPopover.contains(e.target) && e.target !== cityBtn) {
      searchPopover.classList.remove("open");
    }
  });

  let debounceTimer = null;
  searchInput.addEventListener("input", (e) => {
    const q = e.target.value.trim();
    clearTimeout(debounceTimer);
    if (q.length < 2) {
      searchResults.innerHTML = "";
      return;
    }
    debounceTimer = setTimeout(async () => {
      if (state.searchAbort) state.searchAbort.abort();
      state.searchAbort = new AbortController();
      try {
        const res = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`,
          { signal: state.searchAbort.signal }
        );
        const json = await res.json();
        const items = json.results || [];
        searchResults.innerHTML = items
          .map(
            (it, i) => `
            <button type="button" class="search-item" data-idx="${i}">
              <span>${it.name}</span>
              <small>${[it.admin1, it.country].filter(Boolean).join(", ")}</small>
            </button>`
          )
          .join("");

        searchResults.querySelectorAll(".search-item").forEach((btn) => {
          btn.addEventListener("click", () => {
            const chosen = items[Number(btn.dataset.idx)];
            state.city = {
              name: chosen.name,
              country: chosen.country || "",
              latitude: chosen.latitude,
              longitude: chosen.longitude
            };
            localStorage.setItem(STORAGE_CITY, JSON.stringify(state.city));
            searchPopover.classList.remove("open");
            searchInput.value = "";
            searchResults.innerHTML = "";
            fetchWeather();
          });
        });
      } catch (_) {}
    }, 200);
  });

  // GPS Current Location
  document.getElementById("gps-btn").addEventListener("click", () => {
    if (!navigator.geolocation) return;
    const refreshBtn = document.getElementById("refresh-btn");
    refreshBtn.classList.add("spinning");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let name = "Current Location";
        try {
          const r = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          const g = await r.json();
          name = g.city || g.locality || g.principalSubdivision || "Current Location";
        } catch (_) {}
        state.city = { name, country: "", latitude, longitude };
        localStorage.setItem(STORAGE_CITY, JSON.stringify(state.city));
        fetchWeather();
      },
      () => {
        refreshBtn.classList.remove("spinning");
      },
      { timeout: 8000 }
    );
  });

  // °C / °F Unit Switch
  document.getElementById("unit-btn").addEventListener("click", () => {
    state.unit = state.unit === "celsius" ? "fahrenheit" : "celsius";
    localStorage.setItem(STORAGE_UNIT, state.unit);
    renderUI();
  });

  // Refresh Button
  document.getElementById("refresh-btn").addEventListener("click", fetchWeather);

  // Multi-day Show more / Show less toggle
  document.getElementById("multiday-toggle-btn").addEventListener("click", () => {
    state.showAllDays = !state.showAllDays;
    document.getElementById("multiday-toggle-text").textContent = state.showAllDays ? "Show less" : "Show more";
    document.getElementById("multiday-toggle-icon").style.transform = state.showAllDays ? "rotate(180deg)" : "rotate(0deg)";
    document.querySelectorAll("#multiday-list .day-row").forEach((row, idx) => {
      if (idx >= 3) row.classList.toggle("hidden-day", !state.showAllDays);
    });
  });

  // Sky Atmosphere Cycle Button (Auto / Warm / Icy-Day / Night)
  const themes = ["auto", "warm", "icy-day", "night"];
  document.getElementById("theme-btn").addEventListener("click", (e) => {
    const next = themes[(themes.indexOf(state.themeMode) + 1) % themes.length];
    state.themeMode = next;
    e.target.textContent = `Sky: ${next.charAt(0).toUpperCase() + next.slice(1)}`;
    if (state.data && state.data.current) {
      applyTheme(state.data.current.weather_code, state.data.current.is_day);
    }
  });

  /* ------------------------------------------------------------------------
     7. ABOUT ME MODAL (i BUTTON)
     ------------------------------------------------------------------------ */
  const infoBtn = document.getElementById("info-btn");
  const aboutOverlay = document.getElementById("about-overlay");
  const aboutCloseBtn = document.getElementById("about-close-btn");

  function openAbout() {
    searchPopover.classList.remove("open");
    aboutOverlay.classList.add("open");
    aboutOverlay.setAttribute("aria-hidden", "false");
    infoBtn.setAttribute("aria-expanded", "true");
  }

  function closeAbout() {
    aboutOverlay.classList.remove("open");
    aboutOverlay.setAttribute("aria-hidden", "true");
    infoBtn.setAttribute("aria-expanded", "false");
  }

  infoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openAbout();
  });

  aboutCloseBtn.addEventListener("click", closeAbout);

  aboutOverlay.addEventListener("click", (e) => {
    if (e.target === aboutOverlay) closeAbout();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && aboutOverlay.classList.contains("open")) {
      closeAbout();
    }
  });

  // Initial Launch
  fetchWeather();
})();
