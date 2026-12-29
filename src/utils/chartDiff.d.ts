export const TREATMENT_CATEGORIES: readonly string[];

export const DIFF_STATUS: {
  readonly MATCH: 'MATCH';
  readonly MISSING_IN_EMR: 'MISSING_IN_EMR';
  readonly MISSING_IN_AI: 'MISSING_IN_AI';
  readonly CATEGORY_MISMATCH: 'CATEGORY_MISMATCH';
};

export type ChartDiffStatus =
  | 'MATCH'
  | 'MISSING_IN_EMR'
  | 'MISSING_IN_AI'
  | 'CATEGORY_MISMATCH';

export interface EmrChartDiffRow {
  fdi: number;
  status: ChartDiffStatus;
  aiTags: string[];
  emrTags: string[];
  missingInEmrTags: string[];
  missingInAiTags: string[];
  recordedAt: string | null;
}

export interface EmrChartDiffResult {
  schemaVersion: string;
  disclaimer: string;
  isDemoMode: boolean;
  watermark: string | null;
  reportId: string;
  summary: {
    matchCount: number;
    missingInEmrCount: number;
    missingInAiCount: number;
    mismatchCount: number;
    totalComparedTeeth: number;
    unmappedRowCount: number;
  };
  diffs: EmrChartDiffRow[];
  unmappedRows: Array<{ index: number; rawFdi?: string; reason: string }>;
}

export interface ChartDiffGateOptions {
  isDemoMode?: boolean;
  isHashVerified?: boolean;
}

export function isValidFdiToothNumber(value: unknown): boolean;
export function normalizeTreatmentTag(rawTag: unknown): string | null;
export function parseEmrChartInput(rawInput: unknown): {
  records: Array<{ fdi: number; tags: string[]; recordedAt: string | null }>;
  unmappedRows: Array<{ index: number; rawFdi?: string; reason: string }>;
};
export function compareAiWithEmrChart(
  reportData: unknown,
  emrInput: unknown,
  options?: ChartDiffGateOptions
): EmrChartDiffResult;
export function buildKoreanChartDiffSummaryText(diffResult: EmrChartDiffResult): string;
