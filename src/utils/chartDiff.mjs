/**
 * Pure rule-based EMR Chart Diff utilities for Dental_015.
 * Compares definite Dental_013 treatment findings against clinician-supplied
 * existing EMR records strictly in local session memory (no PHI persistence).
 */

import {
  AI_DRAFT_HEADER,
  evaluateChartExportGate,
} from './chartExport.mjs';

export const TREATMENT_CATEGORIES = [
  'Crown/Bridge',
  'Endodontic (RCT)',
  'Inlay/Onlay',
  'Implant',
];

export const DIFF_STATUS = {
  MATCH: 'MATCH',
  MISSING_IN_EMR: 'MISSING_IN_EMR',
  MISSING_IN_AI: 'MISSING_IN_AI',
  CATEGORY_MISMATCH: 'CATEGORY_MISMATCH',
};

const VALID_FDI_SET = new Set([
  11, 12, 13, 14, 15, 16, 17, 18,
  21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48,
  51, 52, 53, 54, 55,
  61, 62, 63, 64, 65,
  71, 72, 73, 74, 75,
  81, 82, 83, 84, 85,
]);

export function isValidFdiToothNumber(value) {
  const num = Number(value);
  return Number.isInteger(num) && VALID_FDI_SET.has(num);
}

/**
 * Map raw AI or EMR treatment labels onto the 4 canonical Dental_013 categories.
 * Returns null for non-treatment / unsupported labels.
 */
export function normalizeTreatmentTag(rawTag) {
  if (rawTag === null || rawTag === undefined) return null;
  const text = String(rawTag).trim().toLowerCase();
  if (!text) return null;

  if (
    text.includes('implant') ||
    text.includes('fixture') ||
    text.includes('abutment') ||
    text.includes('gingival former') ||
    text === 'tad' ||
    text.includes('임플란트')
  ) {
    return 'Implant';
  }

  if (
    text.includes('endodontic') ||
    text.includes('root canal') ||
    text.includes('rct') ||
    text.includes('post - core') ||
    text.includes('post-core') ||
    text.includes('근관') ||
    text.includes('신경치료')
  ) {
    return 'Endodontic (RCT)';
  }

  if (
    text.includes('crown') ||
    text.includes('bridge') ||
    text.includes('prosthes') ||
    text.includes('metal band') ||
    text.includes('plating') ||
    text.includes('보철') ||
    text.includes('크라운') ||
    text.includes('브릿지')
  ) {
    return 'Crown/Bridge';
  }

  if (
    text.includes('inlay') ||
    text.includes('onlay') ||
    text.includes('filling') ||
    text.includes('restoration') ||
    text.includes('수복') ||
    text.includes('인레이') ||
    text.includes('온레이') ||
    text.includes('충전')
  ) {
    return 'Inlay/Onlay';
  }

  return null;
}

function isDefiniteTreatment(item) {
  if (typeof item === 'string') return true;
  if (!item || typeof item !== 'object') return false;
  if (item.clinicianCorrected) return true;
  if (item.clinicalStatus) return item.clinicalStatus === 'DEFINITE';
  if (item.confidence !== undefined && item.confidence !== null) {
    return Number(item.confidence) >= 0.45;
  }
  return true;
}

