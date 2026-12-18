# Privacy Policy — CORE·CITATION

**Last updated:** December 17, 2026

CORE·CITATION is a local browser extension that displays publication venue rankings on Google Scholar profile pages.

## Data Collection & Transmission

- **Zero personal data collected:** CORE·CITATION does not collect, log, sell, or transmit any personal information, browsing history, or Google Scholar profile data to any external server or third party.
- **100% local classification:** All historical CORE conference rankings (`portal.core.edu.au`, 2008–2026) and SCImago journal quartile rankings (`SJR`, 1999–2025) are bundled locally inside the extension package. No third-party API calls are made.
- **Same-origin Google Scholar lookups:** When *"Auto-resolve incomplete venues"* is enabled (configurable in the extension popup) or when the user clicks *"Fetch full venue (Scholar)"*, the extension requests the corresponding Google Scholar citation page directly from Google Scholar (rate-limited and cached locally) solely to read untruncated venue names.

## Local Storage Usage (`chrome.storage`)

CORE·CITATION uses Chrome's built-in `storage` permission exclusively to store:
- Display preferences (`chrome.storage.sync`): auto-load all publications, auto-resolve incomplete venues, Preprints/Other visibility, and row badges toggle.
- User overrides & local venue cache (`chrome.storage.local`): manual venue/paper reclassifications set by the user and locally cached untruncated venue names.

No stored data is ever shared outside your browser.

## Contact

For questions or issues, please open an issue on the project's GitHub repository.
