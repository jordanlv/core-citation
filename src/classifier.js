/* global window, module */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof root !== 'undefined') {
    root.CoreCitationClassifier = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STOP_ACRONYMS = new Set([
    'AI', 'IA', 'IT', 'IS', 'ML', 'DL', 'CS', 'SE', 'OS', 'OR', 'AS', 'AT',
    'IN', 'ON', 'TO', 'IF', 'OF', 'DO', 'GO', 'NO', 'SO', 'UP', 'US', 'WE',
    'CC', 'CP', 'CW', 'IC', 'CI', 'CA', 'CE', 'CM', 'CN', 'CO', 'CT', 'CV',
    'DATA', 'FAST', 'CLOUD', 'WISE', 'MODELS', 'MODEL', 'WEB', 'NET', 'CODE',
    'TIME', 'REAL', 'OPEN', 'SMART', 'SCALE', 'TRUST', 'GRAPH', 'LOGIC',
    'AGENT', 'IMAGE', 'VIDEO', 'AUDIO', 'ROBOT', 'CYBER', 'SPACE', 'LIGHT',
    'SOUND', 'WORLD', 'GAMES', 'MEDIA', 'SENSE', 'LEARN', 'BRAIN', 'HUMAN',
    'ARRAY', 'NATURE', 'SCIENCE', 'ACCESS', 'SENSORS', 'ENTROPY', 'SYSTEMS',
    'NETWORK', 'COMPUTING', 'SOFTWARE', 'MACHINE', 'VISION', 'CONTROL',
    'ENERGY', 'HEALTH', 'DESIGN', 'FUTURE', 'GREEN', 'SOCIAL', 'MOBILE',
    'SECURE', 'PRIVACY', 'ETHICS', 'PROOF', 'TYPES', 'RULES', 'MUSIC',
    'EARTH', 'CLIMATE', 'WATER', 'URBAN', 'CITIES', 'ACE', 'ANT', 'ALT',
    'ACC', 'AST', 'ATC', 'AVI', 'BPM', 'BSN', 'CIS', 'CIT', 'COG', 'CSR',
    'CTW', 'EAI', 'FIT', 'HOT', 'IDE', 'IOT', 'ISS', 'LAW', 'MAP', 'PAD',
    'PAT', 'PER', 'PET', 'POD', 'PRO', 'SAC', 'SAT', 'SET', 'SIM', 'SOC',
    'TAP', 'TAX', 'TOP', 'UID', 'USE', 'VAR', 'WAR', 'WIN', 'YES', 'PG',
    'IEEE', 'ACM', 'LNCS', 'LNAI', 'CCIS', 'CEUR', 'IFIP', 'SIAM', 'AAAI' // AAAI handled specially
  ]);
  // Re-allow AAAI (it's unambiguous as an acronym!)
  STOP_ACRONYMS.delete('AAAI');

  const CONF_BOILERPLATE_PREFIXES = [
    /^proceedings of the\s+/i,
    /^proceedings of\s+/i,
    /^proc of the\s+/i,
    /^proc of\s+/i,
    /^proc\s+/i,
    /^actes de la\s+/i,
    /^actes des\s+/i,
    /^actes du\s+/i,
    /^advances (?:in|on)\s+/i,
    /^the\s+/i,
    /^(?:19|20)\d{2}\s+/i,
    /^\d+(?:st|nd|rd|th|e|eme|er|ere)\s+/i,
    /^(?:ieee\s+cvf|ieee\s+acm|ieee\s+rsj|acm\s+ieee|ieee|acm|ifip|siam|usenix)\s+/i,
    /^(?:annual|joint|biennial)\s+/i,
    /^(?:international|european|asian|pacific|pacificasia|australasian|world|global|national|french|francophone|interdisciplinary)\s+/i,
    /^(?:and\s+interdisciplinary\s+)/i,
    /^(?:conference|symposium|congress|colloquium|workshop|meeting|forum|summit)\s+(?:on|of|for|in)\s+(?:the\s+)?/i,
    /^(?:conference|symposium|congress)\s+/i,
  ];

  const CONF_SIGNAL_RE = /\b(conference|conf\.?|symposium|symp\.?|proceedings|proc\.?|congress|congres|colloque|colloquium|journee|journees|rencontre|rencontres|workshop|wkshp\.?|atelier|summit|forum|annual meeting|actes|procedia|web of conferences)\b/i;
  const INTL_CONF_SERIES_RE = /\b(aiaa\s+(?:scitech|aviation|ascend|propulsion)|eccomas|aerobest|gama\s*days?\d*|procedia\s+computer\s+science|transportation\s+research\s+procedia|matec\s+web\s+of|ceur\s+workshop|iop\s+conference|aip\s+conference|epj\s+web\s+of|ifac[\s-]?papersonline)\b/i;

  const JOURNAL_PROCEEDING_EXCEPTIONS = [
    /^proceedings of the acm on /i,
    /^proceedings of the ieee$/i,
    /^proceedings of the national academy of sciences/i,
    /^proceedings of the royal society/i,
    /^mathematical proceedings of/i,
    /^proceedings of the american mathematical/i,
    /^proceedings of the london mathematical/i,
    /^proceedings of the combustion institute/i,
  ];

  const PREPRINT_RE = /\b(arxiv|hal[-\s]?\d+|biorxiv|medrxiv|chemrxiv|techrxiv|ssrn|research\s*square|authorea|osf\s+preprints|zenodo|pre\-?print|working\s+paper|unpublished|under\s+review|submitted\s+to|^submitted$)\b/i;
  const THESIS_RE = /\b(phd\s+thesis|doctoral\s+thesis|master'?s?\s+thesis|dissertation|th[eè]se\s+de\s+doctorat|th[eè]se|m[eé]moire\s+de|habilitation|hdr|technical\s+report|rapport\s+technique|rapport\s+de\s+recherche)\b/i;
  const LOCAL_EVENT_RE = /\b(portes\s+ouvertes|open\s+day|poster\s+session|demo\s+session|doctoral\s+consortium|journ[eé]e\s+des\s+doctorants|s[eé]minaire\s+interne|s[eé]ance\s+solennelle|r[eé]ception\s+[aà]\s+l|personal\s+view\s+and\s+blog|raconte[\s-]moi\s+ta\s+th[eè]se)\b/i;

  const FRENCH_NATIONAL_RE = /\b(journ[eé]es?\s+francophones?|conf[eé]rence\s+(?:nationale|francophone)|colloque\s+(?:national|francophone)|rencontres?\s+francophones?|congr[eè]s\s+(?:national|francophone|fran[cç]ais)|journ[eé]es?\s+nationales?|assises\s+nationales?|symposium\s+.*francophone|rencontres?\s+annuelles?\s+.*r[eé]seau|rencontres?\s+des\s+jeunes\s+chercheurs)\b/i;
  const FRENCH_JOURNEE_RE = /\bjourn[eé]es?\s+(?:d['’]|de\s+|sur\s+|robotique|ia\b|intelligence\s+artificielle|informatique|automatique|traitement|syst[eè]mes|donn[eé]es|apprentissage|vision|s[eé]curit[eé])/i;

  const JOURNAL_HEURISTIC_RE = /\b(journal\s+of|transactions\s+on|annals\s+of|review\s+of|revue\s+(?:d'|de\s+|des\s+|fran[cç]aise|internationale)|letters\s+on|bulletin\s+of|archives\s+of|communications\s+(?:in|of)\s+the|international\s+journal|european\s+journal|ieee\s+trans\.?|acm\s+trans\.?)\b/i;

  const STOP_WORDS = new Set([
    'the', 'of', 'on', 'in', 'and', 'for', 'to', 'a', 'an', 'with', 'at', 'by',
    'from', 'international', 'conference', 'symposium', 'proceedings', 'annual',
    'workshop', 'ieee', 'acm', 'european', 'joint', 'meeting', 'congress', 'proc',
    'de', 'la', 'le', 'les', 'des', 'du', 'et', 'en', 'sur', 'pour'
  ]);

  function normalizeText(s) {
    if (!s) return '';
    return String(s)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[-‐‑‒–—]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\bintl\b/g, 'international')
      .replace(/\bconf\b/g, 'conference')
      .replace(/\bsymp\b/g, 'symposium')
      .replace(/\bwkshp\b/g, 'workshop')
      .replace(/\bmodelling\b/g, 'modeling')
      .replace(/\bbehaviour/g, 'behavior')
      .replace(/\boptimisation\b/g, 'optimization')
      .replace(/\borganising\b/g, 'organizing')
      .replace(/\bvisualisation\b/g, 'visualization')
      .replace(/\banalysing\b/g, 'analyzing')
      .replace(/\bcentres\b/g, 'centers')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripConfPrefixes(norm) {
    let cur = norm;
    for (let pass = 0; pass < 5; pass++) {
      let changed = false;
      for (const re of CONF_BOILERPLATE_PREFIXES) {
        const next = cur.replace(re, '').trim();
        if (next && next !== cur && next.length >= 4) {
          cur = next;
          changed = true;
        }
      }
      if (!changed) break;
    }
    return cur;
  }

  function cleanVenueString(raw) {
    if (!raw) {
      return { clean: '', raw: '', isTruncated: false, hasVolumeIssue: false, parenAcronyms: [] };
    }
    let s = String(raw).replace(/\u00a0/g, ' ').trim();
    // Remove trailing year or month+year (e.g. ", 2026", ", Nov 2026, 2026", ", 0")
    s = s.replace(/(?:,\s*|\s+)(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(?:(?:19|20)\d{2}|0)\s*$/i, '').trim();
    s = s.replace(/(?:,\s*|\s+)(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*$/i, '').trim();

    // Check truncation early before stripping unclosed parenthesized tails
    const isTruncated = /(?:…|\.\.\.)\s*$/.test(s);

    // Strip trailing DOI (e.g. ", 10.1007/s00158-026-04249-2")
    s = s.replace(/,\s*10\.\d{4,9}\/\S+\s*$/i, '').trim();

    // Detect volume/issue patterns typical of journals: "25 (3), 101-120", "67 (81), 1--22", "8 (CSCW1)", "238, 121900"
    const hasVolumeIssue =
      /\b\d+\s*\([^)]{1,16}\)\s*(?:,\s*(?:e?\d+(?:[-–—]+\d+)?))?\s*$/.test(s) ||
      /\s+\d{1,4},\s*[a-z]?\d+(?:[-–—]+\d+)?\s*$/i.test(s) ||
      /,\s*\d{4,}\s*$/.test(s);

    // Extract parenthesized acronyms BEFORE stripping truncated tails (handles "(CVPR)", "(PED 2023)", "(KSE …")
    const parenAcronyms = [];
    const parenRe = /\(([A-Za-z][A-Za-z0-9&+\-\/\s]{1,16})(?:\)|…|\.\.\.)/g;
    let m;
    while ((m = parenRe.exec(s)) !== null) {
      const cand = m[1].trim().replace(/\s*(?:19|20)?\d{2}$/, '').trim();
      if (cand.length >= 2 && /[A-Z]/.test(cand)) {
        parenAcronyms.push(cand);
      }
    }

    // Strip trailing volume/issue/page numbers/errata/unclosed series notes
    let prev;
    do {
      prev = s;
      s = s
        .replace(/(?:…|\.\.\.)\s*$/, '')
        .replace(/,\s*10\.\d{4,9}\/\S+\s*$/i, '')
        .replace(/,\s*\d+\.\s*c\d+\s*$/i, '')
        .replace(/,\s*(?:pp?\.?\s*)?[a-z]?\d+\s*[-–—]+\s*[a-z]?\d+\s*$/i, '')
        .replace(/,\s*(?:vol\.?\s*)?\d+\s*\([^)]{1,20}\)\s*$/i, '')
        .replace(/\s+\d+\s*\((?:MATEC|CEUR|LNCS|LNAI|CCIS|EPJ)[^)]*$/i, '')
        .replace(/\s+\d+\s*\([^)]{1,16}\)\s*$/i, '')
        .replace(/,\s*(?:article\s+)?[a-z]?\d{3,}\s*$/i, '')
        .replace(/,\s*(?:vol\.?|no\.?|issue|part)\s*\d+\s*$/i, '')
        .replace(/,\s*\d+\s*$/i, '')
        .replace(/\s+\d{1,4}\s*$/i, '')
        .replace(/\s+(?:X{1,3}(?:IX|IV|V?I{0,3})|IX|IV|VI{1,3}|I{2,3})\s*$/, '')
        .replace(/[,;:\-–—\s]+$/, '')
        .trim();
    } while (s !== prev);

    // Also strip dangling unclosed "(" at the end if truncated mid-parenthesis
    s = s.replace(/\s*\([A-Za-z0-9\s\-]{0,12}$/, '').trim();

    return { clean: s, raw: String(raw), isTruncated, hasVolumeIssue, parenAcronyms };
  }

  function contentTokens(norm) {
    return norm.split(' ').filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  }

  function jaccard(aTokens, bTokens) {
    if (!aTokens.length || !bTokens.length) return 0;
    const setA = new Set(aTokens);
    const setB = new Set(bTokens);
    let inter = 0;
    for (const t of setA) {
      if (setB.has(t)) inter++;
    }
    const union = setA.size + setB.size - inter;
    return union ? inter / union : 0;
  }

  const RANK_ORDER = {
    'A*': 0,
    'A': 1,
    'B': 2,
    'C': 3,
    'JOURNAL_PUB': 4,
    'NATIONAL': 5,
    'UNRANKED': 6,
  };

  function buildIndex(coreConfs, journalsMap, nationalConfs) {
    const coreByExact = new Map();
    const coreByStripped = new Map();
    const coreByAcronym = new Map();
    const coreRecords = [];

    function putBest(map, key, rec) {
      if (!key) return;
      const existing = map.get(key);
      if (!existing || (RANK_ORDER[rec.r] ?? 9) < (RANK_ORDER[existing.r] ?? 9)) {
        map.set(key, rec);
      }
    }

    for (const rec of coreConfs || []) {
      const normTitle = normalizeText(rec.t);
      const strippedTitle = stripConfPrefixes(normTitle);
      const allNorms = [normTitle];
      const allStripped = [strippedTitle];
      if (rec.al) {
        for (const al of rec.al) {
          const na = normalizeText(al);
          if (na) {
            allNorms.push(na);
            const sa = stripConfPrefixes(na);
            if (sa) allStripped.push(sa);
          }
        }
      }
      const enriched = {
        ...rec,
        normTitle,
        strippedTitle,
        allNorms,
        allStripped,
        tokens: contentTokens(strippedTitle),
      };
      coreRecords.push(enriched);

      for (const n of allNorms) putBest(coreByExact, n, enriched);
      for (const s of allStripped) {
        if (s.length >= 6) putBest(coreByStripped, s, enriched);
      }
      if (rec.a) {
        const acrKey = rec.a.trim().toUpperCase();
        putBest(coreByAcronym, acrKey, enriched);
        const acrNoSpace = acrKey.replace(/[\s\-]+/g, '');
        if (acrNoSpace !== acrKey) putBest(coreByAcronym, acrNoSpace, enriched);
      }
      if (rec.al) {
        for (const al of rec.al) {
          if (al.length <= 14 && /^[A-Za-z0-9&+\-\s]+$/.test(al) && al === al.toUpperCase()) {
            putBest(coreByAcronym, al.trim().toUpperCase(), enriched);
          }
        }
      }
    }

    const natByExact = new Map();
    const natByAcronym = new Map();
    const natRecords = [];
    for (const rec of nationalConfs || []) {
      const normTitle = normalizeText(rec.t);
      const allNorms = [normTitle];
      if (rec.al) {
        for (const al of rec.al) {
          const na = normalizeText(al);
          if (na) allNorms.push(na);
        }
      }
      const enriched = { ...rec, normTitle, allNorms };
      natRecords.push(enriched);
      for (const n of allNorms) natByExact.set(n, enriched);
      if (rec.a) natByAcronym.set(rec.a.trim().toUpperCase(), enriched);
    }

    const journalKeys = Object.keys(journalsMap || {});

    return {
      coreByExact,
      coreByStripped,
      coreByAcronym,
      coreRecords,
      natByExact,
      natByAcronym,
      natRecords,
      journalsMap: journalsMap || {},
      journalKeys,
    };
  }

  function parseJournalMeta(packed) {
    if (!packed || packed === 'J') {
      return { quartile: null, sjr: null, coreJournalRank: null, histStr: null };
    }
    const parts = packed.split('|');
    return {
      quartile: parts[0] || null,
      sjr: parts[1] ? parseFloat(parts[1]) : null,
      coreJournalRank: parts[2] || null,
      histStr: parts[3] || null,
    };
  }

  function resolveJournalQuartileForYear(meta, pubYear, rankByYear) {
    if (!rankByYear || !pubYear || !meta.histStr) {
      return { quartile: meta.quartile, yearUsed: null, differsFromCurrent: false };
    }
    const entries = meta.histStr.split(',').map((pair) => {
      const [yy, qn] = pair.split(':');
      const yNum = parseInt(yy, 10);
      const fullYear = yNum >= 90 ? 1900 + yNum : 2000 + yNum;
      return [fullYear, `Q${qn}`];
    });
    if (!entries.length) {
      return { quartile: meta.quartile, yearUsed: null, differsFromCurrent: false };
    }
    let chosen = entries[0];
    for (const entry of entries) {
      if (entry[0] <= pubYear) chosen = entry;
      else break;
    }
    return {
      quartile: chosen[1],
      yearUsed: pubYear,
      differsFromCurrent: Boolean(meta.quartile && chosen[1] !== meta.quartile),
    };
  }

  function resolveCoreRankForYear(rec, pubYear, rankByYear) {
    if (!rankByYear || !pubYear || !rec.h || !rec.h.length) {
      return {
        rank: rec.r,
        edition: rec.e,
        rawRank: rec.rr,
        differsFromCurrent: false,
      };
    }
    let chosen = rec.h[0];
    for (const entry of rec.h) {
      if (entry[0] <= pubYear) chosen = entry;
      else break;
    }
    const [edYear, rk] = chosen;
    const edition = edYear === 2026 ? 'ICORE2026' : `CORE${edYear}`;
    const rawRank = rk === rec.r ? rec.rr : rk === 'NATIONAL' ? 'National' : rk === 'UNRANKED' ? 'Unranked' : rk;
    return {
      rank: rk,
      edition,
      rawRank,
      differsFromCurrent: rk !== rec.r,
    };
  }

  function makeJournalResult(cleanVenue, meta, sourceLabel, extraDetail, options) {
    const pubYear = options && options.pubYear ? options.pubYear : null;
    const rankByYear = Boolean(options && options.rankByYear);
    const resolved = resolveJournalQuartileForYear(meta, pubYear, rankByYear);
    const q = resolved.quartile;
    const detailedCategory = q ? `JOURNAL_${q}` : 'JOURNAL_NA';
    const scoreByQ = { Q1: 86, Q2: 74, Q3: 60, Q4: 50 };
    const rankScore = q ? scoreByQ[q] : 46;
    const parts = ['Journal'];
    if (q) parts.push(q);
    else if (meta.coreJournalRank) parts.push(`CORE ${meta.coreJournalRank}`);
    const badgeLabel = parts.join(' · ');

    const detailParts = [];
    if (q) {
      if (resolved.differsFromCurrent && resolved.yearUsed) {
        detailParts.push(`SJR ${q} (${resolved.yearUsed} · current: ${meta.quartile})`);
      } else if (rankByYear && pubYear) {
        detailParts.push(`SJR ${q} (${pubYear})`);
      } else {
        detailParts.push(`SJR ${q}`);
      }
    }
    if (meta.sjr) detailParts.push(`SJR ${meta.sjr.toFixed(2)}`);
    if (meta.coreJournalRank) detailParts.push(`CORE Journal ${meta.coreJournalRank}`);
    if (extraDetail) detailParts.push(extraDetail);
    if (!detailParts.length) detailParts.push('Scientific journal');

    return {
      category: 'JOURNAL',
      detailedCategory,
      rankScore,
      badgeLabel,
      shortBadge: q ? `Journal ${q}` : 'Journal',
      matchedTitle: cleanVenue,
      acronym: null,
      source: sourceLabel,
      detail: detailParts.join(' · '),
      quartile: q,
      sjr: meta.sjr,
      coreJournalRank: meta.coreJournalRank,
      subLabel: q || 'Journal',
      isTruncated: false,
      isOverride: false,
    };
  }

  function makeCoreResult(rec, isTruncated, options) {
    const pubYear = options && options.pubYear ? options.pubYear : null;
    const rankByYear = Boolean(options && options.rankByYear);
    const res = resolveCoreRankForYear(rec, pubYear, rankByYear);
    const rank = res.rank;
    const edition = res.edition;
    const rawRank = res.rawRank;
    const histNote = res.differsFromCurrent
      ? ` for ${pubYear}; current ${rec.e}: ${rec.r === 'NATIONAL' ? 'National' : rec.r}`
      : '';

    if (rank === 'JOURNAL_PUB') {
      return makeJournalResult(
        rec.t,
        { quartile: 'Q1', sjr: null, coreJournalRank: null, histStr: null },
        edition,
        `${rec.a || rec.t} · CORE Journal Published`,
        options
      );
    }
    if (rank === 'NATIONAL') {
      return {
        category: 'NATIONAL',
        detailedCategory: 'NATIONAL',
        rankScore: 40,
        badgeLabel: rec.a ? `National · ${rec.a}` : 'National',
        shortBadge: 'National',
        matchedTitle: rec.t,
        acronym: rec.a || null,
        source: edition,
        detail: `${rawRank} (${edition}${histNote})`,
        quartile: null,
        sjr: null,
        coreJournalRank: null,
        subLabel: rawRank,
        isTruncated,
        isOverride: false,
      };
    }
    if (rank === 'UNRANKED') {
      return {
        category: 'CONF_UNRANKED',
        detailedCategory: 'CONF_UNRANKED',
        rankScore: 34,
        badgeLabel: rec.a ? `Unranked · ${rec.a}` : 'Conf · Unranked',
        shortBadge: 'Unranked',
        matchedTitle: rec.t,
        acronym: rec.a || null,
        source: edition,
        detail: `${rawRank || 'CORE Unranked'} (${edition}${histNote}) — ${rec.t}`,
        quartile: null,
        sjr: null,
        coreJournalRank: null,
        subLabel: 'CORE Unranked',
        isTruncated,
        isOverride: false,
      };
    }
    const map = {
      'A*': { cat: 'CORE_A_STAR', score: 100 },
      'A': { cat: 'CORE_A', score: 92 },
      'B': { cat: 'CORE_B', score: 80 },
      'C': { cat: 'CORE_C', score: 66 },
    };
    const info = map[rank] || { cat: 'OTHER', score: 15 };
    return {
      category: info.cat,
      detailedCategory: info.cat,
      rankScore: info.score,
      badgeLabel: rec.a ? `CORE ${rank} · ${rec.a}` : `CORE ${rank}`,
      shortBadge: `CORE ${rank}`,
      matchedTitle: rec.t,
      acronym: rec.a || null,
      source: edition,
      detail: `CORE ${rank} (${edition}${histNote}) — ${rec.t}`,
      quartile: null,
      sjr: null,
      coreJournalRank: null,
      subLabel: `CORE ${rank}`,
      isTruncated,
      isOverride: false,
    };
  }

  function makeNationalResult(rec, detailText, isTruncated) {
    return {
      category: 'NATIONAL',
      detailedCategory: 'NATIONAL',
      rankScore: 40,
      badgeLabel: rec && rec.a ? `National · ${rec.a}` : 'National',
      shortBadge: 'National',
      matchedTitle: rec ? rec.t : detailText,
      acronym: rec ? rec.a : null,
      source: rec ? `National Conf (${rec.c || 'FR'})` : 'National heuristic',
      detail: rec ? `${rec.t} (${rec.c || 'National'})` : detailText,
      quartile: null,
      sjr: null,
      coreJournalRank: null,
      subLabel: rec && rec.a ? rec.a : 'National conf',
      isTruncated,
      isOverride: false,
    };
  }

  function makeConfUnrankedResult(subLabel, detailText, isTruncated) {
    return {
      category: 'CONF_UNRANKED',
      detailedCategory: 'CONF_UNRANKED',
      rankScore: 32,
      badgeLabel: subLabel ? `Conf · ${subLabel}` : 'Conf · Unranked',
      shortBadge: 'Unranked',
      matchedTitle: null,
      acronym: null,
      source: 'Unranked Conference / Workshop',
      detail: detailText || 'International conference or workshop not listed in CORE',
      quartile: null,
      sjr: null,
      coreJournalRank: null,
      subLabel: subLabel || 'Unranked',
      isTruncated,
      isOverride: false,
    };
  }

  function makePreprintResult(subLabel, detailText, isTruncated) {
    return {
      category: 'PREPRINT',
      detailedCategory: 'PREPRINT',
      rankScore: 25,
      badgeLabel: subLabel ? `Preprint · ${subLabel}` : 'Preprint',
      shortBadge: 'Preprint',
      matchedTitle: null,
      acronym: null,
      source: 'Preprint',
      detail: detailText || 'Unpublished preprint',
      quartile: null,
      sjr: null,
      coreJournalRank: null,
      subLabel: subLabel || 'Preprint',
      isTruncated,
      isOverride: false,
    };
  }

  function makeOtherResult(subLabel, detailText, isTruncated) {
    return {
      category: 'OTHER',
      detailedCategory: 'OTHER',
      rankScore: 10,
      badgeLabel: subLabel ? `Other · ${subLabel}` : 'Other',
      shortBadge: 'Other',
      matchedTitle: null,
      acronym: null,
      source: 'Local classification',
      detail: detailText || subLabel || 'Other publication',
      quartile: null,
      sjr: null,
      coreJournalRank: null,
      subLabel: subLabel || 'Other',
      isTruncated,
      isOverride: false,
    };
  }

  function makeOverrideResult(catKey) {
    const presets = {
      CORE_A_STAR: { category: 'CORE_A_STAR', detailedCategory: 'CORE_A_STAR', rankScore: 100, badgeLabel: 'CORE A* (manual)', shortBadge: 'CORE A*' },
      CORE_A: { category: 'CORE_A', detailedCategory: 'CORE_A', rankScore: 92, badgeLabel: 'CORE A (manual)', shortBadge: 'CORE A' },
      CORE_B: { category: 'CORE_B', detailedCategory: 'CORE_B', rankScore: 80, badgeLabel: 'CORE B (manual)', shortBadge: 'CORE B' },
      CORE_C: { category: 'CORE_C', detailedCategory: 'CORE_C', rankScore: 66, badgeLabel: 'CORE C (manual)', shortBadge: 'CORE C' },
      JOURNAL_Q1: { category: 'JOURNAL', detailedCategory: 'JOURNAL_Q1', rankScore: 86, badgeLabel: 'Journal · Q1 (manual)', shortBadge: 'Journal Q1', quartile: 'Q1' },
      JOURNAL_Q2: { category: 'JOURNAL', detailedCategory: 'JOURNAL_Q2', rankScore: 74, badgeLabel: 'Journal · Q2 (manual)', shortBadge: 'Journal Q2', quartile: 'Q2' },
      JOURNAL_Q3: { category: 'JOURNAL', detailedCategory: 'JOURNAL_Q3', rankScore: 60, badgeLabel: 'Journal · Q3 (manual)', shortBadge: 'Journal Q3', quartile: 'Q3' },
      JOURNAL_Q4: { category: 'JOURNAL', detailedCategory: 'JOURNAL_Q4', rankScore: 50, badgeLabel: 'Journal · Q4 (manual)', shortBadge: 'Journal Q4', quartile: 'Q4' },
      JOURNAL: { category: 'JOURNAL', detailedCategory: 'JOURNAL_NA', rankScore: 46, badgeLabel: 'Journal (manual)', shortBadge: 'Journal' },
      NATIONAL: { category: 'NATIONAL', detailedCategory: 'NATIONAL', rankScore: 40, badgeLabel: 'National (manual)', shortBadge: 'National' },
      CONF_UNRANKED: { category: 'CONF_UNRANKED', detailedCategory: 'CONF_UNRANKED', rankScore: 32, badgeLabel: 'Unranked (manual)', shortBadge: 'Unranked' },
      PREPRINT: { category: 'PREPRINT', detailedCategory: 'PREPRINT', rankScore: 25, badgeLabel: 'Preprint (manual)', shortBadge: 'Preprint' },
      OTHER: { category: 'OTHER', detailedCategory: 'OTHER', rankScore: 10, badgeLabel: 'Other (manual)', shortBadge: 'Other' },
    };
    const p = presets[catKey] || presets.OTHER;
    return {
      ...p,
      matchedTitle: null,
      acronym: null,
      source: 'Manual',
      detail: 'Manually categorized',
      quartile: p.quartile || null,
      sjr: null,
      coreJournalRank: null,
      subLabel: 'Manual',
      isTruncated: false,
      isOverride: true,
    };
  }

  const WORKSHOP_RE = /\b(workshop|workshops|wkshp\.?|atelier|doctoral\s+consortium|tutorial|co-?located\s+with|in\s+conjunction\s+with)\b/i;
  const HOST_CONF_TAIL_RE = /\s*(?:@\s*|co-?located\s+with\s+|(?:held\s+)?in\s+conjunction\s+with\s+|satellite\s+(?:workshop|event)\s+(?:of|at)\s+).*$/i;

  function matchCoreConference(index, clean, normFull, normStripped, isTruncated, hasConfSignal, parenAcronyms) {
    const isWorkshop = WORKSHOP_RE.test(clean);
    const acceptCoreRec = (rec) => {
      if (!rec) return null;
      // Never let a workshop (e.g. "ABMUS @ AAMAS", "CVPR Workshop", "NeurIPS Workshop") hijack a main conference's CORE rank
      if (isWorkshop && !/\bworkshop\b/i.test(rec.t)) return null;
      return rec;
    };

    // Pass 1: Exact normalized full title or alias
    if (index.coreByExact.has(normFull)) {
      const rec = acceptCoreRec(index.coreByExact.get(normFull));
      if (rec) {
        // Guard: if exact title also exists as a journal and there is NO conference signal (e.g. "Intelligent Data Analysis, 25(3)")
        if (!hasConfSignal && index.journalsMap[normFull]) {
          return null;
        }
        return rec;
      }
    }

    // Pass 2: Stripped conference title match (e.g. "International Symposium on Intelligent Data Analysis" or LNCS book "Principles and Practice of Multi-Agent Systems")
    if (normStripped.length >= 6 && index.coreByStripped.has(normStripped)) {
      const rec = acceptCoreRec(index.coreByStripped.get(normStripped));
      // Guard: if venue has no conference signal and already exists as a known journal, let the journal matcher win
      if (rec && (hasConfSignal || (!index.journalsMap[normFull] && !index.journalsMap[normStripped]))) {
        return rec;
      }
    }

    // If workshop has a host-conference tail ("@ AAMAS", "in conjunction with IJCAI"), strip that tail before prefix/acronym matching
    const cleanForMatch = isWorkshop ? clean.replace(HOST_CONF_TAIL_RE, '').trim() : clean;
    const normFullMatch = isWorkshop ? normalizeText(cleanForMatch) : normFull;
    const normStrippedMatch = isWorkshop ? stripConfPrefixes(normFullMatch) : normStripped;

    // Pass 3: Truncated prefix match (Scholar cuts long titles with "…")
    if (isTruncated && normStrippedMatch.length >= 18) {
      let best = null;
      for (const rec of index.coreRecords) {
        if (!acceptCoreRec(rec)) continue;
        for (const candidate of rec.allStripped) {
          if (candidate.startsWith(normStrippedMatch) && normStrippedMatch.length / candidate.length >= 0.55) {
            if (!best || (RANK_ORDER[rec.r] ?? 9) < (RANK_ORDER[best.r] ?? 9)) {
              best = rec;
            }
          }
        }
        for (const candidate of rec.allNorms) {
          if (candidate.startsWith(normFullMatch) && normFullMatch.length >= 20) {
            if (!best || (RANK_ORDER[rec.r] ?? 9) < (RANK_ORDER[best.r] ?? 9)) {
              best = rec;
            }
          }
        }
      }
      if (best) return best;
    }

    // Pass 4: Direct acronym-only venue (e.g., "NeurIPS", "ICML 2024", "IEEE CVPR", "ECML PKDD")
    const acrOnlyCand = cleanForMatch
      .replace(/\b(?:19|20)\d{2}\b/g, '')
      .replace(/\b(?:ieee|acm|usenix|ifip|siam|proc\.?|proceedings|of|the)\b/gi, '')
      .replace(/[^A-Za-z0-9&+\-\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
    if (acrOnlyCand && acrOnlyCand.length >= 2 && acrOnlyCand.length <= 16) {
      const compact = acrOnlyCand.replace(/[\s\-]+/g, '');
      const isShortStop = STOP_ACRONYMS.has(acrOnlyCand) && !hasConfSignal;
      if (!isShortStop) {
        if (index.coreByAcronym.has(acrOnlyCand)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(acrOnlyCand));
          if (hit) return hit;
        }
        if (index.coreByAcronym.has(compact)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(compact));
          if (hit) return hit;
        }
      }
    }

    // Pass 5: Parenthesized uppercase acronyms like "(CVPR)", "(IJCAI)", "(IDA)"
    for (const pa of parenAcronyms) {
      const up = pa.toUpperCase();
      const compact = up.replace(/[\s\-]+/g, '');
      if (up.length >= 3 && !STOP_ACRONYMS.has(up)) {
        if (index.coreByAcronym.has(up)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(up));
          if (hit) return hit;
        }
        if (index.coreByAcronym.has(compact)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(compact));
          if (hit) return hit;
        }
      }
    }

    // Pass 6: Standalone uppercase token acronym of length >= 4 (not in STOP_ACRONYMS)
    const tokensRaw = cleanForMatch.split(/[\s,/:;()]+/).filter(Boolean);
    if (hasConfSignal || tokensRaw.length <= 6) {
      for (const tok of tokensRaw) {
        if (tok.length >= 4 && /^[A-Z][A-Z0-9&+\-]{3,12}$/.test(tok) && !STOP_ACRONYMS.has(tok)) {
          if (index.coreByAcronym.has(tok)) {
            const hit = acceptCoreRec(index.coreByAcronym.get(tok));
            if (hit) return hit;
          }
        }
        // Mixed-case famous acronyms like NeurIPS, InfoVis, EuroSys, UbiComp, RecSys, SenSys, MobiCom, MobiSys, CoNLL, InterSpeech
        if (tok.length >= 5 && /[A-Z]/.test(tok.slice(1)) && /[a-z]/.test(tok)) {
          const up = tok.toUpperCase();
          if (!STOP_ACRONYMS.has(up) && index.coreByAcronym.has(up)) {
            const hit = acceptCoreRec(index.coreByAcronym.get(up));
            if (hit) return hit;
          }
        }
      }
    }

    // Pass 7: High-precision token Jaccard similarity (only when venue clearly looks like a conference)
    if (hasConfSignal) {
      const vTokens = contentTokens(normStrippedMatch);
      if (vTokens.length >= 3) {
        let bestRec = null;
        let bestScore = 0;
        for (const rec of index.coreRecords) {
          if (!acceptCoreRec(rec)) continue;
          if (rec.tokens.length < 3) continue;
          const score = jaccard(vTokens, rec.tokens);
          if (score >= 0.8 && score > bestScore) {
            bestScore = score;
            bestRec = rec;
          }
        }
        if (bestRec) return bestRec;
      }
    }

    return null;
  }

  function matchNationalConference(index, clean, normFull, isTruncated, parenAcronyms) {
    const normNoYear = normFull.replace(/\b(?:19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
    // 1. Exact or alias match
    if (index.natByExact.has(normFull)) return index.natByExact.get(normFull);
    if (index.natByExact.has(normNoYear)) return index.natByExact.get(normNoYear);
    const stripped = stripConfPrefixes(normNoYear);
    if (index.natByExact.has(stripped)) return index.natByExact.get(stripped);
    // 2. Prefix match if truncated or substring match for distinctive French names
    for (const rec of index.natRecords) {
      for (const n of rec.allNorms) {
        if (n.length >= 9 && (normNoYear.includes(n) || (isTruncated && normNoYear.length >= 16 && n.startsWith(normNoYear)))) {
          return rec;
        }
      }
    }
    // 3. Acronym match (exact venue or parenthesized or uppercase token)
    const acrCand = clean
      .replace(/\b(?:19|20)\d{2}\b/g, '')
      .replace(/[^A-Za-z0-9&+\-\s]/g, ' ')
      .trim()
      .toUpperCase();
    if (acrCand && index.natByAcronym.has(acrCand)) {
      return index.natByAcronym.get(acrCand);
    }
    for (const pa of parenAcronyms) {
      const up = pa.toUpperCase();
      if (up.length >= 3 && index.natByAcronym.has(up)) {
        return index.natByAcronym.get(up);
      }
    }
    const words = clean.split(/[\s,/:;()]+/).filter(Boolean);
    for (const w of words) {
      if (w.length >= 3 && /^[A-Z][A-Za-z0-9&]{2,10}$/.test(w)) {
        const up = w.toUpperCase();
        if (up !== 'IC' && up !== 'CAP' && up !== 'SFC' && up !== 'JDS' && up !== 'CFM' && index.natByAcronym.has(up)) {
          return index.natByAcronym.get(up);
        }
      }
    }
    return null;
  }

  const GENERIC_JOURNAL_PREFIXES = new Set([
    'journal', 'proceedings', 'advances', 'annals', 'review', 'reviews',
    'letters', 'transactions', 'studies', 'topics', 'notes', 'series',
    'part', 'volume', 'issue', 'section', 'communications', 'bulletin',
    'archive', 'archives', 'international', 'european', 'american', 'annual',
  ]);

  function matchJournal(index, normFull, isTruncated, cleanRaw, hasVolumeIssue) {
    if (index.journalsMap[normFull]) {
      return { key: normFull, packed: index.journalsMap[normFull] };
    }
    // Try stripping leading "the "
    if (normFull.startsWith('the ') && index.journalsMap[normFull.slice(4)]) {
      return { key: normFull.slice(4), packed: index.journalsMap[normFull.slice(4)] };
    }
    // Fallback: subtitle after ":" ONLY when subtitle clearly indicates a journal or venue has volume(issue)
    // (e.g. "Cybergeo: European Journal of Geography" -> "cybergeo", preventing false match on book/conf titles like "Artificial Intelligence: Methodology, Systems...")
    if (cleanRaw && cleanRaw.includes(':')) {
      const colonIdx = cleanRaw.indexOf(':');
      const beforeColon = normalizeText(cleanRaw.slice(0, colonIdx));
      const afterColon = cleanRaw.slice(colonIdx + 1).trim();
      if (
        beforeColon.length >= 4 &&
        !GENERIC_JOURNAL_PREFIXES.has(beforeColon) &&
        (hasVolumeIssue || JOURNAL_HEURISTIC_RE.test(afterColon)) &&
        index.journalsMap[beforeColon]
      ) {
        return { key: beforeColon, packed: index.journalsMap[beforeColon] };
      }
    }
    // Prefix match for truncated journal titles
    if (isTruncated && normFull.length >= 18) {
      for (const k of index.journalKeys) {
        if (k.startsWith(normFull)) {
          return { key: k, packed: index.journalsMap[k] };
        }
      }
    }
    return null;
  }

  function classifyVenue(rawVenue, index, overrideKey, options) {
    if (overrideKey) {
      return makeOverrideResult(overrideKey);
    }

    const { clean, isTruncated, hasVolumeIssue, parenAcronyms } = cleanVenueString(rawVenue);
    if (!clean) {
      return makeOtherResult('No venue', 'No venue listed on Google Scholar', false);
    }

    // 1. Preprints, Theses, Local open days
    if (PREPRINT_RE.test(clean) || PREPRINT_RE.test(rawVenue || '')) {
      const src = rawVenue || clean;
      const isArxiv = /arxiv/i.test(src);
      const isHal = /\bhal[-\s]?\d|\bhal\b/i.test(src);
      const isBiorxiv = /biorxiv/i.test(src);
      const isMedrxiv = /medrxiv/i.test(src);
      const isSsrn = /ssrn/i.test(src);
      const isReview = /under\s+review|submitted/i.test(src);
      const sub = isArxiv ? 'arXiv' : isHal ? 'HAL' : isBiorxiv ? 'bioRxiv' : isMedrxiv ? 'medRxiv' : isSsrn ? 'SSRN' : isReview ? 'Under Review' : '';
      return makePreprintResult(sub, `Unpublished preprint (${clean})`, isTruncated);
    }
    if (LOCAL_EVENT_RE.test(clean)) {
      return makeOtherResult('Local Event', clean, isTruncated);
    }
    if (THESIS_RE.test(clean)) {
      return makeOtherResult('Thesis / Report', clean, isTruncated);
    }

    const normFull = normalizeText(clean);
    const normStripped = stripConfPrefixes(normFull);

    // Check if this is one of the famous journal series whose name starts with "Proceedings of..."
    const isJournalProcException = JOURNAL_PROCEEDING_EXCEPTIONS.some((re) => re.test(clean));
    const hasConfSignal = !isJournalProcException && CONF_SIGNAL_RE.test(clean);

    // 2. If it's a journal-proceedings exception (e.g. PACMPL, Proc. IEEE, PNAS), check journals first
    if (isJournalProcException) {
      const jm = matchJournal(index, normFull, isTruncated, clean, hasVolumeIssue);
      if (jm) {
        const meta = parseJournalMeta(jm.packed);
        const res = makeJournalResult(clean, meta, 'SJR / CORE', null, options);
        res.isTruncated = isTruncated;
        return res;
      }
    }

    // 2b. Explicit French/National title match BEFORE CORE acronym collision (e.g. "Extraction et Gestion des Connaissances (EGC)" vs CORE2018 "European Grid Conference (EGC)")
    const natTitleHit = matchNationalConference(index, clean, normFull, isTruncated, []);
    if (natTitleHit) {
      return makeNationalResult(natTitleHit, clean, isTruncated);
    }

    // 3. CORE Conferences (ICORE 2026 + historical CORE 2008–2023)
    const coreHit = matchCoreConference(index, clean, normFull, normStripped, isTruncated, hasConfSignal, parenAcronyms);
    if (coreHit) {
      return makeCoreResult(coreHit, isTruncated, options);
    }

    // 4. National Conferences (acronyms + French heuristics)
    const natHit = matchNationalConference(index, clean, normFull, isTruncated, parenAcronyms);
    if (natHit) {
      return makeNationalResult(natHit, clean, isTruncated);
    }
    if (FRENCH_NATIONAL_RE.test(clean) || FRENCH_JOURNEE_RE.test(clean)) {
      return makeNationalResult(null, clean, isTruncated);
    }

    // 5. Journals (SCImago SJR 1999–2025 + CORE 2020)
    if (!hasConfSignal || hasVolumeIssue) {
      const jm = matchJournal(index, normFull, isTruncated, clean, hasVolumeIssue);
      if (jm) {
        const meta = parseJournalMeta(jm.packed);
        const res = makeJournalResult(clean, meta, meta.quartile ? 'SJR' : 'CORE 2020', null, options);
        res.isTruncated = isTruncated;
        return res;
      }
    }

    // Also try journal match even if a journal happens to contain "forum" or "workshop" in rare cases, only exact
    if (hasConfSignal && index.journalsMap[normFull] && !/\b(conference|symposium|proceedings|workshop)\b/i.test(clean)) {
      const meta = parseJournalMeta(index.journalsMap[normFull]);
      const res = makeJournalResult(clean, meta, meta.quartile ? 'SJR' : 'CORE 2020', null, options);
      res.isTruncated = isTruncated;
      return res;
    }

    // 6. Journal name heuristic (for niche/new journals not yet in SJR)
    if (!hasConfSignal && JOURNAL_HEURISTIC_RE.test(clean)) {
      const res = makeJournalResult(clean, { quartile: null, sjr: null, coreJournalRank: null, histStr: null }, 'Journal heuristic', null, options);
      res.isTruncated = isTruncated;
      return res;
    }

    // 7. International conferences & workshops not listed in CORE -> CONF_UNRANKED (inside Conferences group)
    if (/\b(workshops?|wkshp\.?|atelier)\b/i.test(clean)) {
      return makeConfUnrankedResult('Workshop', `Workshop (${clean})`, isTruncated);
    }
    if (hasConfSignal || INTL_CONF_SERIES_RE.test(clean)) {
      return makeConfUnrankedResult('Unranked', `Conference not listed in CORE (${clean})`, isTruncated);
    }
    // 8. Fallback -> OTHER (books, campus events, awards, unrecognized)
    if (/\b(book|chapter|chapitre|handbook|encyclopedia|lecture notes|springer|in:)\b/i.test(clean)) {
      return makeOtherResult('Book / Chapter', clean, isTruncated);
    }
    return makeOtherResult('', clean, isTruncated);
  }

  const CATEGORIES = [
    { key: 'CORE_A_STAR', group: 'confs', label: 'A*', shortLabel: 'A*', fullLabel: 'CORE A*', color: '#16a34a', textColor: '#ffffff' },
    { key: 'CORE_A', group: 'confs', label: 'A', shortLabel: 'A', fullLabel: 'CORE A', color: '#65c466', textColor: '#0f2912' },
    { key: 'CORE_B', group: 'confs', label: 'B', shortLabel: 'B', fullLabel: 'CORE B', color: '#f5b82e', textColor: '#3a2600' },
    { key: 'CORE_C', group: 'confs', label: 'C', shortLabel: 'C', fullLabel: 'CORE C', color: '#f9844a', textColor: '#3b1500' },
    { key: 'NATIONAL', group: 'confs', label: 'National', shortLabel: 'Nat.', fullLabel: 'National Conferences', color: '#a78bfa', textColor: '#1f1047' },
    { key: 'CONF_UNRANKED', group: 'confs', label: 'Unranked', shortLabel: 'Unr.', fullLabel: 'Unranked Confs & Workshops', color: '#d6ccc2', textColor: '#3a2e25' },
    { key: 'JOURNAL_Q1', group: 'journals', label: 'Q1', shortLabel: 'Q1', fullLabel: 'Journal Q1 (SJR)', color: '#0284c7', textColor: '#ffffff' },
    { key: 'JOURNAL_Q2', group: 'journals', label: 'Q2', shortLabel: 'Q2', fullLabel: 'Journal Q2 (SJR)', color: '#38bdf8', textColor: '#062c43' },
    { key: 'JOURNAL_Q3', group: 'journals', label: 'Q3', shortLabel: 'Q3', fullLabel: 'Journal Q3 (SJR)', color: '#7dd3fc', textColor: '#0c354c' },
    { key: 'JOURNAL_Q4', group: 'journals', label: 'Q4', shortLabel: 'Q4', fullLabel: 'Journal Q4 (SJR)', color: '#bae6fd', textColor: '#0c354c' },
    { key: 'JOURNAL_NA', group: 'journals', label: 'N/A', shortLabel: 'N/A', fullLabel: 'Journal (no SJR quartile)', color: '#93c5fd', textColor: '#172554' },
    { key: 'PREPRINT', group: 'other', label: 'Preprint', shortLabel: 'Prep.', fullLabel: 'Preprints (arXiv, HAL…)', color: '#94a3b8', textColor: '#ffffff' },
    { key: 'OTHER', group: 'other', label: 'Other', shortLabel: 'Oth.', fullLabel: 'Other', color: '#eceef1', textColor: '#374151' },
  ];

  return {
    buildIndex,
    classifyVenue,
    cleanVenueString,
    normalizeText,
    CATEGORIES,
  };
});
