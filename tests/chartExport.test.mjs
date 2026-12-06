import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_DRAFT_HEADER,
  DEMO_WATERMARK,
  buildKoreanChartSummaryText,
  buildStructuredChartJson,
  buildToothChartCsv,
  evaluateChartExportGate,
} from '../src/utils/chartExport.mjs';

function makeSampleReport() {
  return {
    reportId: 'REP-EXPORT-001',
    imageMetadata: {
      filename: 'pano_case_01.png',
      width: 1000,
      height: 500,
      sha256_hash: 'a'.repeat(64),
    },
    findings: {
      teeth: [
        { toothNumber: 16, restorationTags: ['Inlay/Onlay'] },
        { toothNumber: 36, restorationTags: ['Crown/Bridge', 'Endodontic (RCT)'] },
        { toothNumber: 46, restorationTags: ['Implant'] },
      ],
      restorations: [{ toothNumber: 46, type: 'Implant' }],
      caries: [{ toothNumber: 16, confidence: 0.85, clinicalStatus: 'DEFINITE' }],
      periapicalLesions: [{ toothNumber: 36, confidence: 0.78, clinicalStatus: 'DEFINITE' }],
      boneLoss: [{ toothNumber: 36, rblPercent: 42.5, confidence: 0.88 }],
      missingTeeth: { verified_missing: [18, 28], uncertain_missing: [] },
      periodontalRiskAssessment: {
        provisionalToothPrognoses: [
          {
            toothNumber: 36,
            rblPercent: 42.5,
            category: 'QUESTIONABLE',
            badge: '잠정/영상기준',
            status: 'PROVISIONAL_RADIOGRAPHIC_ONLY',
          },
          {
            toothNumber: 46,
            rblPercent: null,
            category: 'EXCLUDED_IMPLANT',
            badge: '잠정/영상기준',
            status: 'PROVISIONAL_RADIOGRAPHIC_ONLY',
          },
        ],
      },
    },
  };
}

test('Fail-Closed export gate blocks unverified non-demo reports', () => {
  const report = makeSampleReport();
  const blocked = evaluateChartExportGate(report, { isDemoMode: false, isHashVerified: false });
  assert.equal(blocked.allowed, false);
  assert.throws(() => buildKoreanChartSummaryText(report, { isDemoMode: false, isHashVerified: false }));
  assert.throws(() => buildToothChartCsv(report, { isDemoMode: false, isHashVerified: false }));
});

test('DEMO mode enforces [DEMO] watermark in text, CSV, and JSON exports', () => {
  const report = makeSampleReport();
  const txt = buildKoreanChartSummaryText(report, { isDemoMode: true, isHashVerified: false });
  assert.ok(txt.startsWith(`${DEMO_WATERMARK} ${AI_DRAFT_HEADER}`));
  const csv = buildToothChartCsv(report, { isDemoMode: true, isHashVerified: false });
  assert.ok(csv.startsWith(`# ${DEMO_WATERMARK} ${AI_DRAFT_HEADER}`));
  const js = buildStructuredChartJson(report, { isDemoMode: true, isHashVerified: false });
  assert.equal(js.watermark, DEMO_WATERMARK);
  assert.equal(js.isDemoMode, true);
});

test('Verified real report exports Korean summary, CSV header/rows, and JSON cleanly', () => {
  const report = makeSampleReport();
  const txt = buildKoreanChartSummaryText(report, { isDemoMode: false, isHashVerified: true });
  assert.ok(txt.startsWith(AI_DRAFT_HEADER));
  assert.ok(txt.includes('#16(Inlay/Onlay)'));
  assert.ok(txt.includes('#36: QUESTIONABLE (잠정/영상기준) [RBL 42.5%]'));
  assert.ok(txt.includes('#18, #28'));

  const csv = buildToothChartCsv(report, { isDemoMode: false, isHashVerified: true });
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'FDI,Status,Restorations,Caries,Periapical,RBL_Percent,Provisional_Prognosis');
  assert.ok(lines.some((l) => l.startsWith('36,') && l.includes('42.5') && l.includes('QUESTIONABLE')));
  assert.ok(lines.some((l) => l.startsWith('18,Missing,')));

  const js = buildStructuredChartJson(report, { isDemoMode: false, isHashVerified: true });
  assert.equal(js.schemaVersion, 'dental_015.emr_chart_draft.v1');
  assert.equal(js.watermark, null);
  assert.ok(Array.isArray(js.teethRows));
});
