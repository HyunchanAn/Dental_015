/**
 * Pure utility functions for exporting Dental_015 initial charting drafts
 * (Korean clipboard summary, per-tooth CSV table, structured JSON).
 */

export const AI_DRAFT_HEADER = '[AI 보조 초안 — 치과의사 최종 확인 필수]';
export const DEMO_WATERMARK = '[DEMO]';

const ADULT_FDI_ORDER = [
  18, 17, 16, 15, 14, 13, 12, 11,
  21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41,
  31, 32, 33, 34, 35, 36, 37, 38,
];

function isDefiniteBox(box) {
  if (!box) return false;
  if (box.clinicianCorrected) return true;
  if (box.clinicalStatus) return box.clinicalStatus === 'DEFINITE';
  return Number(box.confidence || 0) >= 0.45;
}

function csvEscape(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Evaluate Fail-Closed export eligibility and DEMO watermark state.
 */
export function evaluateChartExportGate(reportData, options = {}) {
  const { isDemoMode = false, isHashVerified = false } = options;
  if (!reportData || !reportData.reportId) {
    return {
      allowed: false,
      isDemoMode: Boolean(isDemoMode),
      watermark: null,
      reason: '내보낼 분석 리포트가 없습니다.',
    };
  }
  if (!isDemoMode && !isHashVerified) {
    return {
      allowed: false,
      isDemoMode: false,
      watermark: null,
      reason: 'SHA-256 이미지 해시 무결성 검증이 통과되지 않아 내보내기가 차단되었습니다 (Fail-Closed).',
    };
  }
  return {
    allowed: true,
    isDemoMode: Boolean(isDemoMode),
    watermark: isDemoMode ? DEMO_WATERMARK : null,
    reason: null,
  };
}

/**
 * Build normalized per-tooth charting rows for CSV / JSON / Korean summary.
 */
export function buildPerToothChartRows(reportData) {
  const findings = reportData?.findings || {};
  const teeth = findings.teeth || [];
  const restorations = findings.restorations || [];
  const caries = (findings.caries || []).filter(isDefiniteBox);
  const periapical = (findings.periapicalLesions || []).filter(isDefiniteBox);
  const boneLoss = findings.boneLoss || [];
  const missingVerified = new Set(findings.missingTeeth?.verified_missing || []);
  const odontogram = findings.clinicalSynthesis?.odontogram || {};

  const progList =
    findings.periodontalRiskAssessment?.provisionalToothPrognoses ||
    findings.clinicalSynthesis?.provisionalToothPrognoses ||
    [];
  const progByFdi = new Map();
  for (const p of progList) {
    if (p && p.toothNumber != null) {
      progByFdi.set(Number(p.toothNumber), p);
    }
  }
  for (const bl of boneLoss) {
    if (bl && bl.toothNumber != null && bl.provisionalPrognosis && !progByFdi.has(Number(bl.toothNumber))) {
      progByFdi.set(Number(bl.toothNumber), bl.provisionalPrognosis);
    }
  }

  const toothSet = new Set(ADULT_FDI_ORDER);
  for (const t of teeth) {
    if (t?.toothNumber != null) toothSet.add(Number(t.toothNumber));
  }
  for (const fdi of missingVerified) {
    toothSet.add(Number(fdi));
  }

  const presentSet = new Set(teeth.map((t) => Number(t.toothNumber)));
  const restByFdi = new Map();
  for (const t of teeth) {
    const fdi = Number(t.toothNumber);
    if (!restByFdi.has(fdi)) restByFdi.set(fdi, new Set());
    for (const tg of t.restorationTags || []) {
      if (tg) restByFdi.get(fdi).add(String(tg));
    }
  }
  for (const r of restorations) {
    if (r?.toothNumber == null || !r.type) continue;
    const fdi = Number(r.toothNumber);
    if (!restByFdi.has(fdi)) restByFdi.set(fdi, new Set());
    restByFdi.get(fdi).add(String(r.type));
  }

  const cariesCountByFdi = new Map();
  for (const c of caries) {
    if (c?.toothNumber == null) continue;
    const fdi = Number(c.toothNumber);
    cariesCountByFdi.set(fdi, (cariesCountByFdi.get(fdi) || 0) + 1);
  }

  const paCountByFdi = new Map();
  for (const p of periapical) {
    if (p?.toothNumber == null) continue;
    const fdi = Number(p.toothNumber);
    paCountByFdi.set(fdi, (paCountByFdi.get(fdi) || 0) + 1);
  }

  const rblByFdi = new Map();
  for (const bl of boneLoss) {
    if (bl?.toothNumber == null || bl.rblPercent == null) continue;
    const fdi = Number(bl.toothNumber);
    const val = Number(bl.rblPercent);
    if (!rblByFdi.has(fdi) || val > rblByFdi.get(fdi)) {
      rblByFdi.set(fdi, Math.round(val * 10) / 10);
    }
  }

  const orderedFdis = Array.from(toothSet).sort((a, b) => a - b);
  return orderedFdis.map((fdi) => {
    const restTags = Array.from(restByFdi.get(fdi) || []).sort();
    const cCount = cariesCountByFdi.get(fdi) || 0;
    const pCount = paCountByFdi.get(fdi) || 0;
    const rbl = rblByFdi.has(fdi) ? rblByFdi.get(fdi) : null;
    const prog = progByFdi.get(fdi) || null;
    const odo = odontogram[String(fdi)];

    let status = 'Sound';
    if (missingVerified.has(fdi) && !presentSet.has(fdi)) {
      status = 'Missing';
    } else if (odo?.status) {
      status = odo.status;
    } else if (pCount > 0) {
      status = 'Periapical';
    } else if (cCount > 0) {
      status = 'Caries';
    } else if (restTags.length > 0) {
      status = 'Restored';
    } else if (!presentSet.has(fdi)) {
      status = 'NotDetected';
    }

    const progStr = prog
      ? `${prog.category} (${prog.badge || '잠정/영상기준'})`
      : '';

    return {
      fdi,
      status,
      restorations: restTags,
      cariesCount: cCount,
      periapicalCount: pCount,
      rblPercent: rbl,
      provisionalPrognosis: progStr,
      provisionalPrognosisCategory: prog?.category || null,
    };
  });
}

/**
 * Format Korean structured initial charting draft for EMR clipboard paste.
 */
export function buildKoreanChartSummaryText(reportData, options = {}) {
  const gate = evaluateChartExportGate(reportData, options);
  if (!gate.allowed) {
    throw new Error(gate.reason);
  }

  const findings = reportData?.findings || {};
  const rows = buildPerToothChartRows(reportData);
  const missingVerified = findings.missingTeeth?.verified_missing || [];
  const missingUncertain = findings.missingTeeth?.uncertain_missing || [];
  const cariesTeeth = rows.filter((r) => r.cariesCount > 0).map((r) => `#${r.fdi}`);
  const paTeeth = rows.filter((r) => r.periapicalCount > 0).map((r) => `#${r.fdi}`);
  const restEntries = rows
    .filter((r) => r.restorations.length > 0)
    .map((r) => `#${r.fdi}(${r.restorations.join('+')})`);
  const progEntries = rows
    .filter((r) => r.provisionalPrognosisCategory && r.provisionalPrognosisCategory !== 'UNAVAILABLE')
    .map((r) => `#${r.fdi}: ${r.provisionalPrognosis}${r.rblPercent != null ? ` [RBL ${r.rblPercent}%]` : ''}`);

  const headerLine = gate.watermark ? `${gate.watermark} ${AI_DRAFT_HEADER}` : AI_DRAFT_HEADER;
  const lines = [
    headerLine,
    `리포트 ID: ${reportData.reportId} | 영상: ${reportData.imageMetadata?.filename || '-'}`,
    `- 식별 치아 수: ${(findings.teeth || []).length}개`,
    `- 확정 결손치: ${missingVerified.length > 0 ? missingVerified.map((n) => `#${n}`).join(', ') : '없음'}${
      missingUncertain.length > 0 ? ` (유보/최후방: ${missingUncertain.map((n) => `#${n}`).join(', ')})` : ''
    }`,
    `- 기존 수복/보철/RCT: ${restEntries.length > 0 ? restEntries.join(', ') : '특이 소견 없음'}`,
    `- 확정 우식 의심(>=45%): ${cariesTeeth.length > 0 ? cariesTeeth.join(', ') : '없음'}`,
    `- 치근단 병소 의심: ${paTeeth.length > 0 ? paTeeth.join(', ') : '없음'}`,
    `- 치아별 방사선학적 치주 예후 후보 (잠정/영상기준): ${
      progEntries.length > 0 ? progEntries.join(' / ') : '계측 항목 없음'
    }`,
    '※ 주의: 방사선학적 기준 잠정 초안이며 치주낭 깊이·동요도·타진 등 치과의사 최종 임상 확인이 필수입니다.',
  ];
  return lines.join('\n');
}

/**
 * Format per-tooth charting table as CSV string.
 */
export function buildToothChartCsv(reportData, options = {}) {
  const gate = evaluateChartExportGate(reportData, options);
  if (!gate.allowed) {
    throw new Error(gate.reason);
  }

  const rows = buildPerToothChartRows(reportData);
  const header = 'FDI,Status,Restorations,Caries,Periapical,RBL_Percent,Provisional_Prognosis';
  const lines = [];
  if (gate.watermark) {
    lines.push(`# ${gate.watermark} ${AI_DRAFT_HEADER}`);
  }
  lines.push(header);
  for (const r of rows) {
    lines.push(
      [
        r.fdi,
        r.status,
        r.restorations.join('; '),
        r.cariesCount,
        r.periapicalCount,
        r.rblPercent === null ? '' : r.rblPercent,
        r.provisionalPrognosis,
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  return lines.join('\n') + '\n';
}

/**
 * Build structured JSON object for EMR / archival export.
 */
export function buildStructuredChartJson(reportData, options = {}) {
  const gate = evaluateChartExportGate(reportData, options);
  if (!gate.allowed) {
    throw new Error(gate.reason);
  }

  const rows = buildPerToothChartRows(reportData);
  return {
    schemaVersion: 'dental_015.emr_chart_draft.v1',
    disclaimer: gate.watermark ? `${gate.watermark} ${AI_DRAFT_HEADER}` : AI_DRAFT_HEADER,
    isDemoMode: gate.isDemoMode,
    watermark: gate.watermark,
    reportId: reportData.reportId,
    imageMetadata: {
      filename: reportData.imageMetadata?.filename || '',
      sha256_hash: reportData.imageMetadata?.sha256_hash || null,
    },
    teethRows: rows,
    koreanSummary: buildKoreanChartSummaryText(reportData, options),
  };
}
