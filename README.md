<div align="center">

<h1>SkyBound</h1>

<p>Soft-glass weather dashboard powered by Open-Meteo with live air quality, lunar tracking, and automatic mobile and desktop layouts.</p>

<p>
  <a href="https://mgxarnab.github.io/SkyBound/">
    <img src="https://img.shields.io/badge/Launch_SkyBound-0ea5e9?style=for-the-badge&logo=githubpages&logoColor=white" alt="Launch SkyBound" />
  </a>
</p>

<p>
  <a href="#changelog">
    <img src="https://img.shields.io/badge/Version-2.0.0-b91c1c?style=flat-square&labelColor=0a221c" alt="Version 2.0.0" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square&labelColor=0f172a" alt="MIT License" />
  </a>
</p>

<p>
  <a href="#preview">Preview</a> &middot;
  <a href="#features">Features</a> &middot;
  <a href="#keyboard-shortcuts">Shortcuts</a> &middot;
  <a href="#usage">Usage</a> &middot;
  <a href="#changelog">Changelog</a>
</p>

</div>

> [!NOTE]
> **Christmas is here.** SkyBound `v2.0.0` introduces the new Christmas theme and hidden holiday Easter eggs across the app. Wishing everyone a Merry Christmas.

## Preview

<p align="center">
  <img src="assets/preview.png" alt="SkyBound Preview 1" width="48%" />
  &nbsp;
  <img src="assets/preview-2.png" alt="SkyBound Preview 2" width="48%" />
</p>

<p align="center">
  <img src="assets/preview-3.png" alt="SkyBound Preview 3" width="48%" />
  &nbsp;
  <img src="assets/preview-4.png" alt="SkyBound Preview 4" width="48%" />
</p>

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111827" alt="JavaScript" />
  <img src="https://img.shields.io/badge/Open--Meteo_API-0284c7?style=for-the-badge&logo=icloud&logoColor=white" alt="Open-Meteo API" />
  <img src="https://img.shields.io/badge/Zero_Dependencies-10b981?style=for-the-badge&labelColor=0f172a" alt="Zero Dependencies" />
</p>

## Features

- **Adaptive Soft-Glass UI:** Automatically switches between a vertical mobile stack and a 2-column desktop bento dashboard (`Auto`, `Desktop`, `Mobile`).
- **Five Reactive Sky Themes:** `Night`, `Warm`, `Icy Day`, `Rain`, and the new `Christmas` theme with pre-paint hydration and zero flash on load.
- **24-Hour Forecast:** Scrollable timeline with weather icons, precipitation probabilities, smooth SVG trend curve, and desktop wheel/drag controls.
- **Multi-Day Forecast (`Line` / `List`):** Toggle between dual high/low temperature curves and range bars, plus an expandable daily breakdown.
- **Live Air Quality:** Real-time US AQI score, EPA guidance, spectrum bar, and expandable `PM2.5`, `PM10`, `O3`, `NO2`, `SO2`, and `CO` breakdown.
- **9-Tile Telemetry Grid:** UV index, feels like, humidity, wind direction with compass, pressure, visibility, dew point, cloud cover, and rain probability.
- **Solar & Lunar Tracking:** Daylight progress arc with sunrise/sunset times alongside timezone-accurate moon illumination, phase disk, moonrise, and moonset.
- **Resilient & Fast:** Cache-first repeat loads, parallel weather and AQI fetching, race-free GPS lookup, visibility-aware auto-refresh, and `prefers-reduced-motion` support.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| <kbd>/</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd> | Open city search |
| <kbd>U</kbd> | Switch between `°C` and `°F` |
| <kbd>R</kbd> | Refresh live weather and AQI |
| <kbd>Esc</kbd> | Close search popover or modal |

## Usage

Launch the app directly in your browser — no installation or API key required:

<p>
  <a href="https://mgxarnab.github.io/SkyBound/">
    <img src="https://img.shields.io/badge/Launch_SkyBound-0ea5e9?style=for-the-badge&logo=githubpages&logoColor=white" alt="Launch SkyBound" />
  </a>
</p>

<details>
<summary><strong>Repository Structure</strong></summary>

```text
SkyBound/
├── assets/
│   ├── preview.png
│   ├── preview-2.png
│   ├── preview-3.png
│   └── preview-4.png
├── index.html   # Layout markup, inline favicon, pre-paint layout & theme hydration
├── style.css    # Soft-glass design tokens, 5 themes, responsive mobile & desktop grids
├── script.js    # Open-Meteo weather & AQI client, moon math, charts, Easter eggs
├── README.md    # Documentation and release notes
└── LICENSE      # MIT License
```

</details>

## Changelog

### v2.0.0 — Christmas Update

Christmas is here!

- Added the new **Christmas** theme.
- Added hidden Christmas **Easter eggs** throughout the app.

Wishing everyone a Merry Christmas!

---

<div align="center">

<p><sub>Version 2.0.0 &middot; Released under the <a href="LICENSE">MIT License</a> &middot; Weather and air quality data provided by <a href="https://open-meteo.com/">Open-Meteo</a></sub></p>

</div>
