/* global chrome, CoreCitationClassifier */
(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    rankByYear: true,
    autoLoadAll: true,
    showPreprint: true,
    showOther: true,
    showRowBadges: true,
  };

  const MAX_ENRICH_PER_VISIT = 6;
  const ENRICH_DELAY_MS = 1100;
  const ENRICH_NONE_SENTINEL = '__NONE__';
  const SESSION_CACHE_KEY = 'cr_profile_cache_v1';
  const MAX_CACHED_PROFILES = 10;

  const BADGE_STYLES = {
    CORE_A_STAR: { bg: '#16a34a', fg: '#ffffff' },
    CORE_A: { bg: '#65c466', fg: '#0f2912' },
    CORE_B: { bg: '#f5b82e', fg: '#3a2600' },
    CORE_C: { bg: '#f9844a', fg: '#3b1500' },
    JOURNAL: { bg: '#0ea5e9', fg: '#ffffff' },
    JOURNAL_Q1: { bg: '#0284c7', fg: '#ffffff' },
    JOURNAL_Q2: { bg: '#38bdf8', fg: '#062c43' },
    JOURNAL_Q3: { bg: '#7dd3fc', fg: '#0c354c' },
    JOURNAL_Q4: { bg: '#bae6fd', fg: '#0c354c' },
    JOURNAL_NA: { bg: '#93c5fd', fg: '#172554' },
    NATIONAL: { bg: '#a78bfa', fg: '#1f1047' },
    CONF_UNRANKED: { bg: '#d6ccc2', fg: '#3a2e25' },
    PREPRINT: { bg: '#94a3b8', fg: '#ffffff' },
    OTHER: { bg: '#e5e7eb', fg: '#374151' },
  };

  const OVERRIDE_OPTIONS = [
    { key: 'CORE_A_STAR', label: 'CORE A*' },
    { key: 'CORE_A', label: 'CORE A' },
    { key: 'CORE_B', label: 'CORE B' },
    { key: 'CORE_C', label: 'CORE C' },
    { key: 'NATIONAL', label: 'National' },
    { key: 'CONF_UNRANKED', label: 'Unranked Conf' },
    { key: 'JOURNAL_Q1', label: 'Journal Q1' },
    { key: 'JOURNAL_Q2', label: 'Journal Q2' },
    { key: 'JOURNAL_Q3', label: 'Journal Q3' },
    { key: 'JOURNAL_Q4', label: 'Journal Q4' },
    { key: 'PREPRINT', label: 'Preprint' },
    { key: 'OTHER', label: 'Other' },
  ];

  const isExtension = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL;

  function detectInitialSort() {
    const params = new URLSearchParams(window.location.search);
    const sb = (params.get('sortby') || '').toLowerCase();
    if (sb === 'pubdate') return { field: 'year', dir: 'desc' };
    if (sb === 'title') return { field: 'title', dir: 'asc' };
    return { field: 'citations', dir: 'desc' };
  }

  const initialSort = detectInitialSort();

  const state = {
    index: null,
    settings: { ...DEFAULT_SETTINGS },
    overrides: {}, // paperId -> categoryKey (used for empty-venue papers)
    venueOverrides: {}, // normalizedVenueKey -> categoryKey (applies across all profiles)
    enrichedVenues: {}, // paperId -> full venue string (for empty-venue papers)
    enrichedTruncated: {}, // normalizedTruncatedVenue -> full venue string (shared across all papers & authors)
    papers: [], // parsed row objects
    yearRange: null, // null = full span, or [startYear, endYear]
    activeFilters: new Set(), // selected category keys (multi-select)
    sortField: initialSort.field, // 'citations' | 'year' | 'rank' | 'title'
    sortDir: initialSort.dir, // 'desc' | 'asc'
    userChangedSort: false,
    sortHeaderBound: false,
    optionsOpen: false,
    loadingAll: false,
    autoLoadTriggered: false,
    enriching: false,
    enrichedThisVisit: 0,
    observer: null,
    rendering: false,
    tooltipEl: null,
    overridePopEl: null,
  };

  function loadStorage() {
    return new Promise((resolve) => {
      if (isExtension && chrome.storage) {
        chrome.storage.sync.get(DEFAULT_SETTINGS, (syncData) => {
          state.settings = { ...DEFAULT_SETTINGS, ...syncData };
          chrome.storage.local.get(
            { overrides: {}, venueOverrides: {}, enrichedVenues: {}, enrichedTruncated: {} },
            (localData) => {
              state.overrides = localData.overrides || {};
              state.venueOverrides = localData.venueOverrides || {};
              state.enrichedVenues = localData.enrichedVenues || {};
              state.enrichedTruncated = localData.enrichedTruncated || {};
              resolve();
            }
          );
        });
      } else {
        try {
          const s = JSON.parse(localStorage.getItem('cr_settings') || '{}');
          const o = JSON.parse(localStorage.getItem('cr_overrides') || '{}');
          const vo = JSON.parse(localStorage.getItem('cr_venue_overrides') || '{}');
          state.settings = { ...DEFAULT_SETTINGS, ...s };
          state.overrides = o || {};
          state.venueOverrides = vo || {};
        } catch (_) {
          // ignore
        }
        resolve();
      }
    });
  }

  function saveOverrides() {
    if (isExtension && chrome.storage) {
      chrome.storage.local.set({
        overrides: state.overrides,
        venueOverrides: state.venueOverrides,
        enrichedVenues: state.enrichedVenues,
        enrichedTruncated: state.enrichedTruncated,
      });
    } else {
      try {
        localStorage.setItem('cr_overrides', JSON.stringify(state.overrides));
        localStorage.setItem('cr_venue_overrides', JSON.stringify(state.venueOverrides));
      } catch (_) {}
    }
  }

  async function loadDatasets() {
    if (window.__CORE_CITATION_PRELOADED__) {
      const pre = window.__CORE_CITATION_PRELOADED__;
      state.index = CoreCitationClassifier.buildIndex(pre.coreConfs, pre.journals, pre.nationalConfs);
      return;
    }
    const base = isExtension
      ? (p) => chrome.runtime.getURL(p)
      : (p) => `../${p}`;

    const [coreConfs, journals, nationalConfs] = await Promise.all([
      fetch(base('data/core_confs.json')).then((r) => r.json()),
      fetch(base('data/journals.json')).then((r) => r.json()),
      fetch(base('data/national_confs.json')).then((r) => r.json()),
    ]);
    state.index = CoreCitationClassifier.buildIndex(coreConfs, journals, nationalConfs);
  }

  function getProfileUserId() {
    try {
      return new URLSearchParams(window.location.search).get('user') || '';
    } catch (_) {
      return '';
    }
  }

  function readSessionCache() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeSessionCache(cache) {
    try {
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(cache));
    } catch (_) {
      // If quota exceeded, evict oldest entries and retry once
      const keys = Object.keys(cache).sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0));
      while (keys.length > 2) {
        delete cache[keys.shift()];
      }
      try {
        window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(cache));
      } catch (_) {}
    }
  }

  function saveProfileToSessionCache() {
    const userId = getProfileUserId();
    if (!userId || !state.papers.length) return;
    const rows = state.papers.map((p) => {
      const citLink = p.row.querySelector('td.gsc_a_c a.gsc_a_ac');
      return {
        id: p.id,
        title: p.title,
        href: p.href,
        authors: p.authors,
        rawVenue: p.rawVenue,
        citations: p.citations,
        citHref: citLink ? citLink.getAttribute('href') || '' : '',
        year: p.year,
      };
    });
    const cache = readSessionCache();
    cache[userId] = {
      ts: Date.now(),
      complete: !hasMorePublications(),
      rows,
    };
    // Enforce LRU cap
    const keys = Object.keys(cache).sort((a, b) => (cache[b].ts || 0) - (cache[a].ts || 0));
    keys.slice(MAX_CACHED_PROFILES).forEach((k) => delete cache[k]);
    writeSessionCache(cache);
  }

  function restoreProfileFromSessionCache() {
    const userId = getProfileUserId();
    if (!userId) return false;
    const cache = readSessionCache();
    const entry = cache[userId];
    if (!entry || !Array.isArray(entry.rows) || !entry.rows.length) return false;

    const tbody = document.getElementById('gsc_a_b');
    if (!tbody) return false;

    const existingRows = Array.from(tbody.querySelectorAll('tr.gsc_a_tr'));
    if (entry.rows.length <= existingRows.length) return Boolean(entry.complete);

    const hasCheckboxes = Boolean(tbody.querySelector('td.gsc_a_x'));
    const existingIds = new Set(
      existingRows.map((row) => {
        const t = row.querySelector('a.gsc_a_at');
        return extractPaperId(row, t ? t.textContent.trim() : '');
      })
    );

    const frag = document.createDocumentFragment();
    let added = 0;
    for (const item of entry.rows) {
      if (existingIds.has(item.id)) continue;
      const cells = [];
      if (hasCheckboxes) {
        cells.push(el('td', { className: 'gsc_a_x' }));
      }
      const venueNode = el('div', { className: 'gs_gray' });
      if (item.rawVenue) {
        venueNode.appendChild(document.createTextNode(item.rawVenue));
      }
      cells.push(
        el('td', { className: 'gsc_a_t' }, [
          el('a', { className: 'gsc_a_at', href: item.href || '#', text: item.title }),
          el('div', { className: 'gs_gray', text: item.authors }),
          venueNode,
        ]),
        el('td', { className: 'gsc_a_c' }, [
          el('a', {
            className: 'gsc_a_ac gs_ibl',
            href: item.citHref || null,
            text: item.citations > 0 ? String(item.citations) : '',
          }),
        ]),
        el('td', { className: 'gsc_a_y' }, [
          el('span', {
            className: 'gsc_a_h gsc_a_hc gs_ibl',
            text: item.year ? String(item.year) : '',
          }),
        ])
      );
      frag.appendChild(el('tr', { className: 'gsc_a_tr' }, cells));
      added++;
    }

    if (added > 0) {
      disconnectObserver();
      tbody.appendChild(frag);
      if (entry.complete) {
        const moreBtn = document.getElementById('gsc_bpf_more');
        if (moreBtn) moreBtn.disabled = true;
      }
      connectObserver();
    }

    // Refresh LRU timestamp
    entry.ts = Date.now();
    writeSessionCache(cache);
    return Boolean(entry.complete);
  }

  function extractPaperId(row, title) {
    const link = row.querySelector('a.gsc_a_at');
    const href = link ? link.getAttribute('href') || '' : '';
    const m = href.match(/citation_for_view=([^&]+)/);
    if (m) return decodeURIComponent(m[1]);
    return 't:' + CoreCitationClassifier.normalizeText(title).slice(0, 80);
  }

  function getVenueOverrideKey(rawVenue) {
    const cleaned = CoreCitationClassifier.cleanVenueString(rawVenue).clean;
    if (!cleaned) return '';
    const norm = CoreCitationClassifier.normalizeText(cleaned)
      .replace(/\b(?:19|20)\d{2}\b/g, '')
      .replace(/\b\d+(?:st|nd|rd|th)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return norm.length >= 3 ? norm : '';
  }

  function parseRows() {
    const tbody = document.getElementById('gsc_a_b');
    if (!tbody) return [];
    const rows = Array.from(tbody.querySelectorAll('tr.gsc_a_tr'));
    const parsed = [];

    rows.forEach((row, idx) => {
      if (!row.dataset.crOrigIdx) {
        row.dataset.crOrigIdx = String(idx);
      }
      const titleEl = row.querySelector('a.gsc_a_at');
      const title = titleEl ? titleEl.textContent.trim() : '';
      const href = titleEl ? titleEl.getAttribute('href') || '' : '';
      const grays = row.querySelectorAll('td.gsc_a_t div.gs_gray');
      const authors = grays[0] ? grays[0].textContent.trim() : '';
      const venueEl = grays[1] || null;

      // Extract clean raw venue text from native Scholar nodes only (ignores badges injected by ExCITATION or other extensions)
      let rawVenue = '';
      if (venueEl) {
        rawVenue = Array.from(venueEl.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE || (n.nodeType === Node.ELEMENT_NODE && n.classList.contains('gs_oph')))
          .map((n) => n.textContent)
          .join('')
          .trim();
      }

      const citEl = row.querySelector('td.gsc_a_c a.gsc_a_ac');
      const citations = citEl ? parseInt(citEl.textContent.replace(/\D/g, ''), 10) || 0 : 0;

      const yearEl = row.querySelector('td.gsc_a_y span.gsc_a_h');
      const year = yearEl ? parseInt(yearEl.textContent.replace(/\D/g, ''), 10) || null : null;

      const id = extractPaperId(row, title);
      const rawParsed = CoreCitationClassifier.cleanVenueString(rawVenue);
      const truncatedKey = rawParsed.isTruncated ? getVenueOverrideKey(rawVenue) : '';
      const cachedByTrunc = truncatedKey ? state.enrichedTruncated[truncatedKey] : null;
      const cachedById = state.enrichedVenues[id];
      const effectiveVenue =
        (cachedByTrunc && cachedByTrunc !== ENRICH_NONE_SENTINEL ? cachedByTrunc : null) ||
        (cachedById && cachedById !== ENRICH_NONE_SENTINEL ? cachedById : null) ||
        rawVenue;
      const venueKey = getVenueOverrideKey(effectiveVenue);
      const overrideKey = (venueKey && state.venueOverrides[venueKey]) || state.overrides[id] || null;
      const classification = CoreCitationClassifier.classifyVenue(effectiveVenue, state.index, overrideKey, {
        pubYear: year,
        rankByYear: Boolean(state.settings.rankByYear),
      });

      parsed.push({
        id,
        row,
        venueEl,
        title,
        href,
        authors,
        rawVenue: effectiveVenue,
        venueKey,
        truncatedKey,
        citations,
        year,
        classification,
        origIdx: parseInt(row.dataset.crOrigIdx, 10),
      });
    });

    state.papers = parsed;
    return parsed;
  }

  function getActiveCategories() {
    return CoreCitationClassifier.CATEGORIES;
  }

  function getPaperCategoryKey(paper) {
    return paper.classification.detailedCategory;
  }

  function getYearBounds() {
    const years = state.papers.map((p) => p.year).filter(Boolean);
    if (!years.length) return null;
    return { min: Math.min(...years), max: Math.max(...years) };
  }

  function getEffectiveYearRange() {
    const bounds = getYearBounds();
    if (!bounds) return null;
    if (!state.yearRange) return [bounds.min, bounds.max];
    const s = Math.max(bounds.min, Math.min(bounds.max, state.yearRange[0]));
    const e = Math.max(s, Math.min(bounds.max, state.yearRange[1]));
    return [s, e];
  }

  function getFilteredPapersByYear() {
    const range = getEffectiveYearRange();
    if (!range) return state.papers;
    const [start, end] = range;
    const bounds = getYearBounds();
    if (bounds && start <= bounds.min && end >= bounds.max) return state.papers;
    return state.papers.filter((p) => p.year && p.year >= start && p.year <= end);
  }

  function renderRowBadges() {
    state.papers.forEach((p) => {
      if (!p.venueEl) return;
      const existing = p.venueEl.querySelector('.cr-row-badge');
      if (existing) existing.remove();

      if (!state.settings.showRowBadges) return;

      const cls = p.classification;
      const st = BADGE_STYLES[cls.detailedCategory] || BADGE_STYLES.OTHER;

      const badge = document.createElement('span');
      badge.className = p.rawVenue ? 'cr-row-badge' : 'cr-row-badge cr-badge-solo';
      badge.style.backgroundColor = st.bg;
      badge.style.color = st.fg;
      badge.textContent = cls.badgeLabel;
      badge.title = `${cls.detail}\nClick to manually reclassify`;
      badge.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openOverridePopover(p, badge);
      });
      p.venueEl.appendChild(badge);
    });
  }

  function setSort(field) {
    if (state.sortField === field) {
      state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
    } else {
      state.sortField = field;
      state.sortDir = field === 'title' ? 'asc' : 'desc';
    }
    state.userChangedSort = true;
    updateHeaderSortUI();
    applyTableFilterAndSort();
  }

  function updateHeaderSortUI() {
    const headerRow = document.getElementById('gsc_a_trh');
    if (!headerRow) return;

    const titleWrap = headerRow.querySelector('#gsc_a_ta');
    const rankBtn = headerRow.querySelector('#cr-th-rank');
    const citTh = headerRow.querySelector('th.gsc_a_c');
    const yearTh = headerRow.querySelector('th.gsc_a_y');

    headerRow.querySelectorAll('.cr-sort-arrow').forEach((el) => el.remove());

    const arrow = state.sortDir === 'asc' ? '▲' : '▼';

    function setElState(el, isActive, appendTarget) {
      if (!el) return;
      el.classList.toggle('cr-th-active', isActive);
      el.classList.toggle('cr-th-clickable', !isActive);
      if (isActive && appendTarget) {
        const sp = document.createElement('span');
        sp.className = 'cr-sort-arrow';
        sp.textContent = arrow;
        appendTarget.appendChild(sp);
      }
    }

    setElState(titleWrap, state.sortField === 'title', titleWrap ? titleWrap.querySelector('a') || titleWrap : null);
    setElState(rankBtn, state.sortField === 'rank', rankBtn);

    // For th.gsc_a_c (which has dir="rtl" and .gs_nph/.gs_oph divs), attach arrow inside visible label div
    if (citTh) {
      citTh.classList.toggle('cr-th-active', state.sortField === 'citations');
      citTh.classList.toggle('cr-th-clickable', state.sortField !== 'citations');
      if (state.sortField === 'citations') {
        const targets = citTh.querySelectorAll('#gsc_a_ca > a, #gsc_a_ca > div');
        (targets.length ? targets : [citTh]).forEach((t) => {
          const sp = document.createElement('span');
          sp.className = 'cr-sort-arrow';
          sp.textContent = arrow;
          t.appendChild(sp);
        });
      }
    }

    if (yearTh) {
      const yTarget = yearTh.querySelector('#gsc_a_ha > a, #gsc_a_ha > div') || yearTh.querySelector('#gsc_a_ha') || yearTh;
      setElState(yearTh, state.sortField === 'year', yTarget);
    }
  }

  function setupTableHeaderSort() {
    const headerRow = document.getElementById('gsc_a_trh');
    if (!headerRow) return;

    // Inject "Rank" sort button in a clean flex wrapper inside th.gsc_a_t (keeps all Scholar owner/mobile buttons intact on the left)
    const titleTh = headerRow.querySelector('th.gsc_a_t');
    if (titleTh && !titleTh.querySelector('#cr-th-rank')) {
      const flexWrap = document.createElement('div');
      flexWrap.className = 'cr-th-t-flex';
      const leftWrap = document.createElement('div');
      leftWrap.className = 'cr-th-t-left';
      while (titleTh.firstChild) {
        leftWrap.appendChild(titleTh.firstChild);
      }
      const rankBtn = document.createElement('button');
      rankBtn.type = 'button';
      rankBtn.id = 'cr-th-rank';
      rankBtn.className = 'cr-th-rank';
      rankBtn.textContent = 'Rank';
      rankBtn.title = 'Sort publications by CORE / SJR rank (no page reload)';
      flexWrap.appendChild(leftWrap);
      flexWrap.appendChild(rankBtn);
      titleTh.appendChild(flexWrap);
    }

    // Neutralize native hrefs on sort header links so Scholar never triggers a reload/XHR wipe
    headerRow.querySelectorAll('#gsc_a_ta a, #gsc_a_ca a, #gsc_a_ha a').forEach((a) => {
      if (a.hasAttribute('href')) {
        a.dataset.crOrigHref = a.getAttribute('href');
        a.removeAttribute('href');
        a.setAttribute('role', 'button');
        a.setAttribute('tabindex', '0');
      }
    });

    if (!state.sortHeaderBound) {
      state.sortHeaderBound = true;

      // Capture-phase interception prevents Google Scholar's native navigation/XHR reload
      headerRow.addEventListener(
        'click',
        (e) => {
          const target = e.target;
          if (!target || !(target instanceof Element)) return;

          if (target.closest('#cr-th-rank')) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            setSort('rank');
            return;
          }

          if (target.closest('th.gsc_a_c')) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            setSort('citations');
            return;
          }

          if (target.closest('th.gsc_a_y')) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            setSort('year');
            return;
          }

          if (target.closest('#gsc_a_ta')) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            setSort('title');
            return;
          }

          // Also intercept Scholar's mobile sort menu links if clicked
          const ddItem = target.closest('#gsc_dd_sort-d a.gs_md_li');
          if (ddItem) {
            const href = ddItem.getAttribute('href') || '';
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            if (href.includes('sortby=pubdate')) setSort('year');
            else if (href.includes('sortby=title')) setSort('title');
            else setSort('citations');
          }
        },
        true
      );
    }

    updateHeaderSortUI();
  }

  function applyTableFilterAndSort() {
    const tbody = document.getElementById('gsc_a_b');
    if (!tbody) return;

    const yearPapersSet = new Set(getFilteredPapersByYear().map((p) => p.id));

    const hasFilters = state.activeFilters.size > 0;
    state.papers.forEach((p) => {
      const catKey = getPaperCategoryKey(p);
      const inYear = yearPapersSet.has(p.id);
      const matchesFilter = !hasFilters || state.activeFilters.has(catKey);
      const hiddenByPreprint = !state.settings.showPreprint && catKey === 'PREPRINT' && !state.activeFilters.has('PREPRINT');
      const hiddenByOther = !state.settings.showOther && catKey === 'OTHER' && !state.activeFilters.has('OTHER');
      const show = inYear && matchesFilter && !hiddenByPreprint && !hiddenByOther;
      p.row.classList.toggle('cr-row-hidden', !show);
    });

    if (!state.userChangedSort) return;

    const dir = state.sortDir === 'asc' ? 1 : -1;
    const ordered = [...state.papers].sort((a, b) => {
      if (state.sortField === 'rank') {
        if (b.classification.rankScore !== a.classification.rankScore) {
          return (a.classification.rankScore - b.classification.rankScore) * dir;
        }
        if (b.citations !== a.citations) return b.citations - a.citations;
        return (b.year || 0) - (a.year || 0);
      }
      if (state.sortField === 'citations') {
        if (a.citations !== b.citations) return (a.citations - b.citations) * dir;
        return (b.year || 0) - (a.year || 0);
      }
      if (state.sortField === 'year') {
        if (a.year == null && b.year == null) return b.citations - a.citations;
        if (a.year == null) return 1;
        if (b.year == null) return -1;
        if (a.year !== b.year) return (a.year - b.year) * dir;
        return b.citations - a.citations;
      }
      if (state.sortField === 'title') {
        return a.title.localeCompare(b.title) * dir;
      }
      return a.origIdx - b.origIdx;
    });

    disconnectObserver();
    const frag = document.createDocumentFragment();
    ordered.forEach((p) => frag.appendChild(p.row));
    tbody.appendChild(frag);
    connectObserver();
  }

  function ensureTooltip() {
    if (!state.tooltipEl) {
      const tip = document.createElement('div');
      tip.className = 'cr-tooltip';
      document.body.appendChild(tip);
      state.tooltipEl = tip;
    }
    return state.tooltipEl;
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'className') node.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k === 'dataset' && typeof v === 'object') Object.assign(node.dataset, v);
        else if (k === 'text') node.textContent = v;
        else node.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (children != null) {
      const list = Array.isArray(children) ? children : [children];
      for (const ch of list) {
        if (ch == null || ch === false) continue;
        node.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
      }
    }
    return node;
  }

  function showTooltip(e, cat, items, pct) {
    const tip = ensureTooltip();
    const totalCit = items.reduce((s, p) => s + p.citations, 0);
    const preview = items.slice(0, 5);

    const listItems = preview.map((p) =>
      el('li', null, [
        `${truncate(p.title, 62)} `,
        el('span', { style: { opacity: '0.7' }, text: `(${p.classification.badgeLabel})` }),
      ])
    );
    if (items.length > 5) {
      listItems.push(el('li', { text: `… and ${items.length - 5} more` }));
    }

    tip.replaceChildren(
      el('div', { className: 'cr-tooltip-head' }, [
        el('span', null, [
          el('span', { className: 'cr-tooltip-swatch', style: { background: cat.color } }),
          cat.fullLabel,
        ]),
        el('span', { text: `${pct}% (${items.length})` }),
      ]),
      el('div', {
        style: { fontSize: '11px', color: '#94a3b8', marginBottom: '4px' },
        text: `${totalCit} total citation${totalCit === 1 ? '' : 's'}`,
      }),
      el('ul', { className: 'cr-tooltip-list' }, listItems),
      el('div', { className: 'cr-tooltip-hint', text: 'Click to filter publications' })
    );

    positionTooltip(e, tip);
    tip.classList.add('cr-visible');
  }

  function positionTooltip(e, tip) {
    const pad = 12;
    const rect = tip.getBoundingClientRect();
    let left = e.clientX + 12;
    let top = e.clientY + 16;
    if (left + rect.width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (top + rect.height > window.innerHeight - pad) {
      top = Math.max(pad, e.clientY - rect.height - 12);
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideTooltip() {
    if (state.tooltipEl) {
      state.tooltipEl.classList.remove('cr-visible');
    }
  }

  function closeOverridePopover() {
    if (state.overridePopEl) {
      state.overridePopEl.remove();
      state.overridePopEl = null;
    }
  }

  function openOverridePopover(paper, anchorEl) {
    closeOverridePopover();
    const pop = document.createElement('div');
    pop.className = 'cr-override-pop';

    const canFetchFull =
      isExtension &&
      paper.href &&
      (paper.classification.isTruncated || !paper.rawVenue) &&
      (!state.enrichedVenues[paper.id] || state.enrichedVenues[paper.id] === ENRICH_NONE_SENTINEL);

    const scopeNote = paper.venueKey
      ? `Applies to all papers in this venue`
      : `Applies to this paper only (empty venue)`;

    const gridBtns = OVERRIDE_OPTIONS.map((opt) => {
      const st = BADGE_STYLES[opt.key] || BADGE_STYLES.OTHER;
      return el('button', {
        type: 'button',
        className: 'cr-override-opt',
        dataset: { key: opt.key },
        style: { background: st.bg, color: st.fg },
        text: opt.label,
      });
    });

    pop.replaceChildren(
      el('div', { className: 'cr-override-title', text: `Reclassify ${paper.venueKey ? 'venue' : 'publication'}` }),
      el('div', { className: 'cr-override-sub' }, [
        el('em', { text: truncate(paper.rawVenue || paper.title, 78) }),
        el('br'),
        el('span', { style: { color: '#0369a1' }, text: scopeNote }),
      ]),
      el('div', { className: 'cr-override-grid' }, gridBtns),
      canFetchFull
        ? el('div', { style: { marginBottom: '7px' } }, [
            el('button', {
              type: 'button',
              className: 'cr-opt-btn',
              id: 'cr-fetch-venue',
              style: { width: '100%' },
              text: 'Fetch full venue (Scholar)',
            }),
          ])
        : null,
      el('div', { className: 'cr-override-actions' }, [
        el('button', { type: 'button', className: 'cr-override-reset', text: 'Auto (reset)' }),
        el('button', { type: 'button', className: 'cr-override-close', text: 'Close' }),
      ])
    );

    pop.querySelectorAll('.cr-override-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (paper.venueKey) {
          state.venueOverrides[paper.venueKey] = btn.dataset.key;
          delete state.overrides[paper.id];
        } else {
          state.overrides[paper.id] = btn.dataset.key;
        }
        saveOverrides();
        closeOverridePopover();
        refreshAll();
      });
    });

    pop.querySelector('.cr-override-reset').addEventListener('click', () => {
      delete state.overrides[paper.id];
      if (paper.venueKey) delete state.venueOverrides[paper.venueKey];
      saveOverrides();
      closeOverridePopover();
      refreshAll();
    });

    pop.querySelector('.cr-override-close').addEventListener('click', closeOverridePopover);

    const fetchBtn = pop.querySelector('#cr-fetch-venue');
    if (fetchBtn) {
      fetchBtn.addEventListener('click', async () => {
        fetchBtn.disabled = true;
        fetchBtn.textContent = 'Loading…';
        try {
          const resp = await fetch(paper.href, { credentials: 'same-origin' });
          const html = await resp.text();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const fields = doc.querySelectorAll('.gs_scl');
          let foundVenue = '';
          fields.forEach((f) => {
            const label = (f.querySelector('.gsc_oci_field')?.textContent || '').toLowerCase();
            if (/conf[eé]rence|journal|revue|source|book|livre|publication/i.test(label) && !/date/i.test(label)) {
              const val = f.querySelector('.gsc_oci_value')?.textContent?.trim();
              if (val && !foundVenue) foundVenue = val;
            }
          });
          if (foundVenue) {
            if (paper.truncatedKey) {
              state.enrichedTruncated[paper.truncatedKey] = foundVenue;
            } else {
              state.enrichedVenues[paper.id] = foundVenue;
            }
            delete state.overrides[paper.id];
            saveOverrides();
            closeOverridePopover();
            refreshAll();
          } else {
            fetchBtn.textContent = 'No venue found';
          }
        } catch (_) {
          fetchBtn.textContent = 'Failed to load';
        }
      });
    }

    document.body.appendChild(pop);
    const rect = anchorEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + popRect.width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popRect.width - 12);
    }
    if (top + popRect.height > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popRect.height - 6);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    state.overridePopEl = pop;
  }

  function hasMorePublications() {
    const moreBtn = document.getElementById('gsc_bpf_more');
    return Boolean(moreBtn && !moreBtn.disabled && moreBtn.offsetParent !== null);
  }

  async function toggleLoadAll() {
    if (state.loadingAll) {
      state.loadingAll = false;
      renderCard();
      return;
    }
    state.loadingAll = true;
    renderCard();

    let safety = 0;
    while (state.loadingAll && safety < 100) {
      safety++;
      const moreBtn = document.getElementById('gsc_bpf_more');
      if (!moreBtn || moreBtn.disabled) break;

      const tbody = document.getElementById('gsc_a_b');
      const beforeCount = tbody ? tbody.querySelectorAll('tr.gsc_a_tr').length : 0;

      moreBtn.click();

      // Wait for Scholar's XHR to append new rows (do NOT abort when moreBtn temporarily disables during fetch!)
      const waitStart = Date.now();
      let grew = false;
      while (state.loadingAll && Date.now() - waitStart < 10000) {
        await new Promise((r) => setTimeout(r, 150));
        const curCount = tbody ? tbody.querySelectorAll('tr.gsc_a_tr').length : 0;
        if (curCount > beforeCount) {
          grew = true;
          break;
        }
      }

      if (!grew || !state.loadingAll) break;
      refreshAll();

      // Wait for Scholar to re-enable #gsc_bpf_more (if more pages remain) plus a polite delay
      const settleStart = Date.now();
      while (state.loadingAll && Date.now() - settleStart < 1500) {
        const curBtn = document.getElementById('gsc_bpf_more');
        if (curBtn && !curBtn.disabled) break;
        await new Promise((r) => setTimeout(r, 120));
      }
      await new Promise((r) => setTimeout(r, 350));
    }

    state.loadingAll = false;
    refreshAll();
    saveProfileToSessionCache();
    scheduleAutoEnrich();
  }

  async function runAutoEnrich() {
    if (!isExtension || state.enriching || state.loadingAll) return;
    if (state.enrichedThisVisit >= MAX_ENRICH_PER_VISIT) return;

    const seenTruncKeys = new Set();
    const candidates = state.papers.filter((p) => {
      if (!p.href || state.overrides[p.id] || (p.venueKey && state.venueOverrides[p.venueKey])) return false;
      if (p.classification.category !== 'OTHER' && p.classification.category !== 'CONF_UNRANKED') return false;
      if (!p.classification.isTruncated && p.rawVenue) return false;
      if (p.truncatedKey) {
        if (Object.prototype.hasOwnProperty.call(state.enrichedTruncated, p.truncatedKey)) return false;
        if (seenTruncKeys.has(p.truncatedKey)) return false; // Fetch each unique truncated venue only once!
        seenTruncKeys.add(p.truncatedKey);
        return true;
      }
      return !Object.prototype.hasOwnProperty.call(state.enrichedVenues, p.id);
    });

    if (!candidates.length) return;

    // Prioritize truncated venues first (highest resolution hit rate), then empty venues
    candidates.sort((a, b) => Number(b.classification.isTruncated) - Number(a.classification.isTruncated));

    state.enriching = true;
    try {
      const remaining = MAX_ENRICH_PER_VISIT - state.enrichedThisVisit;
      const batch = candidates.slice(0, remaining);
      let resolvedAny = false;

      for (const p of batch) {
        if (state.loadingAll) break;
        state.enrichedThisVisit++;
        try {
          const resp = await fetch(p.href, { credentials: 'same-origin' });
          if (!resp.ok || (resp.url && resp.url.includes('/sorry/'))) {
            // Stop immediately on rate-limit or redirect to avoid triggering CAPTCHA
            state.enrichedThisVisit = MAX_ENRICH_PER_VISIT;
            break;
          }
          const html = await resp.text();
          if (/gs_captcha|g-recaptcha|unusual traffic/i.test(html)) {
            state.enrichedThisVisit = MAX_ENRICH_PER_VISIT;
            break;
          }
          const doc = new DOMParser().parseFromString(html, 'text/html');
          let foundVenue = '';
          doc.querySelectorAll('.gs_scl').forEach((f) => {
            const label = (f.querySelector('.gsc_oci_field')?.textContent || '').toLowerCase();
            if (/conf[eé]rence|journal|revue|source|book|livre|publication/i.test(label) && !/date/i.test(label)) {
              const val = f.querySelector('.gsc_oci_value')?.textContent?.trim();
              if (val && !foundVenue) foundVenue = val;
            }
          });
          if (p.truncatedKey) {
            state.enrichedTruncated[p.truncatedKey] = foundVenue || ENRICH_NONE_SENTINEL;
          } else {
            state.enrichedVenues[p.id] = foundVenue || ENRICH_NONE_SENTINEL;
          }
          saveOverrides();
          if (foundVenue) {
            resolvedAny = true;
            parseRows();
            renderRowBadges();
            const card = document.getElementById('cr-ranking-card');
            if (card) renderBarAndFooter(card);
            applyTableFilterAndSort();
          }
        } catch (_) {
          break;
        }
        await new Promise((r) => setTimeout(r, ENRICH_DELAY_MS));
      }

      if (resolvedAny) {
        const card = document.getElementById('cr-ranking-card');
        if (card) renderHistogramControls(card);
      }
    } finally {
      state.enriching = false;
    }
  }

  let enrichTimer = null;
  function scheduleAutoEnrich() {
    if (!isExtension || state.loadingAll) return;
    clearTimeout(enrichTimer);
    enrichTimer = setTimeout(runAutoEnrich, 600);
  }

  function exportCsv() {
    const header = ['Title', 'Authors', 'Year', 'Citations', 'Venue', 'Category', 'Detail', 'Source'];
    const lines = [header.join(';')];
    for (const p of getFilteredPapersByYear()) {
      const c = p.classification;
      const row = [
        p.title,
        p.authors,
        p.year || '',
        p.citations,
        p.rawVenue,
        c.badgeLabel,
        c.detail,
        c.source,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(row.join(';'));
    }
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scholarrank_export.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function renderBarAndFooter(card) {
    const papersInYear = getFilteredPapersByYear();
    const categories = getActiveCategories();
    const buckets = new Map();
    categories.forEach((cat) => buckets.set(cat.key, []));

    papersInYear.forEach((p) => {
      const key = getPaperCategoryKey(p);
      if (buckets.has(key)) {
        buckets.get(key).push(p);
      } else {
        buckets.get('OTHER').push(p);
      }
    });

    const visibleCats = categories.filter((cat) => {
      if (!state.settings.showPreprint && cat.key === 'PREPRINT') return false;
      if (!state.settings.showOther && cat.key === 'OTHER') return false;
      return (buckets.get(cat.key) || []).length > 0;
    });

    const totalShown = visibleCats.reduce((sum, cat) => sum + buckets.get(cat.key).length, 0);
    const excludedCount =
      (!state.settings.showPreprint ? (buckets.get('PREPRINT') || []).length : 0) +
      (!state.settings.showOther ? (buckets.get('OTHER') || []).length : 0);

    const effRange = getEffectiveYearRange();
    const yearRangeText = effRange
      ? effRange[0] === effRange[1]
        ? `${effRange[0]}`
        : `${effRange[0]}–${effRange[1]}`
      : '';

    const activeCats = categories.filter((c) => state.activeFilters.has(c.key));

    const showLoadAll = state.loadingAll || hasMorePublications();

    // Update footer left summary
    const footerLeft = card.querySelector('.cr-footer-left');
    if (footerLeft) {
      const footerNodes = [
        el('span', null, [
          '— based on ',
          el('strong', { text: String(totalShown) }),
          ` publication${totalShown === 1 ? '' : 's'}${yearRangeText ? ` (${yearRangeText})` : ''}${excludedCount > 0 ? ` (${excludedCount} hidden)` : ''}`,
        ]),
      ];
      if (showLoadAll) {
        footerNodes.push(
          el('span', { className: 'cr-dot', text: '·' }),
          el('button', {
            type: 'button',
            className: `cr-load-all-btn ${state.loadingAll ? 'cr-loading' : ''}`,
            id: 'cr-load-all-btn',
            text: state.loadingAll ? `Loading… (${state.papers.length}) · Stop` : 'Load all',
          })
        );
      }
      if (activeCats.length > 0) {
        activeCats.forEach((catObj) => {
          footerNodes.push(
            el('button', {
              type: 'button',
              className: 'cr-filter-chip',
              dataset: { removeFilter: catObj.key },
              text: `${catObj.label} ×`,
            })
          );
        });
        if (activeCats.length >= 2) {
          footerNodes.push(
            el('button', {
              type: 'button',
              className: 'cr-load-all-btn',
              id: 'cr-clear-filter',
              text: 'Clear all',
            })
          );
        }
      }
      footerLeft.replaceChildren(...footerNodes);

      const loadAllBtn = footerLeft.querySelector('#cr-load-all-btn');
      if (loadAllBtn) loadAllBtn.addEventListener('click', toggleLoadAll);
      footerLeft.querySelectorAll('[data-remove-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.activeFilters.delete(btn.dataset.removeFilter);
          renderBarAndFooter(card);
          applyTableFilterAndSort();
        });
      });
      const clearFilterBtn = footerLeft.querySelector('#cr-clear-filter');
      if (clearFilterBtn) {
        clearFilterBtn.addEventListener('click', () => {
          state.activeFilters.clear();
          renderBarAndFooter(card);
          applyTableFilterAndSort();
        });
      }
    }

    // Build visually separated stacked groups: Conferences | Journals | Preprints & Other
    const barEl = card.querySelector('#cr-bar');
    if (!barEl) return;
    barEl.replaceChildren();

    if (totalShown === 0) {
      barEl.appendChild(el('div', { className: 'cr-empty-bar', text: 'No publications to display with current filters.' }));
      return;
    }

    const groupDefs = [
      { id: 'confs', label: 'Conferences' },
      { id: 'journals', label: 'Journals' },
      { id: 'other', label: null },
    ];

    groupDefs.forEach((gDef) => {
      const gCats = visibleCats.filter((c) => c.group === gDef.id);
      if (!gCats.length) return;
      const gCount = gCats.reduce((sum, c) => sum + buckets.get(c.key).length, 0);

      let gLabel = gDef.label;
      if (gDef.id === 'other') {
        const hasPre = gCats.some((c) => c.key === 'PREPRINT');
        const hasOth = gCats.some((c) => c.key === 'OTHER');
        gLabel = hasPre && hasOth ? 'Preprints & Other' : hasPre ? 'Preprints' : 'Other';
      }

      const groupEl = document.createElement('div');
      groupEl.className = `cr-group cr-group-${gDef.id}`;
      groupEl.style.flex = `${gCount} 0 0%`;
      groupEl.style.minWidth = `${Math.max(54, gCats.length * 36)}px`;

      const labelEl = document.createElement('div');
      labelEl.className = `cr-group-label cr-group-label-${gDef.id}`;
      labelEl.textContent = gLabel;
      labelEl.dataset.fullLabel = gLabel;
      labelEl.dataset.shortLabel =
        gDef.id === 'confs' ? 'Confs' : gDef.id === 'journals' ? 'Journ.' : 'Other';
      groupEl.appendChild(labelEl);

      const trackEl = document.createElement('div');
      trackEl.className = 'cr-group-track';

      gCats.forEach((cat) => {
        const items = buckets.get(cat.key);
        const count = items.length;
        const pct = Math.round((count / totalShown) * 100);
        const seg = document.createElement('div');
        seg.className = 'cr-seg';
        seg.style.flex = `${count} 0 0%`;
        seg.style.backgroundColor = cat.color;
        seg.style.color = cat.textColor;

        if (state.activeFilters.size > 0) {
          if (state.activeFilters.has(cat.key)) seg.classList.add('cr-seg-selected');
          else seg.classList.add('cr-seg-dimmed');
        }

        seg.replaceChildren(
          el('div', {
            className: 'cr-seg-top',
            dataset: { full: cat.label, short: cat.shortLabel || cat.label },
            text: cat.label,
          }),
          el('div', { className: 'cr-seg-bottom' }, [
            el('span', { className: 'cr-seg-pct', text: `${pct}%` }),
            el('span', { className: 'cr-seg-count', text: String(count) }),
          ])
        );

        seg.addEventListener('mouseenter', (e) => showTooltip(e, cat, items, pct));
        seg.addEventListener('mousemove', (e) => {
          if (state.tooltipEl) positionTooltip(e, state.tooltipEl);
        });
        seg.addEventListener('mouseleave', hideTooltip);
        seg.addEventListener('click', () => {
          if (state.activeFilters.has(cat.key)) state.activeFilters.delete(cat.key);
          else state.activeFilters.add(cat.key);
          hideTooltip();
          renderBarAndFooter(card);
          applyTableFilterAndSort();
        });

        trackEl.appendChild(seg);
      });

      groupEl.appendChild(trackEl);
      barEl.appendChild(groupEl);
    });

    requestAnimationFrame(() => {
      barEl.querySelectorAll('.cr-group').forEach((grp) => {
        const lbl = grp.querySelector('.cr-group-label');
        if (lbl && lbl.scrollWidth > lbl.clientWidth + 1 && lbl.dataset.shortLabel) {
          lbl.textContent = lbl.dataset.shortLabel;
        }
      });
      barEl.querySelectorAll('.cr-seg').forEach((seg) => {
        const w = seg.getBoundingClientRect().width;
        const topEl = seg.querySelector('.cr-seg-top');
        if (w < 46) {
          seg.classList.add('cr-seg-tiny');
          if (topEl && topEl.dataset.short) topEl.textContent = topEl.dataset.short;
        } else if (w < 78) {
          seg.classList.add('cr-seg-narrow');
          if (topEl && topEl.dataset.short && topEl.dataset.full.length > 6) {
            topEl.textContent = topEl.dataset.short;
          }
        }
      });
    });
  }

  function renderHistogramControls(card) {
    const drawer = card.querySelector('#cr-options-drawer');
    if (!drawer) return;

    const bounds = getYearBounds();
    const effRange = getEffectiveYearRange();
    const overrideCount = Object.keys(state.venueOverrides).length + Object.keys(state.overrides).length;
    const isNarrowed = Boolean(bounds && effRange && (effRange[0] > bounds.min || effRange[1] < bounds.max));

    const countsByYear = new Map();
    state.papers.forEach((p) => {
      if (p.year) countsByYear.set(p.year, (countsByYear.get(p.year) || 0) + 1);
    });

    let histBoxEl = null;
    if (bounds && bounds.max > bounds.min) {
      const span = bounds.max - bounds.min;
      const numCols = span + 1;
      const maxCount = Math.max(1, ...Array.from(countsByYear.values()));
      const showCountsAbove = numCols <= 24;
      const tickStep = numCols <= 12 ? 1 : numCols <= 22 ? 2 : numCols <= 40 ? 5 : 10;
      const useShortYear = numCols > 14 && tickStep === 1;

      const cols = [];
      const ticks = [];
      for (let yr = bounds.min; yr <= bounds.max; yr++) {
        const c = countsByYear.get(yr) || 0;
        const barPx = c === 0 ? 3 : Math.max(6, Math.round((c / maxCount) * 44));
        const inRange = yr >= effRange[0] && yr <= effRange[1];
        cols.push(
          el(
            'div',
            {
              className: `cr-hist-col ${inRange ? 'cr-hist-in' : ''}`,
              dataset: { yr: String(yr), count: String(c) },
              title: `${yr}: ${c} publication${c === 1 ? '' : 's'}`,
            },
            [
              showCountsAbove && c > 0 ? el('span', { className: 'cr-hist-val', text: String(c) }) : null,
              el('div', {
                className: `cr-hist-bar ${c === 0 ? 'cr-hist-zero' : ''}`,
                style: { height: `${barPx}px` },
              }),
            ]
          )
        );

        const isEdge = yr === effRange[0] || yr === effRange[1];
        const isFirstOrLast = yr === bounds.min || yr === bounds.max;
        const isStepTick = tickStep === 1 || yr % tickStep === 0;
        const tooCloseToEnd =
          !isFirstOrLast &&
          (yr - bounds.min < Math.ceil(tickStep * 0.6) || bounds.max - yr < Math.ceil(tickStep * 0.6));
        const showLabel = isFirstOrLast || (isStepTick && !tooCloseToEnd);
        const labelTxt = showLabel ? (useShortYear ? `'${String(yr).slice(-2)}` : String(yr)) : '';
        ticks.push(
          el('span', {
            className: `cr-hist-tick ${isEdge ? 'cr-tick-edge' : ''}`,
            dataset: { yr: String(yr) },
            text: labelTxt,
          })
        );
      }

      const leftPct = ((effRange[0] - bounds.min) / span) * 100;
      const rightPct = ((effRange[1] - bounds.min) / span) * 100;
      const edgeInsetPct = `${(50 / numCols).toFixed(3)}%`;
      const boxStyle = numCols < 16 ? { maxWidth: `${Math.max(132, numCols * 46)}px` } : null;

      histBoxEl = el('div', { className: 'cr-hist-box', style: boxStyle }, [
        el('div', { className: 'cr-hist-bars' }, cols),
        el('div', { className: 'cr-slider-wrap', style: { marginLeft: edgeInsetPct, marginRight: edgeInsetPct } }, [
          el('div', { className: 'cr-slider-track' }),
          el('div', {
            className: 'cr-slider-fill',
            id: 'cr-slider-fill',
            style: { left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` },
          }),
          el('input', {
            type: 'range',
            className: 'cr-slider-input',
            id: 'cr-slider-min',
            min: bounds.min,
            max: bounds.max,
            step: 1,
            value: effRange[0],
            'aria-label': 'Start year',
          }),
          el('input', {
            type: 'range',
            className: 'cr-slider-input',
            id: 'cr-slider-max',
            min: bounds.min,
            max: bounds.max,
            step: 1,
            value: effRange[1],
            'aria-label': 'End year',
          }),
        ]),
        el('div', { className: 'cr-hist-axis' }, ticks),
      ]);
    }

    drawer.replaceChildren(
      el('div', { className: 'cr-opt-top' }, [
        el('div', { className: 'cr-range-header' }, [
          el('span', { text: 'Time range:' }),
          el('span', {
            className: 'cr-range-readout',
            id: 'cr-range-readout',
            text: effRange ? (effRange[0] === effRange[1] ? `${effRange[0]}` : `${effRange[0]} – ${effRange[1]}`) : 'All years',
          }),
          el('button', {
            type: 'button',
            className: 'cr-link-btn',
            id: 'cr-range-reset',
            style: isNarrowed ? null : { display: 'none' },
            text: 'Reset',
          }),
          el('span', { className: 'cr-hist-hover-info', id: 'cr-hist-hover-info' }),
        ]),
        el('div', { className: 'cr-opt-actions' }, [
          el('button', { type: 'button', className: 'cr-opt-btn', id: 'cr-opt-csv', text: 'Export CSV' }),
          overrideCount > 0
            ? el('button', {
                type: 'button',
                className: 'cr-opt-btn',
                id: 'cr-opt-reset',
                text: `Reset (${overrideCount} manual)`,
              })
            : null,
        ]),
      ]),
      histBoxEl
    );

    const minInput = drawer.querySelector('#cr-slider-min');
    const maxInput = drawer.querySelector('#cr-slider-max');
    const fillEl = drawer.querySelector('#cr-slider-fill');
    const readoutEl = drawer.querySelector('#cr-range-readout');
    const hoverInfoEl = drawer.querySelector('#cr-hist-hover-info');
    const rangeResetBtn = drawer.querySelector('#cr-range-reset');

    if (hoverInfoEl) {
      drawer.querySelectorAll('.cr-hist-col').forEach((col) => {
        col.addEventListener('mouseenter', () => {
          const yr = col.dataset.yr;
          const cnt = parseInt(col.dataset.count, 10) || 0;
          hoverInfoEl.textContent = `· ${yr}: ${cnt} pub${cnt === 1 ? '' : 's'}`;
        });
        col.addEventListener('mouseleave', () => {
          hoverInfoEl.textContent = '';
        });
      });
    }

    function syncRangeVisuals(start, end) {
      if (!bounds || bounds.max <= bounds.min) return;
      const span = bounds.max - bounds.min;
      const lPct = ((start - bounds.min) / span) * 100;
      const rPct = ((end - bounds.min) / span) * 100;
      if (fillEl) {
        fillEl.style.left = `${lPct}%`;
        fillEl.style.width = `${Math.max(0, rPct - lPct)}%`;
      }
      if (readoutEl) {
        readoutEl.textContent = start === end ? `${start}` : `${start} – ${end}`;
      }
      if (rangeResetBtn) {
        rangeResetBtn.style.display = start > bounds.min || end < bounds.max ? '' : 'none';
      }
      if (minInput && maxInput) {
        minInput.style.zIndex = start === bounds.max ? '4' : '2';
        maxInput.style.zIndex = '3';
      }
      drawer.querySelectorAll('.cr-hist-col').forEach((col) => {
        const y = parseInt(col.dataset.yr, 10);
        col.classList.toggle('cr-hist-in', y >= start && y <= end);
      });
      drawer.querySelectorAll('.cr-hist-tick').forEach((tk) => {
        const y = parseInt(tk.dataset.yr, 10);
        tk.classList.toggle('cr-tick-edge', y === start || y === end);
      });
    }

    if (minInput && maxInput && bounds) {
      syncRangeVisuals(effRange[0], effRange[1]);

      minInput.addEventListener('input', () => {
        let s = parseInt(minInput.value, 10);
        const e = parseInt(maxInput.value, 10);
        if (s > e) {
          s = e;
          minInput.value = String(s);
        }
        state.yearRange = s === bounds.min && e === bounds.max ? null : [s, e];
        syncRangeVisuals(s, e);
        renderBarAndFooter(card);
        applyTableFilterAndSort();
      });

      maxInput.addEventListener('input', () => {
        const s = parseInt(minInput.value, 10);
        let e = parseInt(maxInput.value, 10);
        if (e < s) {
          e = s;
          maxInput.value = String(e);
        }
        state.yearRange = s === bounds.min && e === bounds.max ? null : [s, e];
        syncRangeVisuals(s, e);
        renderBarAndFooter(card);
        applyTableFilterAndSort();
      });
    }

    if (rangeResetBtn && bounds) {
      rangeResetBtn.addEventListener('click', () => {
        state.yearRange = null;
        if (minInput) minInput.value = String(bounds.min);
        if (maxInput) maxInput.value = String(bounds.max);
        syncRangeVisuals(bounds.min, bounds.max);
        renderBarAndFooter(card);
        applyTableFilterAndSort();
      });
    }

    const csvBtn = drawer.querySelector('#cr-opt-csv');
    if (csvBtn) csvBtn.addEventListener('click', exportCsv);

    const resetBtn = drawer.querySelector('#cr-opt-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.overrides = {};
        state.venueOverrides = {};
        saveOverrides();
        refreshAll();
      });
    }
  }

  function renderCard() {
    const targetWrap = document.getElementById('gsc_a_tw') || document.getElementById('gsc_a_t');
    if (!targetWrap || !targetWrap.parentNode) return;

    let card = document.getElementById('cr-ranking-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'cr-ranking-card';
      targetWrap.parentNode.insertBefore(card, targetWrap);
    }

    card.replaceChildren(
      el('div', { className: 'cr-header' }, [
        el('div', { className: 'cr-title-group' }, [
          el('span', { className: 'cr-title', text: 'ScholarRank' }),
        ]),
        el('div', { className: 'cr-header-actions' }, [
          el('div', {
            className: 'cr-mode-toggle',
            role: 'group',
            'aria-label': 'Ranking reference year',
            title: 'Rank venues at publication year or using latest rankings',
          }, [
            el('button', {
              type: 'button',
              className: `cr-mode-btn ${state.settings.rankByYear ? 'cr-mode-active' : ''}`,
              id: 'cr-mode-year',
              text: 'By year',
            }),
            el('button', {
              type: 'button',
              className: `cr-mode-btn ${!state.settings.rankByYear ? 'cr-mode-active' : ''}`,
              id: 'cr-mode-latest',
              text: 'Latest',
            }),
          ]),
          el('span', { className: 'cr-dot', text: '·' }),
          el('button', {
            type: 'button',
            className: `cr-link-btn ${state.optionsOpen ? 'cr-active' : ''}`,
            id: 'cr-toggle-options',
            text: 'Options',
          }),
        ]),
      ]),
      el('div', { className: 'cr-bar-wrap' }, [
        el('div', { className: 'cr-bar', id: 'cr-bar' }),
      ]),
      el('div', {
        className: `cr-options-drawer ${state.optionsOpen ? 'cr-open' : ''}`,
        id: 'cr-options-drawer',
      }),
      el('div', { className: 'cr-footer' }, [
        el('div', { className: 'cr-footer-left' }),
        el('div', { className: 'cr-footer-right' }, [
          el('span', {
            className: 'cr-disclaimer',
            text: 'Venue rankings provide quick context — they never replace reading the papers.',
          }),
        ]),
      ])
    );

    renderBarAndFooter(card);
    renderHistogramControls(card);

    card.querySelector('#cr-toggle-options').addEventListener('click', () => {
      state.optionsOpen = !state.optionsOpen;
      const drawer = card.querySelector('#cr-options-drawer');
      const btn = card.querySelector('#cr-toggle-options');
      if (drawer) drawer.classList.toggle('cr-open', state.optionsOpen);
      if (btn) btn.classList.toggle('cr-active', state.optionsOpen);
    });

    const setRankMode = (byYear) => {
      if (Boolean(state.settings.rankByYear) === byYear) return;
      state.settings.rankByYear = byYear;
      if (isExtension && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.set({ rankByYear: byYear });
      }
      refreshAll();
    };
    const modeYearBtn = card.querySelector('#cr-mode-year');
    const modeLatestBtn = card.querySelector('#cr-mode-latest');
    if (modeYearBtn) modeYearBtn.addEventListener('click', () => setRankMode(true));
    if (modeLatestBtn) modeLatestBtn.addEventListener('click', () => setRankMode(false));
  }

  function refreshAll() {
    if (!state.index || state.rendering) return;
    state.rendering = true;
    try {
      parseRows();
      renderRowBadges();
      setupTableHeaderSort();
      renderCard();
      applyTableFilterAndSort();
    } finally {
      state.rendering = false;
    }
  }

  let mutationTimer = null;
  function connectObserver() {
    const tbody = document.getElementById('gsc_a_b');
    if (!tbody) return;
    if (!state.observer) {
      state.observer = new MutationObserver(() => {
        if (state.rendering) return;
        clearTimeout(mutationTimer);
        mutationTimer = setTimeout(() => {
          refreshAll();
        }, 120);
      });
    }
    state.observer.observe(tbody, { childList: true });
    const moreBtn = document.getElementById('gsc_bpf_more');
    if (moreBtn) {
      state.observer.observe(moreBtn, { attributes: true, attributeFilter: ['disabled'] });
    }
  }

  function disconnectObserver() {
    if (state.observer) state.observer.disconnect();
  }

  function truncate(s, max) {
    if (!s || s.length <= max) return s || '';
    return s.slice(0, max - 1) + '…';
  }

  document.addEventListener('click', (e) => {
    if (state.overridePopEl && !state.overridePopEl.contains(e.target) && !e.target.closest('.cr-row-badge')) {
      closeOverridePopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.overridePopEl) {
      closeOverridePopover();
    }
  });

  if (isExtension && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync') {
        let changed = false;
        for (const k of Object.keys(DEFAULT_SETTINGS)) {
          if (changes[k]) {
            state.settings[k] = changes[k].newValue;
            changed = true;
          }
        }
        if (changed) {
          if (!state.settings.showPreprint) state.activeFilters.delete('PREPRINT');
          if (!state.settings.showOther) state.activeFilters.delete('OTHER');
          refreshAll();
          if (changes.autoLoadAll && changes.autoLoadAll.newValue && hasMorePublications() && !state.loadingAll) {
            toggleLoadAll();
          }
        }
      }
    });
  }

  async function init() {
    if (!document.getElementById('gsc_a_t')) return;
    await loadStorage();
    await loadDatasets();
    const restoredComplete = restoreProfileFromSessionCache();
    refreshAll();
    connectObserver();
    if (!restoredComplete && state.settings.autoLoadAll && !state.autoLoadTriggered && hasMorePublications()) {
      state.autoLoadTriggered = true;
      toggleLoadAll();
    } else {
      saveProfileToSessionCache();
      scheduleAutoEnrich();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
