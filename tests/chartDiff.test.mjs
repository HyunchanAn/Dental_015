import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DIFF_STATUS,
  buildKoreanChartDiffSummaryText,
  compareAiWithEmrChart,
  normalizeTreatmentTag,
  parseEmrChartInput,
} from '../src/utils/chartDiff.mjs';
import { AI_DRAFT_HEADER, DEMO_WATERMARK } from '../src/utils/chartExport.mjs';

const SAMPLE_REPORT = {
  reportId: 'rpt_diff_001',
  imageMetadata: {
    filename: 'sample_pano.png',
    sha256_hash: 'abc123',
  },
  findings: {
    teeth: [
      { toothNumber: 16, restorationTags: ['Crown/Bridge'] },
      { toothNumber: 26, restorationTags: ['Implant'] },
      { toothNumber: 36, restorationTags: ['Inlay/Onlay'] },
      { toothNumber: 46, restorationTags: [] },
    ],
    restorations: [
      { toothNumber: 16, type: 'Crown', confidence: 0.91, clinicalStatus: 'DEFINITE' },
      { toothNumber: 26, type: 'Implant', confidence: 0.88, clinicalStatus: 'DEFINITE' },
      { toothNumber: 36, type: 'Filling', confidence: 0.72, clinicalStatus: 'DEFINITE' },
      // Low-confidence / suspected items must NOT be promoted to MISSING_IN_EMR
      { toothNumber: 46, type: 'Root Canal Treatment', confidence: 0.30, clinicalStatus: 'SUSPECTED' },
      { toothNumber: 47, type: 'Crown', confidence: 0.28 },
    ],
  },
};

test('normalizeTreatmentTag maps aliases onto canonical 4 categories', () => {
  assert.equal(normalizeTreatmentTag('Crown'), 'Crown/Bridge');
  assert.equal(normalizeTreatmentTag('bridge'), 'Crown/Bridge');
  assert.equal(normalizeTreatmentTag('Root Canal Treatment'), 'Endodontic (RCT)');
  assert.equal(normalizeTreatmentTag('post - core'), 'Endodontic (RCT)');
  assert.equal(normalizeTreatmentTag('Filling'), 'Inlay/Onlay');
  assert.equal(normalizeTreatmentTag('implant fixture'), 'Implant');
  assert.equal(normalizeTreatmentTag('Orthodontic Bracket'), null);
  assert.equal(normalizeTreatmentTag('Caries'), null);
});

test('compareAiWithEmrChart enforces Fail-Closed gate for unverified non-DEMO report', () => {
  assert.throws(
    () => compareAiWithEmrChart(SAMPLE_REPORT, [], { isDemoMode: false, isHashVerified: false }),
    /SHA-256/
  );
});

test('compareAiWithEmrChart returns all MATCH when AI and EMR match', () => {
  const emr = [
    { toothNumber: 16, tags: ['Crown/Bridge'] },
    { toothNumber: 26, tags: ['Implant'] },
    { toothNumber: 36, tags: ['Inlay/Onlay'] },
  ];
  const res = compareAiWithEmrChart(SAMPLE_REPORT, emr, { isDemoMode: false, isHashVerified: true });
  assert.equal(res.summary.matchCount, 3);
  assert.equal(res.summary.missingInEmrCount, 0);
  assert.equal(res.summary.missingInAiCount, 0);
  assert.equal(res.summary.mismatchCount, 0);
  assert.ok(res.disclaimer.includes(AI_DRAFT_HEADER));
});

test('compareAiWithEmrChart detects MISSING_IN_EMR, MISSING_IN_AI, CATEGORY_MISMATCH and filters low confidence', () => {
  const emr = [
    { toothNumber: 16, tags: ['Crown/Bridge'] }, // MATCH
    { toothNumber: 36, tags: ['Crown/Bridge'] }, // CATEGORY_MISMATCH (EMR Crown vs AI Inlay/Onlay)
    { toothNumber: 14, tags: ['Endodontic (RCT)'], recordedAt: '2024-03-01' }, // MISSING_IN_AI
    // Tooth 26 missing in EMR -> MISSING_IN_EMR
    // Teeth 46 & 47 are low confidence -> must NOT appear as MISSING_IN_EMR
  ];
  const res = compareAiWithEmrChart(SAMPLE_REPORT, emr, { isDemoMode: false, isHashVerified: true });
  const byFdi = new Map(res.diffs.map((d) => [d.fdi, d]));

  assert.equal(byFdi.get(16).status, DIFF_STATUS.MATCH);
  assert.equal(byFdi.get(26).status, DIFF_STATUS.MISSING_IN_EMR);
  assert.equal(byFdi.get(36).status, DIFF_STATUS.CATEGORY_MISMATCH);
  assert.equal(byFdi.get(14).status, DIFF_STATUS.MISSING_IN_AI);
  assert.equal(byFdi.has(46), false);
  assert.equal(byFdi.has(47), false);

  assert.equal(res.summary.matchCount, 1);
  assert.equal(res.summary.missingInEmrCount, 1);
  assert.equal(res.summary.missingInAiCount, 1);
  assert.equal(res.summary.mismatchCount, 1);
});

test('parseEmrChartInput parses CSV, drops invalid FDI rows, and ignores extra PHI fields', () => {
  const csv = [
    'FDI,Restorations,PatientName,RecordedAt',
    '16,"Crown; RCT",SECRET_NAME,2025-01-10',
    '99,Implant,SHOULD_BE_DROPPED,2025-01-11',
    '26,Filling,ANOTHER_SECRET,',
  ].join('\n');

  const parsed = parseEmrChartInput(csv);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.unmappedRows.length, 1);
  assert.deepEqual(parsed.records[0], {
    fdi: 16,
    tags: ['Crown/Bridge', 'Endodontic (RCT)'],
    recordedAt: '2025-01-10',
  });
  assert.equal(JSON.stringify(parsed).includes('SECRET_NAME'), false);
});

test('parseEmrChartInput throws explicit error on malformed JSON', () => {
  assert.throws(() => parseEmrChartInput('{bad json'), /JSON/);
});

test('buildKoreanChartDiffSummaryText includes DEMO watermark and non-deletion disclaimer', () => {
  const emr = [{ toothNumber: 14, tags: ['Implant'] }];
  const res = compareAiWithEmrChart(SAMPLE_REPORT, emr, { isDemoMode: true, isHashVerified: false });
  const text = buildKoreanChartDiffSummaryText(res);

  assert.ok(text.startsWith(`${DEMO_WATERMARK} ${AI_DRAFT_HEADER}`));
  assert.ok(text.includes('#14(EMR: Implant)'));
  assert.ok(text.includes('삭제 권고 아님'));
  assert.ok(text.includes('#26(AI: Implant)'));
});
