# CORE·CITATION

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/core%C2%B7citation-%E2%80%94-scholar-c/mepodlabalbjceipcafhdmcpjlpficjd)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue.svg)](manifest.json)

A Chrome extension that adds an interactive venue ranking bar directly above the publications list on Google Scholar profiles — combining **CORE conference rankings**, **SCImago SJR journal quartiles**, **national conferences**, and **preprints**.

## Features

- **Grouped Ranking Bar** (`Conferences` | `Journals` | `Preprints & Other`):
  - **Conferences**: CORE `A*`, `A`, `B`, `C` (1,865 conferences across historical CORE 2008–2023 and ICORE 2026 from [portal.core.edu.au](https://portal.core.edu.au/conf-ranks/)), plus `National` and `Unranked` conferences/workshops.
  - **Journals**: `Q1`, `Q2`, `Q3`, `Q4`, and `N/A` (39,200+ journals from SCImago SJR 1999–2025 + CORE 2020).
  - **Preprints & Other**: Automatically separates unpublished preprints (`arXiv`, `HAL`, `bioRxiv`, `medRxiv`, `SSRN`, `Under Review`) from other items (theses, books, local events).
- **Historical Rankings by Publication Year**: Each paper is ranked using the CORE edition (2008–2026) and SCImago SJR quartile (1999–2025) active at the time of its publication.
- **Auto-Load All Publications**: Automatically expands Google Scholar's *"Show more"* pagination (configurable in the extension popup, with one-click stop) so full author profiles load effortlessly.
- **Interactive Filtering & Instant Sorting**: Hover any segment for cumulative citation summaries, click a segment to filter the Google Scholar table live, and sort instantly client-side by **Rank**, **Cited by**, **Year**, or **Title** (ascending/descending) right in the Scholar table header without reloading the page.
- **Per-Paper Badges & Venue-Wide Overrides**: Click any publication badge to manually reclassify a conference/journal across all profiles, or let truncated venues resolve automatically and cache locally.
- **Options & Export**: Filter by publication year with an interactive dual-handle histogram slider, export classified publications to CSV, and configure global display settings from the extension popup.
- **100% Local & Private**: All CORE and SJR datasets run locally inside the extension with zero tracking or external API calls. See [PRIVACY.md](PRIVACY.md).

## Installation

### From Chrome Web Store
Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/core%C2%B7citation-%E2%80%94-scholar-c/mepodlabalbjceipcafhdmcpjlpficjd).

### Manual Installation (Developer Mode)
1. Clone or download this repository.
2. Open `chrome://extensions/` in Chrome (or any Chromium-based browser).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned folder.
5. Open any Google Scholar author profile.

## License

[MIT](LICENSE)