function splitTagString(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  return value
    .split(/[;|+,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeRecordList(rawList) {
  const records = [];
  const unmappedRows = [];

  for (let idx = 0; idx < rawList.length; idx += 1) {
    const row = rawList[idx];
    if (!row || typeof row !== 'object') {
      unmappedRows.push({ index: idx, reason: '유효하지 않은 레코드 형식' });
      continue;
    }
    const rawFdi = row.toothNumber ?? row.fdi ?? row.FDI;
    if (!isValidFdiToothNumber(rawFdi)) {
      unmappedRows.push({
        index: idx,
        rawFdi: rawFdi === undefined || rawFdi === null ? '' : String(rawFdi),
        reason: '유효하지 않은 FDI 치아 번호',
      });
      continue;
    }
    const fdi = Number(rawFdi);
    const rawTags = row.tags ?? row.restorations ?? row.Restorations ?? row.treatments ?? [];
    const normalizedTags = [];
    for (const t of splitTagString(rawTags)) {
      const cat = normalizeTreatmentTag(t);
      if (cat && !normalizedTags.includes(cat)) {
        normalizedTags.push(cat);
      }
    }
    records.push({
      fdi,
      tags: normalizedTags.sort(),
      recordedAt: row.recordedAt ? String(row.recordedAt) : null,
    });
  }

  return { records, unmappedRows };
}

/**
 * Parse EMR chart input from JSON string, CSV string, array, or { records } object.
 * Deliberately drops any extra fields (such as patient names or chart IDs).
 */
export function parseEmrChartInput(rawInput) {
  if (rawInput === null || rawInput === undefined) {
    return { records: [], unmappedRows: [] };
  }

  if (Array.isArray(rawInput)) {
    return normalizeRecordList(rawInput);
  }

  if (typeof rawInput === 'object') {
    const list = Array.isArray(rawInput.records)
      ? rawInput.records
      : Array.isArray(rawInput.teethRows)
      ? rawInput.teethRows
      : [];
    return normalizeRecordList(list);
  }

  if (typeof rawInput !== 'string') {
    return { records: [], unmappedRows: [{ index: 0, reason: '지원되지 않는 입력 형식' }] };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { records: [], unmappedRows: [] };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('EMR 차트 JSON 형식이 올바르지 않습니다.');
    }
    return parseEmrChartInput(parsed);
  }

  // Parse CSV lines (ignoring comment lines starting with #)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length === 0) {
    return { records: [], unmappedRows: [] };
  }

  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const fdiIdx = firstCols.findIndex((c) => c === 'fdi' || c === 'toothnumber' || c === 'tooth_number');
  const tagIdx = firstCols.findIndex(
    (c) => c === 'tags' || c === 'restorations' || c === 'treatments' || c === 'category'
  );
  const dateIdx = firstCols.findIndex((c) => c === 'recordedat' || c === 'recorded_at' || c === 'date');
  const hasHeader = fdiIdx !== -1 || tagIdx !== -1;

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const colFdi = hasHeader && fdiIdx !== -1 ? fdiIdx : 0;
  const colTag = hasHeader && tagIdx !== -1 ? tagIdx : 1;
  const colDate = hasHeader && dateIdx !== -1 ? dateIdx : -1;

  const rawList = dataLines.map((line) => {
    const cols = parseCsvLine(line);
    return {
      fdi: cols[colFdi],
      tags: cols[colTag] || '',
      recordedAt: colDate !== -1 ? cols[colDate] || null : null,
    };
  });

  return normalizeRecordList(rawList);
}

/**
 * Extract definite (confidence >= 0.45 or clinician-corrected) canonical treatments
 * per FDI tooth from a Dental_015 reportData object.
 */
export function extractDefiniteAiTreatments(reportData) {
  const findings = reportData?.findings || {};
  const teeth = findings.teeth || [];
  const restorations = findings.restorations || [];
  const map = new Map();

  const addTag = (fdiRaw, rawTag) => {
    if (!isValidFdiToothNumber(fdiRaw)) return;
    const cat = normalizeTreatmentTag(rawTag);
    if (!cat) return;
    const fdi = Number(fdiRaw);
    if (!map.has(fdi)) map.set(fdi, new Set());
    map.get(fdi).add(cat);
  };

  for (const r of restorations) {
    if (!isDefiniteTreatment(r)) continue;
    addTag(r.toothNumber, r.type);
  }

  for (const t of teeth) {
    if (!t || !isValidFdiToothNumber(t.toothNumber)) continue;
    for (const tag of t.restorationTags || []) {
      if (!isDefiniteTreatment(tag)) continue;
      const rawLabel = typeof tag === 'string' ? tag : tag.type || tag.label;
      addTag(t.toothNumber, rawLabel);
    }
  }

  return map;
}

/**
 * Compare definite AI treatment findings against existing EMR records.
 * Enforces the same Fail-Closed SHA-256 integrity gate as chartExport.mjs.
 */
export function compareAiWithEmrChart(reportData, emrInput, options = {}) {
  const gate = evaluateChartExportGate(reportData, options);
  if (!gate.allowed) {
    throw new Error(gate.reason);
  }

  const aiMap = extractDefiniteAiTreatments(reportData);
  const { records, unmappedRows } = parseEmrChartInput(emrInput);

  const emrMap = new Map();
  const emrDateMap = new Map();
  for (const rec of records) {
    if (!emrMap.has(rec.fdi)) emrMap.set(rec.fdi, new Set());
    for (const tag of rec.tags) {
      emrMap.get(rec.fdi).add(tag);
    }
    if (rec.recordedAt && !emrDateMap.has(rec.fdi)) {
      emrDateMap.set(rec.fdi, rec.recordedAt);
    }
  }

  const allFdis = Array.from(new Set([...aiMap.keys(), ...emrMap.keys()])).sort((a, b) => a - b);
  const diffs = [];
  let matchCount = 0;
  let missingInEmrCount = 0;
  let missingInAiCount = 0;
  let mismatchCount = 0;

  for (const fdi of allFdis) {
    const aiTags = Array.from(aiMap.get(fdi) || []).sort();
    const emrTags = Array.from(emrMap.get(fdi) || []).sort();
    const aiSet = new Set(aiTags);
    const emrSet = new Set(emrTags);

    const missingInEmrTags = aiTags.filter((t) => !emrSet.has(t));
    const missingInAiTags = emrTags.filter((t) => !aiSet.has(t));

    let status;
    if (missingInEmrTags.length === 0 && missingInAiTags.length === 0) {
      status = DIFF_STATUS.MATCH;
      matchCount += 1;
    } else if (emrTags.length === 0 && aiTags.length > 0) {
      status = DIFF_STATUS.MISSING_IN_EMR;
      missingInEmrCount += 1;
    } else if (aiTags.length === 0 && emrTags.length > 0) {
      status = DIFF_STATUS.MISSING_IN_AI;
      missingInAiCount += 1;
    } else {
      status = DIFF_STATUS.CATEGORY_MISMATCH;
      mismatchCount += 1;
    }

    diffs.push({
      fdi,
      status,
      aiTags,
      emrTags,
      missingInEmrTags,
      missingInAiTags,
      recordedAt: emrDateMap.get(fdi) || null,
    });
  }

  return {
    schemaVersion: 'dental_015.emr_chart_diff.v1',
    disclaimer: gate.watermark ? `${gate.watermark} ${AI_DRAFT_HEADER}` : AI_DRAFT_HEADER,
    isDemoMode: gate.isDemoMode,
    watermark: gate.watermark,
    reportId: reportData.reportId,
    summary: {
      matchCount,
      missingInEmrCount,
      missingInAiCount,
      mismatchCount,
      totalComparedTeeth: diffs.length,
      unmappedRowCount: unmappedRows.length,
    },
    diffs,
    unmappedRows,
  };
}

/**
 * Format Korean clipboard summary from a compareAiWithEmrChart result.
 */
export function buildKoreanChartDiffSummaryText(diffResult) {
  if (!diffResult || !Array.isArray(diffResult.diffs)) {
    throw new Error('유효한 차트 비교 결과가 없습니다.');
  }

  const { summary, diffs, disclaimer, reportId } = diffResult;
  const fmtList = (items, formatter) => (items.length > 0 ? items.map(formatter).join(', ') : '없음');

  const missingInEmr = diffs.filter((d) => d.status === DIFF_STATUS.MISSING_IN_EMR);
  const missingInAi = diffs.filter((d) => d.status === DIFF_STATUS.MISSING_IN_AI);
  const mismatches = diffs.filter((d) => d.status === DIFF_STATUS.CATEGORY_MISMATCH);

  const lines = [
    disclaimer || AI_DRAFT_HEADER,
    `리포트 ID: ${reportId || '-'} | 기존 EMR 차트 비교 (Diff)`,
    `- 비교 대상 치아 수: ${summary.totalComparedTeeth}개 (일치: ${summary.matchCount}개 / EMR 누락 후보: ${summary.missingInEmrCount}개 / AI 미검출 확인 필요: ${summary.missingInAiCount}개 / 범주 불일치: ${summary.mismatchCount}개)`,
    `- EMR 누락 기록 확인 후보: ${fmtList(missingInEmr, (d) => `#${d.fdi}(AI: ${d.aiTags.join('+')})`)}`,
    `- 범주 불일치 확인: ${fmtList(mismatches, (d) => `#${d.fdi}(EMR: ${d.emrTags.join('+')} vs AI: ${d.aiTags.join('+')})`)}`,
    `- AI 미검출 확인 필요 (삭제 권고 아님): ${fmtList(missingInAi, (d) => `#${d.fdi}(EMR: ${d.emrTags.join('+')})`)}`,
  ];

  if (summary.unmappedRowCount > 0) {
    lines.push(`- 매핑 제외 행: ${summary.unmappedRowCount}건 (FDI 번호 오류)`);
  }

  lines.push('※ 주의: AI 탐지 기반 보조 비교 결과이며 자동 차트 반영/삭제를 수행하지 않습니다. 반드시 치과의사가 최종 확인하세요.');
  return lines.join('\n');
}
