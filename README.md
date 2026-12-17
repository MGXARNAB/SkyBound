<div align="center">

# SkyBound

**A zero-dependency, hardware-accelerated Liquid Glass weather web app powered by Open-Meteo.**

<p>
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

- **Liquid Glass Interface** — Translucent glass surfaces with adaptive sky themes (Warm, Icy Day, Rain, and Night).
- **Live Forecasts** — 24-hour temperature trend curve and an expandable 7-day outlook.
- **Atmospheric Telemetry** — Feels Like, UV Index, Humidity, Wind Compass, Pressure, Visibility, Sunrise/Sunset arc, and Dew Point.
- **Instant Search & GPS** — Global city autocomplete, one-tap geolocation, and `°C`/`°F` unit switching.

## Repository Structure

```text
SkyBound/
├── assets/
│   ├── preview.png
│   ├── preview-2.png
│   ├── preview-3.png
│   └── preview-4.png
├── index.html      # App layout and About modal
├── style.css       # Liquid Glass design system and themes
├── script.js       # Open-Meteo integration and UI logic
├── LICENSE         # MIT License
└── README.md       # Project documentation
```

## Deployment

SkyBound requires no build tools or API keys. **GitHub Pages** is the recommended way to host it:

1. Fork or clone this repository.
2. Open **Settings > Pages**.
3. Under **Build and deployment**, select the `main` branch and `/ (root)` directory, then click **Save**.
4. Access your live app at `https://<your-username>.github.io/SkyBound/`.

---

<div align="center">
  Built by <a href="https://github.com/MGXARNAB">@MGXARNAB</a> · Licensed under the <a href="LICENSE">MIT License</a>
</div>