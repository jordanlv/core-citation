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
    'IEEE', 'ACM', 'LNCS', 'LNAI', 'CCIS', 'CEUR', 'IFIP', 'SIAM',
    'INFORMATICS', 'APPLIED', 'PROCEEDINGS', 'SYMPOSIUM', 'CONFERENCE',
    'SIMULATION', 'COMPLEX', 'ADVANCES', 'JOURNAL', 'SECURITY', 'DATABASE',
    'LEARNING', 'KNOWLEDGE', 'INTELLIGENCE', 'COMMUNICATIONS', 'ENGINEERING',
    'AUTOMATION', 'ROBOTICS', 'GRAPHICS', 'ALGORITHMS', 'THEORY', 'METHODS',
    'ANALYSIS', 'RESEARCH', 'COMPUTERS', 'INFORMATION', 'TECHNOLOGY',
    'TECHNOLOGIES', 'APPLICATIONS'
  ]);

  const PROCEEDINGS_ONLY_PREFIXES = [
    /^proceedings of the\s+/i,
    /^proceedings of\s+/i,
    /^proceedings\s+/i,
    /^proceeding of the\s+/i,
    /^proceeding of\s+/i,
    /^proc of the\s+/i,
    /^proc of\s+/i,
    /^proc\s+/i,
    /^actes de la\s+/i,
    /^actes des\s+/i,
    /^actes du\s+/i,
    /^the\s+/i,
    /^(?:19|20)\d{2}\s+/i,
    /^\d+(?:st|nd|rd|th|e|eme|er|ere)\s+/i,
    /^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s*(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)?|(?:twen|thir|for|fif|six|seven|eigh|nine)tieth)\s+/i,
    /^(?:ieee\s+cvf|ieee\s+acm|ieee\s+rsj|ieee\s+wic\s+acm|ieee\s+wic|acm\s+ieee|ieee|acm|ifip|siam|usenix)\s+/i,
    /^annual\s+/i,
  ];

  const CONF_BOILERPLATE_PREFIXES = [
    ...PROCEEDINGS_ONLY_PREFIXES,
    /^advances (?:in|on)\s+/i,
    /^(?:joint|biennial)\s+/i,
    /^(?:international|european|asian|pacific|pacificasia|australasian|world|global|national|french|francophone|interdisciplinary)\s+/i,
    /^(?:and\s+interdisciplinary\s+)/i,
    /^(?:conference|symposium|congress|congres|colloque|colloquium|workshop|meeting|forum|summit)\s+(?:on|of|for|in|sur|de|du|des)\s+(?:the\s+)?/i,
    /^(?:conference|symposium|congress|congres|colloque)\s+/i,
  ];

  const CONF_SIGNAL_RE = /\b(conference|conf\.?|symposium|symp\.?|proceedings|proc\.?|congress|congr[eè]s|colloque|colloquium|journ[eé]es?|rencontres?|workshop|wkshp\.?|atelier|s[eé]minaire|seminario|summit|forum|annual meeting|actes|procedia|web of conferences)\b/i;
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
  const FRENCH_JOURNEE_RE = /\bjourn[eé]es?\s+(?:(?:d['’]|de\s+l['’]|de\s+la\s+|de\s+|des\s+|sur\s+l(?:a|e|es)\s+|sur\s+)?(?:robotique|ia\b|intelligence\s+artificielle|informatique|automatique|traitement|syst[eè]mes|donn[eé]es|apprentissage|vision|s[eé]curit[eé]|logique|mod[eè]les|simulation|ing[eé]nierie))/i;

  const JOURNAL_HEURISTIC_RE = /\b(journal\s+of|transactions\s+on|annals\s+of|review\s+of|revue\s+(?:d['’]|de\s+|des\s+|fran[cç]aise|internationale|ouverte)|letters\s+on|bulletin\s+of|archives\s+of|communications\s+(?:in|of)\s+the|international\s+journal|european\s+journal|ieee\s+trans\.?|acm\s+trans\.?)\b/i;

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
      .replace(/\bintenational\b/g, 'international')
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

  function stripWithList(norm, prefixes) {
    let cur = norm;
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const re of prefixes) {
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

  function stripProceedingsOnly(norm) {
    return stripWithList(norm, PROCEEDINGS_ONLY_PREFIXES);
  }

  function stripConfPrefixes(norm) {
    return stripWithList(norm, CONF_BOILERPLATE_PREFIXES);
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

    // Strip trailing DOI (e.g. ", 10.1007/s00158-026-04249-2") and parenthesized URLs (e.g. "(https://doi.org/...)")
    s = s.replace(/\s*\(https?:\/\/[^)]+\)/gi, '').trim();
    s = s.replace(/,\s*10\.\d{4,9}\/\S+\s*$/i, '').trim();

    // Detect volume/issue patterns typical of journals: "25 (3), 101-120", "35 (4), exaf005", "67 (81), 1--22", "8 (CSCW1)", "238, 121900"
    const hasVolumeIssue =
      /\b\d+\s*\([^)]{1,16}\)\s*(?:,\s*(?:[a-z]{0,6}\d+(?:[-–—]+\d+)?))?\s*$/i.test(s) ||
      /\s+\d{1,4},\s*[a-z]{0,6}\d+(?:[-–—]+\d+)?\s*$/i.test(s) ||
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
        .replace(/,\s*(?:pp?\.?\s*)?[a-z]?\d+(?:\s*[-–—]+\s*[a-z]?\d+)+\s*$/i, '')
        .replace(/,\s*(?:vol\.?\s*)?\d+\s*\([^)]{1,20}\)\s*$/i, '')
        .replace(/\s+\d+\s*\((?:MATEC|CEUR|LNCS|LNAI|CCIS|EPJ)[^)]*$/i, '')
        .replace(/\s+\d+\s*\([^)]{1,16}\)\s*$/i, '')
        .replace(/,\s*(?:article\s+)?[a-z]{0,6}\d{3,}\s*$/i, '')
        .replace(/(?:,\s*|\s*[-–—]\s*|\s+)(?:vol(?:ume)?\.?|no\.?|issue|part)\s*(?:\d+|[ivxlcdm]+)\s*$/i, '')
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
      // Handle inverted CORE titles like "Logics in Artificial Intelligence, European Conference"
      const invMatch = rec.t.match(/^(.+?),\s*(?:european|international|acm|ieee|annual|australasian|asian|pacific)\b/i);
      if (invMatch) {
        const invStripped = stripConfPrefixes(normalizeText(invMatch[1]));
        if (invStripped && invStripped.length >= 6 && !allStripped.includes(invStripped)) {
          allStripped.push(invStripped);
        }
      }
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
      const allTokens = new Set();
      for (const s of allStripped) {
        for (const tok of contentTokens(s)) allTokens.add(tok);
      }
      const enriched = {
        ...rec,
        normTitle,
        strippedTitle,
        allNorms,
        allStripped,
        tokens: contentTokens(strippedTitle),
        allTokens,
      };
      coreRecords.push(enriched);

      for (const n of allNorms) {
        putBest(coreByExact, n, enriched);
        const procStripped = stripProceedingsOnly(n);
        if (procStripped && procStripped !== n) putBest(coreByExact, procStripped, enriched);
      }
      for (const s of allStripped) {
        if (s.length >= 6) {
          if (!coreByStripped.has(s)) coreByStripped.set(s, []);
          const bucket = coreByStripped.get(s);
          if (!bucket.includes(enriched)) bucket.push(enriched);
        }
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
      if (rec.al) {
        for (const al of rec.al) {
          if (al.length >= 3 && al.length <= 12 && /^[A-Z0-9&+\-]+$/.test(al)) {
            natByAcronym.set(al.trim().toUpperCase(), enriched);
          }
        }
      }
    }

    const journalKeys = Object.keys(journalsMap || {});
    // Build a unique-only stopword-stripped index for exact ISO-4 abbreviation & missing-"the"/"and" matching (0% collision risk)
    const journalsNoStop = new Map();
    const stripJStop = (s) => s.replace(/\b(?:the|of|on|and|in|for|to)\b/g, ' ').replace(/\s+/g, ' ').trim();
    for (const k of journalKeys) {
      if (k.length < 8) continue;
      const sk = stripJStop(k);
      if (sk.length < 6 || sk === k) continue;
      if (!journalsNoStop.has(sk)) journalsNoStop.set(sk, k);
      else if (journalsNoStop.get(sk) !== k) {
        // Collision across distinct journal keys: only keep if they point to identical packed data (e.g. aliases), else invalidate
        const prevKey = journalsNoStop.get(sk);
        if (prevKey !== null && journalsMap[prevKey] !== journalsMap[k]) {
          journalsNoStop.set(sk, null);
        }
      }
    }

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
      journalsNoStop,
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

    const badgeLabel = q ? `Journal · ${q}` : 'Journal · N/A';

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
    if (meta.sjr) detailParts.push(`SJR ${meta.sjr}`);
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

  const WORKSHOP_RE = /\b(workshop|workshops|wkshp\.?|atelier|doctoral\s+consortium|tutorial|companion|co-?located\s+with|in\s+conjunction\s+with|(?:fall|spring|summer|winter|student|doctoral)\s+symposium|satellite\s+(?:symposium|workshop|event))\b/i;
  const SATELLITE_RE = /(@|\bcompanion\b|co-?located\s+with|in\s+conjunction\s+with|satellite\s+(?:symposium|workshop|event)|doctoral\s+consortium|tutorial|(?:fall|spring|summer|winter|student|doctoral)\s+symposium)/i;
  const HOST_CONF_TAIL_RE = /\s*(?:@\s*|co-?located\s+with\s+|(?:held\s+)?in\s+conjunction\s+with\s+|satellite\s+(?:workshop|event)\s+(?:of|at)\s+).*$/i;

  function acronymTitleCompatible(rec, normStrippedMatch, acrKey, isTruncated, normFullMatch) {
    const acrNorm = normalizeText(acrKey);
    const escapedAcr = acrNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const withoutAcr = (escapedAcr
      ? normStrippedMatch.replace(new RegExp(`\\b${escapedAcr}\\b`, 'g'), ' ')
      : normStrippedMatch
    )
      .replace(/\b(?:19|20)\d{2}\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const vTokens = contentTokens(withoutAcr);
    // Acronym-only or very short venues (e.g. "CCS 2023", "Proc. of KR 2006", "IEEE CVPR")
    if (vTokens.length < 2) return true;
    // Truncated title whose visible fragment is a prefix of the conference's official title (e.g. "ECAI 2006: 17th European Conference on ...")
    if (isTruncated && normFullMatch) {
      const cleanedFull = normFullMatch.replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/\s+/g, ' ').trim();
      for (const n of rec.allNorms) {
        if (cleanedFull.includes(n.slice(0, Math.min(n.length, 16)))) return true;
      }
    }
    if (!rec.allTokens || !rec.allTokens.size) return true;
    for (const vt of vTokens) {
      if (rec.allTokens.has(vt)) return true;
      const vSing = vt.length >= 4 && vt.endsWith('s') ? vt.slice(0, -1) : vt;
      for (const rt of rec.allTokens) {
        const rSing = rt.length >= 4 && rt.endsWith('s') ? rt.slice(0, -1) : rt;
        if (vSing === rSing) return true;
        if (vt.length >= 6 && rt.length >= 6 && vt.slice(0, 6) === rt.slice(0, 6)) return true;
      }
    }
    return false;
  }

  function matchCoreConference(index, clean, normFull, normStripped, isTruncated, hasConfSignal, parenAcronyms) {
    const isSatellite = SATELLITE_RE.test(clean);
    const isWorkshop = WORKSHOP_RE.test(clean) || isSatellite;
    const acceptCoreRec = (rec, allowHistoricalWorkshopExact) => {
      if (!rec) return null;
      // Never let a satellite workshop ("ABMUS @ AAMAS", "CVPR Workshop", "AAAI Fall Symposium") hijack a main conference's CORE rank.
      // Exception: historical workshop edition whose EXACT stripped topic matches a CORE conference (e.g. "European Workshop on Logics in AI" -> JELIA) with NO satellite marker.
      if (isWorkshop && !/\bworkshop\b/i.test(rec.t)) {
        if (!allowHistoricalWorkshopExact || isSatellite) return null;
      }
      return rec;
    };

    const QUALIFIER_WORDS = ['european', 'asian', 'australasian', 'pacific', 'canadian', 'brazilian', 'mexican', 'chinese', 'japanese', 'korean', 'indian', 'african', 'french', 'german', 'spanish', 'italian', 'iberoamerican', 'latin', 'joint'];

    function pickBestStrippedCandidate(candidates, normFullText, allowWorkshopExact) {
      if (!candidates || !candidates.length) return null;
      const valid = candidates.filter((c) => acceptCoreRec(c, allowWorkshopExact));
      if (!valid.length) return null;
      if (valid.length === 1) {
        const vQuals = QUALIFIER_WORDS.filter((q) => normFullText.includes(q));
        if (vQuals.length) {
          const recText = valid[0].allNorms.join(' ');
          const recQuals = QUALIFIER_WORDS.filter((q) => recText.includes(q));
          if (recQuals.length && !vQuals.some((q) => recQuals.includes(q))) return null;
        }
        return valid[0];
      }
      const distinctAcronyms = new Set(valid.map((c) => (c.a || c.t).toUpperCase()));
      if (distinctAcronyms.size === 1) {
        valid.sort((a, b) => (RANK_ORDER[a.r] ?? 9) - (RANK_ORDER[b.r] ?? 9));
        return valid[0];
      }
      const vQuals = QUALIFIER_WORDS.filter((q) => normFullText.includes(q));
      if (vQuals.length) {
        const matchingQual = valid.filter((c) => {
          const recText = c.allNorms.join(' ');
          return vQuals.some((q) => recText.includes(q));
        });
        if (matchingQual.length === 1) return matchingQual[0];
        if (matchingQual.length > 1) {
          const uniqMatch = new Set(matchingQual.map((c) => (c.a || c.t).toUpperCase()));
          if (uniqMatch.size === 1) {
            matchingQual.sort((a, b) => (RANK_ORDER[a.r] ?? 9) - (RANK_ORDER[b.r] ?? 9));
            return matchingQual[0];
          }
        }
      }
      return null;
    }

    // Guard: publisher-only strings like "AAAI Press", "ACM Press", "MIT Press" are publishers, not conferences
    if (/^(?:[A-Za-z0-9&+\-]+\s+){1,3}press$/i.test(clean) && !hasConfSignal) {
      return null;
    }

    // Pass 1: Exact normalized full title or proceedings-stripped full title (preserves "European" vs "International Joint"!)
    // Also test without trailing parenthesized note like "(CoG)" or "(Part of EvoStar)" — guarding against mismatched acronyms like "(CCS 2015)" != "CxS"
    const trailParenMatch = clean.match(/\s*\(([^)]{2,30})\)\s*$/);
    const trailParenText = trailParenMatch ? trailParenMatch[1].trim() : '';
    const trailParenAcr = trailParenText && /^[A-Za-z][A-Za-z0-9&+\-]{1,10}(?:\s+(?:19|20)?\d{2})?$/.test(trailParenText)
      ? trailParenText.replace(/\s+(?:19|20)?\d{2}$/, '').toUpperCase()
      : '';
    const cleanNoTrailParen = trailParenMatch ? clean.slice(0, trailParenMatch.index).trim() : clean;
    const normNoTrailParen = cleanNoTrailParen !== clean ? normalizeText(cleanNoTrailParen) : '';
    const normProcStripped = stripProceedingsOnly(normFull);
    const normProcStrippedNoParen = normNoTrailParen ? stripProceedingsOnly(normNoTrailParen) : '';
    const parenAcrCompatible = (rec) => {
      if (!trailParenAcr || !rec || !rec.a) return true;
      const recAcr = rec.a.trim().toUpperCase();
      if (recAcr === trailParenAcr) return true;
      if (rec.al && rec.al.some((a) => a.trim().toUpperCase() === trailParenAcr)) return true;
      return false;
    };
    for (const [exactCand, usedNoParen] of [
      [normFull, false],
      [normProcStripped, false],
      [normNoTrailParen, true],
      [normProcStrippedNoParen, true],
    ]) {
      if (exactCand && index.coreByExact.has(exactCand)) {
        const rec = acceptCoreRec(index.coreByExact.get(exactCand), false);
        if (rec && (!usedNoParen || parenAcrCompatible(rec))) return { rec, score: 96 };
      }
    }

    // Pass 2: Stripped conference title match (disambiguated by regional qualifiers; requires >= 3 content tokens if no conf signal)
    const strippedCandidatesToTry = [[normStripped, false]];
    if (normNoTrailParen) {
      const sNoParen = stripConfPrefixes(normNoTrailParen);
      if (sNoParen && sNoParen !== normStripped) strippedCandidatesToTry.push([sNoParen, true]);
    }
    if (clean.includes(':')) {
      const colonIdx = clean.indexOf(':');
      const afterColon = clean.slice(colonIdx + 1).trim();
      if (/^(?:\d+(?:st|nd|rd|th)|(?:19|20)\d{2}|proceedings|post[\s-]?proceedings|revised|selected|volume|vol\.|part|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)/i.test(afterColon)) {
        const beforeColon = stripConfPrefixes(
          normalizeText(clean.slice(0, colonIdx)).replace(/\b(?:19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim()
        );
        if (beforeColon.length >= 10 && !strippedCandidatesToTry.some(([s]) => s === beforeColon)) {
          strippedCandidatesToTry.push([beforeColon, false]);
        }
      }
    }
    for (const [sc, usedNoParen] of strippedCandidatesToTry) {
      const variants = [sc];
      if (hasConfSignal && sc.length >= 10) {
        if (sc.endsWith('s')) variants.push(sc.slice(0, -1));
        else variants.push(sc + 's');
      }
      for (const cand of variants) {
        if (cand.length >= 6 && index.coreByStripped.has(cand)) {
          const scTokens = contentTokens(cand);
          if (!hasConfSignal && scTokens.length < 3) continue;
          const allowWorkshopExact = !isSatellite && scTokens.length >= 3;
          const rec = pickBestStrippedCandidate(index.coreByStripped.get(cand), normFull, allowWorkshopExact);
          if (rec && (!usedNoParen || parenAcrCompatible(rec))) return { rec, score: 88 };
        }
      }
    }

    // If workshop has a host-conference tail ("@ AAMAS", "in conjunction with IJCAI"), strip that tail before prefix/acronym matching
    const cleanForMatch = isWorkshop ? clean.replace(HOST_CONF_TAIL_RE, '').trim() : clean;
    const normFullMatch = isWorkshop ? normalizeText(cleanForMatch) : normFull;
    const normStrippedMatch = isWorkshop ? stripConfPrefixes(normFullMatch) : normStripped;

    // Pass 3: Truncated prefix match (Scholar cuts long titles with "…")
    const normProcMatch = isWorkshop ? stripProceedingsOnly(normFullMatch) : normProcStripped;
    const hasTopicAfterPrefix = contentTokens(normStrippedMatch).length >= 1 && normStrippedMatch.length >= 9;
    if (isTruncated && (normStrippedMatch.length >= 16 || (normProcMatch.length >= 24 && hasTopicAfterPrefix))) {
      let best = null;
      const uniqueMatches = [];
      const uniqueNormMatches = [];
      for (const rec of index.coreRecords) {
        if (!acceptCoreRec(rec, false)) continue;
        let matchedUnique = false;
        if (normStrippedMatch.length >= 16) {
          for (const candidate of rec.allStripped) {
            if (candidate.startsWith(normStrippedMatch)) {
              const ratio = normStrippedMatch.length / candidate.length;
              if (ratio >= 0.55) {
                if (!best || (RANK_ORDER[rec.r] ?? 9) < (RANK_ORDER[best.r] ?? 9)) {
                  best = rec;
                }
              } else if (ratio >= 0.35 && !matchedUnique) {
                uniqueMatches.push(rec);
                matchedUnique = true;
              }
            }
          }
        }
        let matchedUniqueNorm = false;
        if (hasTopicAfterPrefix) {
          for (const candidate of rec.allNorms) {
            if (normFullMatch.length >= 20 && candidate.startsWith(normFullMatch)) {
              if (!best || (RANK_ORDER[rec.r] ?? 9) < (RANK_ORDER[best.r] ?? 9)) {
                best = rec;
              }
            } else if (normProcMatch.length >= 24 && candidate.startsWith(normProcMatch)) {
              const ratio = normProcMatch.length / candidate.length;
              if (ratio >= 0.7 && !matchedUniqueNorm) {
                uniqueNormMatches.push(rec);
                matchedUniqueNorm = true;
              }
            }
          }
        }
      }
      if (best) return { rec: best, score: 82 };
      if (uniqueMatches.length === 1) return { rec: uniqueMatches[0], score: 80 };
      if (uniqueNormMatches.length === 1) return { rec: uniqueNormMatches[0], score: 80 };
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
          const hit = acceptCoreRec(index.coreByAcronym.get(acrOnlyCand), false);
          if (hit) return { rec: hit, score: 84 };
        }
        if (index.coreByAcronym.has(compact)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(compact), false);
          if (hit) return { rec: hit, score: 84 };
        }
      }
    }

    // Pass 5: Parenthesized uppercase acronyms like "(CVPR)", "(IJCAI)", "(IDA)"
    for (const pa of parenAcronyms) {
      const up = pa.toUpperCase();
      const compact = up.replace(/[\s\-]+/g, '');
      if (up.length >= 3 && !STOP_ACRONYMS.has(up)) {
        if (index.coreByAcronym.has(up)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(up), false);
          if (hit && acronymTitleCompatible(hit, normStrippedMatch, up, isTruncated, normFullMatch)) return { rec: hit, score: 78 };
        }
        if (index.coreByAcronym.has(compact)) {
          const hit = acceptCoreRec(index.coreByAcronym.get(compact), false);
          if (hit && acronymTitleCompatible(hit, normStrippedMatch, compact, isTruncated, normFullMatch)) return { rec: hit, score: 78 };
        }
      }
    }

    // Pass 6: Standalone uppercase token acronym of length >= 4 (also handles hyphen/apostrophe-joined acronyms)
    const tokensRaw = cleanForMatch
      .split(/[\s,/:;()]+/)
      .flatMap((t) => {
        const strippedYr = t.replace(/['’\-](?:19|20)?\d{2}$/, '');
        const parts = strippedYr.split('-').filter(Boolean);
        return parts.length > 1 ? [strippedYr, ...parts] : [strippedYr];
      })
      .filter(Boolean);
    const startsWithAcrYear = /^[A-Z][A-Z0-9&+\-]{2,10}\s+(?:19|20)\d{2}\s*:/.test(cleanForMatch);
    if (hasConfSignal || tokensRaw.length <= 6 || startsWithAcrYear) {
      for (const tok of tokensRaw) {
        if (tok.length >= 4 && /^[A-Z][A-Z0-9&+\-]{3,12}$/.test(tok) && !STOP_ACRONYMS.has(tok)) {
          if (index.coreByAcronym.has(tok)) {
            const hit = acceptCoreRec(index.coreByAcronym.get(tok), false);
            if (hit && acronymTitleCompatible(hit, normStrippedMatch, tok, isTruncated, normFullMatch)) return { rec: hit, score: 76 };
          }
        }
        if (tok.length >= 5 && /[A-Z]/.test(tok.slice(1)) && /[a-z]/.test(tok)) {
          const up = tok.toUpperCase();
          if (!STOP_ACRONYMS.has(up) && index.coreByAcronym.has(up)) {
            const hit = acceptCoreRec(index.coreByAcronym.get(up), false);
            if (hit && acronymTitleCompatible(hit, normStrippedMatch, up, isTruncated, normFullMatch)) return { rec: hit, score: 76 };
          }
        }
      }
    }

    // Pass 7: High-precision token Jaccard similarity
    const vTokens = contentTokens(normStrippedMatch);
    const minTokens = hasConfSignal ? 3 : 4;
    const minScore = hasConfSignal ? 0.8 : 0.9;
    if (vTokens.length >= minTokens) {
      let bestRec = null;
      let bestScore = 0;
      for (const rec of index.coreRecords) {
        if (!acceptCoreRec(rec, false)) continue;
        if (rec.tokens.length < minTokens) continue;
        const score = jaccard(vTokens, rec.tokens);
        if (score >= minScore && score > bestScore) {
          bestScore = score;
          bestRec = rec;
        }
      }
      if (bestRec) return { rec: bestRec, score: 72 };
    }

    return null;
  }

  function matchNationalConference(index, clean, normFull, isTruncated, parenAcronyms) {
    const normNoYear = normFull.replace(/\b(?:19|20)\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
    // 1. Exact or alias match
    if (index.natByExact.has(normFull)) return { rec: index.natByExact.get(normFull), score: 98 };
    if (index.natByExact.has(normNoYear)) return { rec: index.natByExact.get(normNoYear), score: 98 };
    const stripped = stripConfPrefixes(normNoYear);
    if (index.natByExact.has(stripped)) return { rec: index.natByExact.get(stripped), score: 96 };
    // 2. Prefix match if truncated or substring match for distinctive national names
    for (const rec of index.natRecords) {
      for (const n of rec.allNorms) {
        if (n.length >= 9 && (normNoYear.includes(n) || (isTruncated && normNoYear.length >= 16 && n.startsWith(normNoYear)) || (isTruncated && stripped.length >= 16 && n.startsWith(stripped)))) {
          return { rec, score: 96 };
        }
      }
    }
    // 3. Acronym match (exact venue or parenthesized or uppercase token, also splitting on hyphens like "AFCET-RFIA")
    const acrCand = clean
      .replace(/\b(?:19|20)\d{2}\b/g, '')
      .replace(/[^A-Za-z0-9&+\-\s]/g, ' ')
      .trim()
      .toUpperCase();
    if (acrCand && index.natByAcronym.has(acrCand)) {
      return { rec: index.natByAcronym.get(acrCand), score: 74 };
    }
    for (const pa of parenAcronyms) {
      const up = pa.toUpperCase();
      if (up.length >= 3 && index.natByAcronym.has(up)) {
        return { rec: index.natByAcronym.get(up), score: 74 };
      }
    }
    const words = clean
      .split(/[\s,/:;()]+/)
      .flatMap((w) => {
        const strippedYr = w.replace(/['’\-](?:19|20)?\d{2}$/, '');
        const parts = strippedYr.split('-').filter(Boolean);
        return parts.length > 1 ? [strippedYr, ...parts] : [strippedYr];
      })
      .filter(Boolean);
    for (const w of words) {
      if (w.length >= 3 && /^[A-Z][A-Za-z0-9&]{2,10}$/.test(w)) {
        const up = w.toUpperCase();
        if (up !== 'IC' && up !== 'CAP' && up !== 'SFC' && up !== 'JDS' && up !== 'CFM' && index.natByAcronym.has(up)) {
          return { rec: index.natByAcronym.get(up), score: 74 };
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

  const JOURNAL_ABBREV_MAP = {
    j: ['journal of', 'journal'],
    int: ['international'],
    intl: ['international'],
    trans: ['transactions on', 'transactions'],
    proc: ['proceedings of the', 'proceedings of'],
    rev: ['review', 'revue'],
    ann: ['annals of', 'annals'],
    bull: ['bulletin of', 'bulletin'],
    comm: ['communications'],
    commun: ['communications'],
    lett: ['letters'],
    artif: ['artificial'],
    intell: ['intelligence'],
    comput: ['computer', 'computing', 'computational'],
    syst: ['systems', 'system'],
    sci: ['science', 'sciences'],
    soc: ['social', 'societies'],
    simul: ['simulation'],
    math: ['mathematics', 'mathematical'],
    eng: ['engineering'],
    technol: ['technology'],
    inform: ['information'],
    inf: ['information'],
    appl: ['applied'],
    theor: ['theoretical'],
    autom: ['automatic', 'automation'],
    res: ['research'],
    manag: ['management'],
    environ: ['environmental'],
    model: ['modeling', 'modelling'],
    robot: ['robotics'],
    mach: ['machine'],
    learn: ['learning'],
    netw: ['networks'],
    secur: ['security'],
    softw: ['software'],
    univ: ['universal'],
    eur: ['european'],
    am: ['american'],
    natl: ['national'],
    acad: ['academy'],
    phil: ['philosophical'],
    philos: ['philosophical'],
    stat: ['statistics', 'statistical'],
    econ: ['economics', 'economic'],
    geogr: ['geography', 'geographical'],
    biol: ['biology', 'biological'],
    med: ['medicine', 'medical'],
    phys: ['physics', 'physical'],
    chem: ['chemistry', 'chemical'],
    ecol: ['ecology', 'ecological'],
    psychol: ['psychology', 'psychological'],
    cogn: ['cognitive'],
    linguist: ['linguistics'],
    anal: ['analysis'],
    surv: ['surveys', 'survey'],
    geom: ['geomatique', 'geometry'],
  };

  function expandJournalAbbreviations(cleanRaw) {
    if (!cleanRaw) return [];
    const tokens = normalizeText(cleanRaw.replace(/[-‐‑‒–—]/g, ' ')).split(' ').filter(Boolean);
    if (tokens.length < 2 || tokens.length > 10) return [];
    let hasAbbrev = false;
    const slotOptions = tokens.map((t) => {
      if (JOURNAL_ABBREV_MAP[t]) {
        hasAbbrev = true;
        return JOURNAL_ABBREV_MAP[t];
      }
      return [t];
    });
    if (!hasAbbrev) return [];
    // Generate up to 16 deterministic expansions (exact lookup only -> 0% false positives)
    let results = [''];
    for (const opts of slotOptions) {
      const next = [];
      for (const prefix of results) {
        for (const opt of opts) {
          next.push(prefix ? `${prefix} ${opt}` : opt);
          if (next.length >= 16) break;
        }
        if (next.length >= 16) break;
      }
      results = next;
    }
    return results;
  }

  function matchJournal(index, normFull, isTruncated, cleanRaw, hasVolumeIssue) {
    const candidates = [normFull];
    if (normFull.startsWith('the ')) candidates.push(normFull.slice(4));
    if (cleanRaw) {
      if (/[-‐‑‒–—]/.test(cleanRaw)) {
        const hyphenSpaced = normalizeText(cleanRaw.replace(/[-‐‑‒–—]/g, ' '));
        if (hyphenSpaced && !candidates.includes(hyphenSpaced)) {
          candidates.push(hyphenSpaced);
          if (hyphenSpaced.startsWith('the ')) candidates.push(hyphenSpaced.slice(4));
        }
      }
      if (/\([A-Za-z0-9&+\-\s]{2,16}\)/.test(cleanRaw)) {
        const strippedRaw = cleanRaw.replace(/\s*\([A-Za-z0-9&+\-\s]{2,16}\)/g, '');
        const withoutParen = normalizeText(strippedRaw);
        if (withoutParen.length >= 5 && !candidates.includes(withoutParen)) candidates.push(withoutParen);
        if (/[-‐‑‒–—]/.test(strippedRaw)) {
          const wpSpaced = normalizeText(strippedRaw.replace(/[-‐‑‒–—]/g, ' '));
          if (wpSpaced.length >= 5 && !candidates.includes(wpSpaced)) candidates.push(wpSpaced);
        }
      }
    }
    let unrankedFallback = null;
    const checkKey = (k, score) => {
      if (!k || !index.journalsMap[k]) return null;
      const packed = index.journalsMap[k];
      if (packed && packed !== 'J') return { key: k, packed, score };
      if (!unrankedFallback) unrankedFallback = { key: k, packed, score };
      return null;
    };

    for (const c of candidates) {
      const hit = checkKey(c, 96);
      if (hit) return hit;
    }
    // Check unique stopword-stripped match (e.g. "Logic Journal of IGPL" -> "Logic Journal of the IGPL")
    const stripJStop = (s) => s.replace(/\b(?:the|of|on|and|in|for|to)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (index.journalsNoStop) {
      for (const c of candidates) {
        const sk = stripJStop(c);
        const mappedKey = sk.length >= 6 ? index.journalsNoStop.get(sk) : null;
        const hit = checkKey(mappedKey, 95);
        if (hit) return hit;
      }
    }
    // Generic ISO-4 / BibTeX abbreviation expansion (exact or unique stopword-stripped lookup only)
    for (const expanded of expandJournalAbbreviations(cleanRaw)) {
      const hit1 = checkKey(expanded, 94);
      if (hit1) return hit1;
      if (index.journalsNoStop) {
        const sk = stripJStop(expanded);
        const mappedKey = sk.length >= 6 ? index.journalsNoStop.get(sk) : null;
        const hit2 = checkKey(mappedKey, 94);
        if (hit2) return hit2;
      }
    }
    if (unrankedFallback) return unrankedFallback;
    // Fallback: subtitle after ":" ONLY when subtitle clearly indicates a journal or venue has volume(issue)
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
        return { key: beforeColon, packed: index.journalsMap[beforeColon], score: 84 };
      }
    }
    // Prefix match for truncated journal titles: require UNIQUE match to prevent wrong-quartile collisions
    if (isTruncated && normFull.length >= 18) {
      let uniqueKey = null;
      let count = 0;
      for (const k of index.journalKeys) {
        if (k.startsWith(normFull)) {
          uniqueKey = k;
          count++;
          if (count > 1) break;
        }
      }
      if (count === 1 && uniqueKey) {
        return { key: uniqueKey, packed: index.journalsMap[uniqueKey], score: 78 };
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

    // 1. Strict pre-filters: Preprints, Local events, Theses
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
    const isJournalProcException = JOURNAL_PROCEEDING_EXCEPTIONS.some((re) => re.test(clean));
    const hasConfSignal = !isJournalProcException && CONF_SIGNAL_RE.test(clean);
    const hasHardConfWord = !isJournalProcException && /\b(conference|symposium|proceedings|workshop)\b/i.test(clean);

    const isAllCapsAcronym = /^[A-Z][A-Z0-9&+\-]{1,7}$/.test(clean.replace(/\b(?:19|20)\d{2}\b/g, '').trim());

    // 2. Scored candidate arbitration across CORE Conferences, SCImago Journals, and National Conferences
    const candidates = [];

    const coreHit = matchCoreConference(index, clean, normFull, normStripped, isTruncated, hasConfSignal, parenAcronyms);
    if (coreHit) {
      const score = coreHit.score + (hasConfSignal ? 15 : 0) + (isAllCapsAcronym && !hasVolumeIssue ? 20 : 0) - (hasVolumeIssue && !hasConfSignal ? 25 : 0);
      candidates.push({ kind: 'CORE', score, hit: coreHit.rec });
    }

    const journalHit = matchJournal(index, normFull, isTruncated, clean, hasVolumeIssue);
    if (journalHit) {
      const confPenalty = hasHardConfWord && !hasVolumeIssue ? 35 : hasConfSignal && !hasVolumeIssue ? 10 : 0;
      const acrPenalty = isAllCapsAcronym && !hasVolumeIssue ? 20 : 0;
      const score = journalHit.score + (hasVolumeIssue ? 20 : 0) + (isJournalProcException ? 25 : 0) - confPenalty - acrPenalty;
      if (score >= 68) {
        candidates.push({ kind: 'JOURNAL', score, hit: journalHit });
      }
    }

    const natHit = matchNationalConference(index, clean, normFull, isTruncated, parenAcronyms);
    if (natHit) {
      const score = natHit.score + (hasConfSignal ? 10 : 0) - (hasVolumeIssue && !hasConfSignal ? 20 : 0);
      candidates.push({ kind: 'NATIONAL', score, hit: natHit.rec });
    }

    if (candidates.length) {
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (best.kind === 'CORE') {
        return makeCoreResult(best.hit, isTruncated, options);
      }
      if (best.kind === 'JOURNAL') {
        const meta = parseJournalMeta(best.hit.packed);
        const res = makeJournalResult(clean, meta, meta.quartile ? 'SJR' : 'Journal', null, options);
        res.isTruncated = isTruncated;
        return res;
      }
      if (best.kind === 'NATIONAL') {
        return makeNationalResult(best.hit, clean, isTruncated);
      }
    }

    // 3. National conference phrasing heuristic
    if (FRENCH_NATIONAL_RE.test(clean) || FRENCH_JOURNEE_RE.test(clean)) {
      return makeNationalResult(null, clean, isTruncated);
    }

    // 4. Journal name heuristic (for niche/new journals not yet in SJR)
    if (!hasConfSignal && JOURNAL_HEURISTIC_RE.test(clean)) {
      const res = makeJournalResult(clean, { quartile: null, sjr: null, coreJournalRank: null, histStr: null }, 'Journal heuristic', null, options);
      res.isTruncated = isTruncated;
      return res;
    }

    // 5. International conferences & workshops not listed in CORE -> CONF_UNRANKED
    if (/\b(workshops?|wkshp\.?|atelier)\b/i.test(clean)) {
      return makeConfUnrankedResult('Workshop', `Workshop (${clean})`, isTruncated);
    }
    if (hasConfSignal || INTL_CONF_SERIES_RE.test(clean)) {
      return makeConfUnrankedResult('Unranked', `Conference not listed in CORE (${clean})`, isTruncated);
    }
    // 6. Fallback -> OTHER (books, campus events, awards, unrecognized)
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
