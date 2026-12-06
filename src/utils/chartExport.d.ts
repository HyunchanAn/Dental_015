import { FinalReportResponse } from '../types/finalReport';

export interface ChartExportOptions {
  isDemoMode?: boolean;
  isHashVerified?: boolean;
}

export interface ChartExportGateResult {
  allowed: boolean;
  isDemoMode: boolean;
  watermark: string | null;
  reason: string | null;
}

export interface ToothChartRow {
  fdi: number;
  status: string;
  restorations: string[];
  cariesCount: number;
  periapicalCount: number;
  rblPercent: number | null;
  provisionalPrognosis: string;
  provisionalPrognosisCategory: string | null;
}

export const AI_DRAFT_HEADER: string;
export const DEMO_WATERMARK: string;

export function evaluateChartExportGate(
  reportData: FinalReportResponse | null | undefined,
  options?: ChartExportOptions
): ChartExportGateResult;

export function buildPerToothChartRows(reportData: FinalReportResponse): ToothChartRow[];

export function buildKoreanChartSummaryText(
  reportData: FinalReportResponse,
  options?: ChartExportOptions
): string;

export function buildToothChartCsv(
  reportData: FinalReportResponse,
  options?: ChartExportOptions
): string;

export function buildStructuredChartJson(
  reportData: FinalReportResponse,
  options?: ChartExportOptions
): Record<string, unknown>;
