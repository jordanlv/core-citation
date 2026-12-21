#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const C = require(path.join(ROOT, 'src', 'classifier.js'));

let totalChecks = 0;
let failedChecks = 0;

function assert(cond, message) {
  totalChecks++;
  if (!cond) {
    failedChecks++;
    console.error(`  FAIL: ${message}`);
  }
}

// ============================================================================
// 1. Static safety, syntax & store-compliance checks
// ============================================================================
console.log('1. Static checks (syntax, AMO compliance, manifest limits)...');

for (const rel of ['src/classifier.js', 'src/content.js', 'src/popup.js']) {
  const full = path.join(ROOT, rel);
  try {
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
    assert(true, `syntax ${rel}`);
  } catch (err) {
    assert(false, `syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
  }
  const src = fs.readFileSync(full, 'utf8');
  assert(!/\binnerHTML\b/.test(src), `innerHTML found in ${rel} (forbidden for Firefox AMO)`);
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
assert(manifest.name.length <= 45, `manifest.name length ${manifest.name.length} > 45 (Firefox AMO limit)`);
assert(manifest.description.length <= 132, `manifest.description length ${manifest.description.length} > 132 (Chrome Web Store limit)`);

// ============================================================================
// 2. Build classifier index
// ============================================================================
const idx = C.buildIndex(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'core_confs.json'), 'utf8')),
  JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'journals.json'), 'utf8')),
  JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'national_confs.json'), 'utf8'))
);

// ============================================================================
// 3. Targeted unit & edge-case tests (from real bugs across the 6 profiles)
// ============================================================================
console.log('2. Unit & edge-case tests...');

const UNIT_CASES = [
  // [venue, year, rankByYear, expectedCategory, expectedBadgeSubstring?]
  // Regional & topic disambiguation (ECAI vs IJCAI vs KI vs AIMSA)
  ['Proceedings of the 15th European Conference on Artificial Intelligence, 731-735', 2002, true, 'CORE_A', 'CORE A · ECAI'],
  ['Proceeding of the 2006 conference on ECAI 2006: 17th European Conference on …', 2006, true, 'CORE_A', 'CORE A · ECAI'],
  ['Proceedings of the 23rd International Joint Conference on Artificial Intelligence', 2013, true, 'CORE_A_STAR', 'CORE A* · IJCAI'],
  ['Twenty-ninth international joint conference on artificial intelligence …', 2021, true, 'CORE_A_STAR', 'CORE A* · IJCAI'],
  ['Proceedings of the Twenty-Fifth International Joint Conference on Artificial …', 2016, true, 'CORE_A_STAR', 'CORE A* · IJCAI'],
  ['Proceedings of the Thirtieth International Joint Conference on Artificial …', 2021, true, 'CORE_A_STAR', 'CORE A* · IJCAI'],
  ['Proceedings of the Twenty-Second International Joint Conference on …', 2011, true, 'CONF_UNRANKED'],
  ['European Conference on Genetic Programming (Part of EvoStar), 173-189', 2025, true, 'CORE_B', 'CORE B · EUROGP'],
  ['2020 IEEE Conference on Games (CoG), 112-119', 2020, true, 'CORE_C', 'CORE C · COG'],
  ['International Conference on Artificial Intelligence: Methodology, Systems …', 2006, true, 'CONF_UNRANKED'],
  ['Artificial Intelligence: Methodology, Systems, and Applications, 24-32', 2006, true, 'CONF_UNRANKED', 'AIMSA'],
  ['Annual Conference on Artificial Intelligence, 237-247', 1994, true, 'CONF_UNRANKED'],

  // Historical CORE rankings (by year vs latest)
  ['Proceedings of the 7th international joint conference on Autonomous agents and multiagent systems-Volume 2', 2008, true, 'CORE_A_STAR', 'CORE A* · AAMAS'],
  ['Proceedings of the 7th international joint conference on Autonomous agents and multiagent systems-Volume 2', 2008, false, 'CORE_A', 'CORE A · AAMAS'],
  ['Proceedings of the first international joint conference on Autonomous agents …', 2002, true, 'CORE_A_STAR', 'CORE A* · AAMAS'],
  ['2015 Winter simulation conference (WSC), 4021-4032', 2015, true, 'CORE_B', 'CORE B · WSC'],
  ['2015 Winter simulation conference (WSC), 4021-4032', 2015, false, 'NATIONAL', 'National · WSC'],
  ['International Conference on Agents and Artificial Intelligence-ICAART 2014 …', 2014, true, 'CORE_C', 'CORE C · ICAART'],
  ['International Conference on Agents and Artificial Intelligence-ICAART 2014 …', 2014, false, 'CORE_B', 'CORE B · ICAART'],
  ['Proceedings 2003 IEEE/RSJ International Conference on Intelligent Robots and …', 2003, true, 'CORE_B', 'CORE B · IROS'],
  ['Proceedings 2003 IEEE/RSJ International Conference on Intelligent Robots and …', 2003, false, 'CORE_A', 'CORE A · IROS'],
  ['International Conference on Graph Transformation, 59-74', 2010, true, 'CORE_B', 'CORE B · ICGT'],
  ['PRIMA 2013: Principles and Practice of Multi-Agent Systems: 16th …', 2013, true, 'CORE_B', 'CORE B · PRIMA'],
  ['Modeling and Using Context: 9th International and Interdisciplinary …', 2015, true, 'CORE_C', 'CORE C · CONTEXT'],
  ['International Environmental Modelling & Software Society 5, 1305', 2016, true, 'CORE_C', 'CORE C · iEMSs'],
  ['PAAMS\'25 (23rd International Conference on Practical applications of Agents …', 2025, true, 'NATIONAL', 'National · PAAMS'],

  // Workshops: CORE workshops & historical workshop editions vs satellite workshops
  ['European Workshop on Logics in Artificial Intelligence, 286-299', 2010, true, 'CORE_A', 'CORE A · JELIA'],
  ['European Workshop on Logics in Artificial Intelligence, 286-299', 2010, false, 'CORE_B', 'CORE B · JELIA'],
  ['Multi-Agent-Based Simulation XXIII (MABS)', 2022, true, 'CORE_C', 'CORE C · MABS'],
  ['MABS, 2015', 2015, true, 'CORE_C', 'CORE C · MABS'],
  ['mAbs 12 (1), 2020', 2020, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['ABMUS @ AAMAS 2023 Workshop', 2023, true, 'CONF_UNRANKED', 'Conf · Workshop'],
  ['CVPR Workshops, 2022', 2022, true, 'CONF_UNRANKED', 'Conf · Workshop'],
  ['AAAI Workshops, 2017', 2017, true, 'CONF_UNRANKED', 'Conf · Workshop'],
  ['Proc. AAAI Fall Symposium, 2000', 2000, true, 'CONF_UNRANKED'],
  ['4th ECAI Workshop on Context and ontologies (C&O 2008), 2008', 2008, true, 'CONF_UNRANKED', 'Conf · Workshop'],
  ['IJCAI-01 Workshop on Planning under Uncertainty and Incomplete Information, 2001', 2001, true, 'CONF_UNRANKED', 'Conf · Workshop'],
  ['DARe@ IJCAI, 2015', 2015, true, 'OTHER'],
  ['Genetic and Evolutionary Computation Conference Companion (GECCO 2016), pp …', 2016, true, 'CONF_UNRANKED'],

  // Acronym collision, publisher, book chapter guards
  ['Conference on Complex Systems (CCS 2015), 2015', 2015, true, 'CONF_UNRANKED'],
  ['Proceedings of the 2023 ACM SIGSAC Conference on Computer and Communications Security (CCS)', 2023, true, 'CORE_A_STAR', 'CORE A* · CCS'],
  ['CCS 2023', 2023, true, 'CORE_A_STAR', 'CORE A* · CCS'],
  ['AAAI Press, 2016', 2016, true, 'OTHER'],
  ['Software Architecture 2, 171-207', 2014, true, 'OTHER'],
  ['APPLIED INFORMATICS-PROCEEDINGS-, 292-295', 1998, true, 'CONF_UNRANKED'],
  ['Schloss Dagstuhl–Leibniz-Zentrum für Informatik, 2005', 2005, true, 'OTHER'],

  // Journals: official SJR quartiles, historical, URLs, parens, hyphens, alphanumeric IDs, ISO-4 abbreviations, unique truncated prefix
  ['Land 10 (5), 510', 2021, true, 'JOURNAL_Q2', 'Journal · Q2'],
  ['Land 12 (5), 991', 2023, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Land 10 (5), 510', 2021, false, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Array, 101592', 2026, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Sustainability 15 (6), 5355', 2023, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Progress in Disaster Science 7 (https://doi.org/10.1016/j.pdisas.2020.10)', 2020, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Journal of Database Management (JDM) 15 (4), 25-44', 2004, true, 'JOURNAL_Q4', 'Journal · Q4'],
  ['Journal of Database Management (JDM) 15 (4), 25-44', 2004, false, 'JOURNAL_Q3', 'Journal · Q3'],
  ['Journal of Artificial Intelligence Research 64, 895–929-895–929', 2019, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Journal of Logic and Computation 36 (2), exaf077', 2026, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['KI-Künstliche Intelligenz 31 (1), 73-83', 2017, true, 'JOURNAL_Q3', 'Journal · Q3'],
  ['Revue d\'intelligence artificielle 25 (1), 11-42', 2011, true, 'JOURNAL_Q4', 'Journal · Q4'],
  ['Journal of Artificial Societies and Social Simulation 25 (2), 1-6', 2022, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Int J Game Theory 42, 563-566', 2013, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['IEEE Trans. Pattern Anal. Mach. Intell. 40 (2)', 2018, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['ACM Comput. Surv. 50 (1)', 2017, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Logic Journal of IGPL 21 (3), 311-331', 2013, true, 'JOURNAL_Q1', 'Journal · Q1'],
  ['Autonomous Agents and Multi-Agent Systems 36 (1), 9', 2022, true, 'JOURNAL_Q2', 'Journal · Q2'],
  ['Proceedings of the ACM on Programming Languages 4 (POPL)', 2020, true, 'JOURNAL_Q2', 'Journal · Q2'],
  ['Informatica 41 (2), 169-182', 2017, true, 'JOURNAL_NA', 'Journal · N/A'],
  ['International Journal of Computer …', 2020, true, 'JOURNAL_NA', 'Journal · N/A'],

  // National, Preprints, Empty
  ['Extraction et Gestion des Connaissances (EGC)', 2020, true, 'NATIONAL', 'National · EGC'],
  ['Actes du 8ème congrès AFCET-RFIA, 1299-1308', 1991, true, 'NATIONAL', 'National · RFIA'],
  ['JFIADSMA\'97, 307-322', 1997, true, 'NATIONAL', 'National · JFSMA'],
  ['Modèles Formels de l\'Interaction (MFI)', 2011, true, 'NATIONAL', 'National · MFI'],
  ['Conferencia de la Asociación Española para la Inteligencia Artificial (CAEPIA)', 2021, true, 'NATIONAL', 'National · CAEPIA'],
  ['Benelux Conference on Artificial Intelligence (BNAIC)', 2022, true, 'NATIONAL', 'National · BNAIC'],
  ['Les Journées de Tam Dao, 177-204', 2014, true, 'CONF_UNRANKED'],
  ['arXiv preprint arXiv:2510.16742', 2025, true, 'PREPRINT', 'Preprint · arXiv'],
  ['', 2024, true, 'OTHER', 'No venue'],
];

for (const [venue, year, rankByYear, expectedCat, expectedBadge] of UNIT_CASES) {
  const r = C.classifyVenue(venue, idx, null, { pubYear: year, rankByYear });
  assert(
    r.detailedCategory === expectedCat,
    `[${year} ${rankByYear ? 'by-year' : 'latest'}] "${venue}" => ${r.detailedCategory} (${r.badgeLabel}), expected ${expectedCat}`
  );
  if (expectedBadge) {
    assert(
      r.badgeLabel.includes(expectedBadge),
      `[${year} ${rankByYear ? 'by-year' : 'latest'}] "${venue}" badge="${r.badgeLabel}", expected to include "${expectedBadge}"`
    );
  }
}

// ============================================================================
// 4. Real-world researcher profile snapshots (10 profiles, 2,132 papers × 2 modes)
// ============================================================================
console.log('3. Researcher profile regression benchmarks (10 profiles, 2,132 papers × 2 modes)...');

const profiles = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'profiles.json'), 'utf8'));

for (const prof of profiles) {
  for (const [modeName, rankByYear, expected] of [
    ['by-year', true, prof.expectedByYear],
    ['latest', false, prof.expectedLatest],
  ]) {
    const actual = {};
    for (const [venue, year] of prof.papers) {
      const r = C.classifyVenue(venue, idx, null, { pubYear: year, rankByYear });
      actual[r.detailedCategory] = (actual[r.detailedCategory] || 0) + 1;
    }
    const allKeys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
    const diffs = [];
    for (const k of allKeys) {
      const expVal = expected[k] || 0;
      const actVal = actual[k] || 0;
      if (expVal !== actVal) diffs.push(`${k}: expected ${expVal}, got ${actVal}`);
    }
    assert(
      diffs.length === 0,
      `Profile "${prof.name}" (${modeName}) drift: ${diffs.join(' | ')}`
    );
  }
}

// ============================================================================
// Summary
// ============================================================================
console.log(`\nResult: ${totalChecks - failedChecks}/${totalChecks} checks passed.`);
if (failedChecks > 0) {
  console.error(`${failedChecks} check(s) FAILED.`);
  process.exit(1);
}
console.log('ALL TESTS PASSED.');
