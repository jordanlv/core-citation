<div align="center">

<img src="icons/icon128.png" alt="ScholarRank logo" width="84" height="84" />

# ScholarRank

**Instant CORE (A\*–C) & SCImago SJR (Q1–Q4) venue rankings directly on Google Scholar profiles.**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/core%C2%B7citation-%E2%80%94-scholar-c/mepodlabalbjceipcafhdmcpjlpficjd)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox%20Add--ons-Install-FF7139?style=for-the-badge&logo=firefox&logoColor=white)](https://addons.mozilla.org/en-US/firefox/addon/core-citation/)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a?style=for-the-badge)](LICENSE)
[![100% Local](https://img.shields.io/badge/Privacy-100%25%20Local-0f172a?style=for-the-badge)](PRIVACY.md)

</div>

---

## Why ScholarRank?

Citation counts and h-index only tell part of the story. In Computer Science and related fields, a **CORE A\* conference**, a **Q1 journal**, an **unranked workshop**, and an **arXiv preprint** carry very different weight — yet Google Scholar mixes them all together.

**ScholarRank** embeds a clean, interactive ranking bar directly above the publications table on every Google Scholar author profile, combining conference and journal rankings in one place — **instantly, offline, and with zero tracking**.

---

## Key Features

- **Unified Ranking Bar (`Conferences` | `Journals` | `Preprints & Other`)**
  - **Conferences**: CORE `A*`, `A`, `B`, `C`, plus `National` conferences and `Unranked` conferences/workshops.
  - **Journals**: Official SCImago SJR `Q1`, `Q2`, `Q3`, `Q4`, and `N/A` quartiles.
  - **Preprints & Other**: Automatically separates `arXiv`, `HAL`, `bioRxiv`, `medRxiv`, `SSRN`, and `Under Review` entries from theses, books, and other items.
- **True Historical Rankings (by Publication Year)**
  - Every paper is ranked using the **CORE edition (2008–2026)** and **SCImago SJR quartile (1999–2025)** active in its actual publication year — with a one-click option in the popup to switch to latest rankings.
- **Instant Client-Side Sorting (Zero Page Reloads)**
  - Sort any profile by **Rank**, **Cited by**, **Year**, or **Title** (ascending/descending) right from the Google Scholar table header without reloading the page.
- **Auto-Load Full Profiles & Session Cache**
  - Automatically expands Google Scholar's *"Show more"* pagination (configurable in the popup) and caches visited profiles in your browser session for instant navigation.
- **Interactive Filtering, Time-Range Histogram & CSV Export**
  - Click any bar segment to filter publications live, narrow by publication years with the dual-handle histogram slider, click any badge to override edge cases across all profiles, or export the classified list to CSV.

---

## Datasets & Privacy

| Source | Coverage | Scope |
|---|---|---|
| **CORE / ICORE** ([portal.core.edu.au](https://portal.core.edu.au/conf-ranks/)) | 2008–2026 | 1,865+ ranked conferences (`A*`, `A`, `B`, `C`) |
| **SCImago SJR** (Official CSVs) | 1999–2025 | 39,544 ranked journals (`Q1`–`Q4`) |
| **National Conferences** | Curated | Major national CS conferences (e.g., FR/DE/IT/ES…) |
| **External API calls / Tracking** | **None** | **100% local in-browser execution** |

All datasets are bundled directly inside the extension. No account, no analytics, no data ever leaves your browser. See [PRIVACY.md](PRIVACY.md).

> **Note**: Venue rankings provide quick context — they never replace actually reading the papers.
>
> **Tip**: If you previously installed *ExCITATION*, disable it on Google Scholar to avoid overlapping ranking bars.

---

## Installation

- **Chrome / Edge / Brave / Arc**: Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/core%C2%B7citation-%E2%80%94-scholar-c/mepodlabalbjceipcafhdmcpjlpficjd)
- **Firefox**: Install from [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/core-citation/)

<details>
<summary>Manual installation (Developer Mode)</summary>

1. Clone or download this repository.
2. Open `chrome://extensions/` (or `about:debugging#/runtime/this-firefox` in Firefox).
3. Enable **Developer mode** and click **Load unpacked** (select the repository folder).
4. Open any Google Scholar author profile.

</details>

---

<div align="center">

Built by [Jordan Levy](https://jordanlv.github.io/) · Released under the [MIT License](LICENSE)

</div>
