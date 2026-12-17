<div align="center">

# SkyBound

**A zero-dependency, hardware-accelerated Frosted Glass weather web app powered by Open-Meteo.**

<p>
  <img src="https://img.shields.io/badge/Version-v1.1.0-8c4f43?style=flat-square" alt="Version v1.1.0" />
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/API-Open--Meteo-38bdf8?style=flat-square" alt="Open-Meteo API" />
  <img src="https://img.shields.io/badge/License-MIT-black?style=flat-square" alt="MIT License" />
</p>

<p>
  <a href="https://mgxarnab.github.io/SkyBound/"><strong>Live Demo</strong></a> ·
  <a href="https://github.com/MGXARNAB/SkyBound/issues">Report Bug</a>
</p>

</div>

---

## Preview

<div align="center">
  <img src="assets/preview.png" alt="SkyBound Preview 1" width="22%" />
  <img src="assets/preview-2.png" alt="SkyBound Preview 2" width="22%" />
  <img src="assets/preview-3.png" alt="SkyBound Preview 3" width="22%" />
  <img src="assets/preview-4.png" alt="SkyBound Preview 4" width="22%" />
</div>

## Features

- **Adaptive Frosted Glass UI** — Auto-switches between a mobile stack and a 2-column desktop Bento dashboard with dynamic sky themes (*Warm, Icy Day, Rain, Night*).
- **Live Forecasts** — Smooth 24-hour temperature curve and 7-day temperature range outlook.
- **Atmospheric Telemetry** — Feels Like, UV Index, Humidity, Wind Compass, Pressure, Visibility, Sunrise/Sunset arc, and Dew Point.
- **Fast Controls** — Global city autocomplete, one-tap GPS, `°C`/`°F` toggle, and desktop keyboard shortcuts (`/`, `Ctrl+K`, `U`, `R`, `Esc`).

## Changelog

### `v1.1.0`
- **Desktop Mode & Auto-Detection** — Added Dekstop UI. Adaptive 2-column desktop Bento dashboard with instant pre-paint detection and a `View: Auto` footer toggle.
- **Desktop Navigation** — Added keyboard shortcuts (`/` or `Ctrl+K` search, `U` units, `R` refresh, `Esc` close) plus wheel, drag, and button scrolling for hourly forecasts.
- **Bug Fixes & Polish** — Added dedicated snow, fog, storm, and night icons; fixed solar arc alignment; persisted sky themes; added offline/GPS toast alerts; and escaped search results.

### `v1.0.0`
- Initial release with mobile Frosted Glass UI, live Open-Meteo forecasts, 8 metric widgets, and GPS/city search.

## How to Use

1. Open **[SkyBound Live](https://mgxarnab.github.io/SkyBound/)** in any browser—no installation required.
2. Click the **location pill** (or press `/` on desktop) to search any city, or tap the **GPS icon** for your current location.
3. Use the top bar to switch `°C`/`°F`, refresh data, or open **About Developer** (`i`).
4. Click **View: Auto** or **Sky: Auto** in the footer to manually switch layouts or sky themes.

## Repository Structure

```text
SkyBound/
├── assets/
│   ├── preview.png
│   ├── preview-2.png
│   ├── preview-3.png
│   └── preview-4.png
├── index.html      # Adaptive layout and About Developer modal
├── style.css       # Frosted Glass design system, themes, and desktop Bento grid
├── script.js       # Open-Meteo telemetry, auto-detection, and shortcuts
├── LICENSE         # MIT License
└── README.md       # Project documentation
```

---

<div align="center">
  Built by <a href="https://github.com/MGXARNAB">@MGXARNAB</a> · Licensed under the <a href="LICENSE">MIT License</a>
</div>