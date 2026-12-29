import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Upload, GitCompare, AlertTriangle, Trash2 } from 'lucide-react';
import type { FinalReportResponse } from '../types/finalReport';
import {
  DIFF_STATUS,
  buildKoreanChartDiffSummaryText,
  compareAiWithEmrChart,
  type EmrChartDiffResult,
} from '../utils/chartDiff';

interface EmrChartDiffPanelProps {
  reportData: FinalReportResponse;
  isDemoMode: boolean;
  isHashVerified: boolean;
  onSelectFdiTooth?: (fdi: number) => void;
}

type DiffFilter = 'ALL' | 'DISCREPANCY' | 'MISSING_IN_EMR';

const STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  [DIFF_STATUS.MATCH]: {
    label: '일치',
    className: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60',
  },
  [DIFF_STATUS.MISSING_IN_EMR]: {
    label: 'EMR 누락 후보',
    className: 'bg-amber-950/60 text-amber-300 border-amber-700/60',
  },
  [DIFF_STATUS.MISSING_IN_AI]: {
    label: 'AI 미검출 확인 필요',
    className: 'bg-sky-950/60 text-sky-300 border-sky-700/60',
  },
  [DIFF_STATUS.CATEGORY_MISMATCH]: {
    label: '범주 불일치',
    className: 'bg-rose-950/60 text-rose-300 border-rose-700/60',
  },
};

export const EmrChartDiffPanel: React.FC<EmrChartDiffPanelProps> = ({
  reportData,
  isDemoMode,
  isHashVerified,
  onSelectFdiTooth,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [rawInput, setRawInput] = useState('');
  const [filter, setFilter] = useState<DiffFilter>('DISCREPANCY');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { result, error } = useMemo<{
    result: EmrChartDiffResult | null;
    error: string | null;
  }>(() => {
    if (!expanded || !rawInput.trim()) {
      return { result: null, error: null };
    }
    try {
      const diff = compareAiWithEmrChart(reportData, rawInput, {
        isDemoMode,
        isHashVerified,
      });
      return { result: diff, error: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : '차트 비교 중 오류가 발생했습니다.',
      };
    }
  }, [expanded, rawInput, reportData, isDemoMode, isHashVerified]);

  const visibleRows = useMemo(() => {
    if (!result) return [];
    if (filter === 'ALL') return result.diffs;
    if (filter === 'MISSING_IN_EMR') {
      return result.diffs.filter((d) => d.status === DIFF_STATUS.MISSING_IN_EMR);
    }
    return result.diffs.filter((d) => d.status !== DIFF_STATUS.MATCH);
  }, [result, filter]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawInput(text);
      setFeedback(`로컬 파일(${file.name})을 세션 메모리로 불러왔습니다.`);
    } catch {
      setFeedback('파일을 읽지 못했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCopySummary = async () => {
    if (!result) return;
    try {
      const text = buildKoreanChartDiffSummaryText(result);
      await navigator.clipboard.writeText(text);
      setFeedback(
        isDemoMode
          ? '[DEMO] 워터마크가 포함된 불일치 요약이 클립보드에 복사되었습니다.'
          : '불일치 요약 초안이 클립보드에 복사되었습니다.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : '클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/60 transition"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
          <GitCompare className="w-4 h-4 text-cyan-400" />
          <span>기존 EMR 차트 비교 (Diff)</span>
          <span className="text-[11px] font-normal text-slate-400">
            (4대 기존 치료 범주 규칙 기반 비교)
          </span>
        </div>
        {result && (
          <span className="text-[11px] text-amber-300">
            누락 후보 {result.summary.missingInEmrCount} / 불일치 {result.summary.mismatchCount}
          </span>
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
          <div className="flex items-start gap-2 text-[11px] text-amber-200 bg-amber-950/30 border border-amber-800/50 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
            <span>
              환자 성명, 주민등록번호, 차트번호 등 개인식별정보(PHI)는 입력하지 마세요. 모든 비교는
              브라우저 세션 메모리에서만 수행되며 서버나 localStorage에 저장되지 않습니다.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              <span>JSON/CSV 업로드</span>
              <input
                type="file"
                accept=".json,.csv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              disabled={!rawInput}
              onClick={() => {
                setRawInput('');
                setFeedback('입력한 EMR 비교 데이터를 세션 메모리에서 비웠습니다.');
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-300 flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>메모리 비우기</span>
            </button>
            <button
              type="button"
              disabled={!result}
              onClick={handleCopySummary}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600/20 hover:bg-sky-600/30 disabled:opacity-40 border border-sky-500/40 text-sky-300 flex items-center gap-1.5 transition ml-auto"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>불일치 요약 복사{isDemoMode ? ' [DEMO]' : ''}</span>
            </button>
          </div>

          <textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={4}
            placeholder={
              '예시 (CSV): FDI,Restorations,RecordedAt\n16,"Crown; RCT",2024-03-01\n26,Implant,2023-11-15'
            }
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
          />

          {feedback && (
            <div className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-800/50 rounded-lg px-3 py-1.5 flex items-center justify-between">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-cyan-400 hover:text-cyan-200 ml-2"
              >
                닫기
              </button>
            </div>
          )}

          {error && (
            <div className="text-xs text-rose-200 bg-rose-950/40 border border-rose-700/60 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <span>
                  {result.disclaimer} | 비교 치아 {result.summary.totalComparedTeeth}개 (일치{' '}
                  {result.summary.matchCount} / EMR 누락 후보 {result.summary.missingInEmrCount} /
                  AI 미검출 {result.summary.missingInAiCount} / 범주 불일치{' '}
                  {result.summary.mismatchCount})
                </span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['ALL', '전체'],
                      ['DISCREPANCY', '불일치만 보기'],
                      ['MISSING_IN_EMR', 'EMR 누락 후보'],
                    ] as Array<[DiffFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-2 py-1 rounded border text-[11px] transition ${
                        filter === key
                          ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleRows.length === 0 ? (
                <div className="text-xs text-slate-400 bg-slate-950/60 rounded-lg px-3 py-3 border border-slate-800">
                  선택한 필터에 해당하는 항목이 없습니다.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800 bg-slate-950/60">
                  {visibleRows.map((row) => {
                    const meta = STATUS_META[row.status] || STATUS_META[DIFF_STATUS.MATCH];
                    return (
                      <button
                        key={row.fdi}
                        type="button"
                        onClick={() => onSelectFdiTooth?.(row.fdi)}
                        className="w-full px-3 py-2 flex flex-wrap items-center gap-2 text-left text-xs hover:bg-slate-800/70 transition"
                      >
                        <span className="font-mono font-bold text-slate-100 w-10">
                          #{row.fdi}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-slate-300">
                          AI: {row.aiTags.length > 0 ? row.aiTags.join(' + ') : '-'}
                        </span>
                        <span className="text-slate-500">|</span>
                        <span className="text-slate-300">
                          EMR: {row.emrTags.length > 0 ? row.emrTags.join(' + ') : '-'}
                        </span>
                        {row.recordedAt && (
                          <span className="text-[10px] text-slate-500 ml-auto">
                            ({row.recordedAt})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {result.summary.unmappedRowCount > 0 && (
                <div className="text-[11px] text-slate-400">
                  매핑 제외 행 {result.summary.unmappedRowCount}건 (유효하지 않은 FDI 치아 번호)
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
