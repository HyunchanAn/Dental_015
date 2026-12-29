import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  GitCompare,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Upload,
} from 'lucide-react';
import { comparePanoramas } from '../api/client';
import { mockFinalReport } from '../mocks/mockFinalReport';
import {
  FinalReportResponse,
  LongitudinalCompareResponse,
  LongitudinalToothChange,
} from '../types/finalReport';
import { PanoramaCanvasViewer } from './PanoramaCanvasViewer';

const buildDemoLongitudinalPair = (): LongitudinalCompareResponse => {
  const followup: FinalReportResponse = JSON.parse(JSON.stringify(mockFinalReport));
  const baseline: FinalReportResponse = JSON.parse(JSON.stringify(mockFinalReport));

  baseline.reportId = `${mockFinalReport.reportId}-T1-DEMO`;
  followup.reportId = `${mockFinalReport.reportId}-T2-DEMO`;

  // Simulate realistic baseline state before newly emerged lesions and treatments in T2
  const firstCaries = (followup.findings.caries || [])[0];
  const newCariesTooth = firstCaries?.toothNumber ?? 16;
  baseline.findings.caries = (baseline.findings.caries || []).slice(1);

  const firstPeriapical = (followup.findings.periapicalLesions || [])[0];
  const newPeriapicalTooth = firstPeriapical?.toothNumber ?? 36;
  baseline.findings.periapicalLesions = [];

  const firstBoneLoss = (followup.findings.boneLoss || [])[0];
  const rblTooth = firstBoneLoss?.toothNumber ?? 36;
  baseline.findings.boneLoss = (baseline.findings.boneLoss || []).map((bl, idx) =>
    idx === 0 ? { ...bl, rblPercent: Math.max(8, (bl.rblPercent ?? 26) - 11) } : bl
  );

  // Simulate a newly treated restoration in T2
  const restoredTooth = (followup.findings.teeth || []).find(
    (t) => t.toothNumber !== newCariesTooth && t.toothNumber !== newPeriapicalTooth
  )?.toothNumber ?? 26;
  followup.findings.teeth = (followup.findings.teeth || []).map((t) =>
    t.toothNumber === restoredTooth
      ? { ...t, restorationTags: Array.from(new Set([...(t.restorationTags || []), 'Inlay/Onlay'])) }
      : t
  );
  baseline.findings.teeth = (baseline.findings.teeth || []).map((t) =>
    t.toothNumber === restoredTooth ? { ...t, restorationTags: [] } : t
  );

  const allTeeth = Array.from(
    new Set([
      ...(baseline.findings.teeth || []).map((t) => t.toothNumber),
      ...(followup.findings.teeth || []).map((t) => t.toothNumber),
    ])
  ).sort((a, b) => a - b);

  const toothChanges: LongitudinalToothChange[] = allTeeth.map((fdi) => {
    const events: LongitudinalToothChange['events'] = [];
    let hasWorsened = false;
    let hasTreated = false;
    let rblDelta: number | null = null;

    if (fdi === newCariesTooth) {
      hasWorsened = true;
      events.push({
        code: 'NEW_CARIES',
        severity: 'worsened',
        label: '신규 우식 발생',
        detail: `#${fdi}에 확정 우식 병소가 T2에서 신규 탐지됨 (DEMO 시뮬레이션)`,
      });
    }
    if (fdi === newPeriapicalTooth) {
      hasWorsened = true;
      events.push({
        code: 'NEW_PERIAPICAL',
        severity: 'worsened',
        label: '신규 치근단 병소 발생',
        detail: `#${fdi} 치근단 부위에 방사선투과상이 신규 탐지됨 (DEMO 시뮬레이션)`,
      });
    }
    if (fdi === rblTooth) {
      hasWorsened = true;
      rblDelta = 11.0;
      events.push({
        code: 'RBL_PROGRESSION',
        severity: 'worsened',
        label: '치조골 소실 진행 (+11.0%p)',
        detail: `#${fdi} 치조골 소실률(RBL)이 15.0%에서 26.0%로 진행됨 (DEMO 시뮬레이션)`,
      });
    }
    if (fdi === restoredTooth) {
      hasTreated = true;
      events.push({
        code: 'NEW_RESTORATION',
        severity: 'treated',
        label: '신규 수복/치료 (Inlay/Onlay)',
        detail: `#${fdi}에 Inlay/Onlay 수복 이력이 T2에서 신규 확인됨 (DEMO 시뮬레이션)`,
      });
    }

    const status: LongitudinalToothChange['status'] =
      hasWorsened && hasTreated ? 'MIXED' : hasWorsened ? 'WORSENED' : hasTreated ? 'TREATED' : 'STABLE';

    return {
      toothNumber: fdi,
      status,
      rblDeltaPercent: rblDelta,
      events,
      baseline: {
        toothNumber: fdi,
        present: true,
        cariesCount: 0,
        cariesMaxConf: 0,
        periapicalCount: 0,
        periapicalMaxConf: 0,
        rblPercent: fdi === rblTooth ? 15.0 : null,
        lossMm: null,
        restorations: [],
        impacted: false,
      },
      followup: {
        toothNumber: fdi,
        present: true,
        cariesCount: fdi === newCariesTooth ? 1 : 0,
        cariesMaxConf: fdi === newCariesTooth ? 0.86 : 0,
        periapicalCount: fdi === newPeriapicalTooth ? 1 : 0,
        periapicalMaxConf: fdi === newPeriapicalTooth ? 0.78 : 0,
        rblPercent: fdi === rblTooth ? 26.0 : null,
        lossMm: null,
        restorations: fdi === restoredTooth ? ['Inlay/Onlay'] : [],
        impacted: false,
      },
    };
  });

  const priority = { WORSENED: 0, MIXED: 1, TREATED: 2, STABLE: 3 };
  toothChanges.sort((a, b) => priority[a.status] - priority[b.status] || a.toothNumber - b.toothNumber);

  const metaW = followup.imageMetadata.width || 1170;
  const firstMolars = [16, 26, 36, 46];
  const anchorDetails = firstMolars
    .map((fdi) => {
      const t = (followup.findings.teeth || []).find((x) => x.toothNumber === fdi);
      if (!t) return null;
      const w2 = Math.round(t.w * metaW * 10) / 10;
      const side: 'right' | 'left' = fdi === 16 || fdi === 46 ? 'right' : 'left';
      const simulatedRatio = side === 'right' ? 1.04 : 1.02;
      const w1 = Math.round((w2 / simulatedRatio) * 10) / 10;
      return {
        toothNumber: fdi,
        t1WidthPx: w1,
        t2WidthPx: w2,
        scaleRatio: simulatedRatio,
        side,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  return {
    baselineReport: baseline,
    followupReport: followup,
    comparison: {
      schemaVersion: 'dental_core.longitudinal_compare.v1',
      baselineLabel: '2023-05 (T1 데모)',
      followupLabel: '2026-12 (T2 데모)',
      calibration: {
        anchorType: anchorDetails.length > 0 ? 'first_molar' : 'unavailable',
        anchorTeeth: anchorDetails.map((d) => d.toothNumber),
        horizontalScaleRatio: anchorDetails.length > 0 ? 1.03 : null,
        rightScaleRatio: 1.04,
        leftScaleRatio: 1.02,
        lrAsymmetryPercent: 1.9,
        qcStatus: anchorDetails.length > 0 ? 'CALIBRATED' : 'UNAVAILABLE',
        qcMessage:
          '제1대구치 근원심 폭 기준 상대 수평 확대율 1.03x 보정 정상, 좌우 비대칭 1.9% (초점층 정렬 양호 — DEMO 시뮬레이션).',
        perAnchorDetails: anchorDetails,
      },
      summary: {
        totalComparedTeeth: allTeeth.length,
        worsenedCount: toothChanges.filter((c) => c.status === 'WORSENED').length,
        mixedCount: toothChanges.filter((c) => c.status === 'MIXED').length,
        treatedCount: toothChanges.filter((c) => c.status === 'TREATED').length,
        stableCount: toothChanges.filter((c) => c.status === 'STABLE').length,
        newCariesTeeth: [newCariesTooth],
        newPeriapicalTeeth: [newPeriapicalTooth],
        rblProgressedTeeth: [rblTooth],
        newlyTreatedTeeth: [restoredTooth],
        newlyMissingTeeth: [],
      },
      toothChanges,
      clinicalNotice:
        'DEMO DATA — 실제 환자 시계열 데이터가 아닌 데모 시뮬레이션 비교 화면입니다. 본 비교 결과는 FDI 치아 번호 기준 구조적 변화 스크리닝 참고 자료입니다.',
    },
  };
};

interface LongitudinalCompareViewProps {
  showSuspected: boolean;
}

export const LongitudinalCompareView: React.FC<LongitudinalCompareViewProps> = ({ showSuspected }) => {
  const [baselineFile, setBaselineFile] = useState<File | null>(null);
  const [followupFile, setFollowupFile] = useState<File | null>(null);
  const [baselineUrl, setBaselineUrl] = useState<string | undefined>(undefined);
  const [followupUrl, setFollowupUrl] = useState<string | undefined>(undefined);
  const [baselineHash, setBaselineHash] = useState<string | null>(null);
  const [followupHash, setFollowupHash] = useState<string | null>(null);
  const [baselineDate, setBaselineDate] = useState<string>('2023-05');
  const [followupDate, setFollowupDate] = useState<string>('2026-12');

  const [isComparing, setIsComparing] = useState<boolean>(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<LongitudinalCompareResponse | null>(null);
  const [syncedFdi, setSyncedFdi] = useState<number | null>(null);
  const [showStableTeeth, setShowStableTeeth] = useState<boolean>(false);
  const [showCalipers, setShowCalipers] = useState<boolean>(true);

  useEffect(() => {
    return () => {
      if (baselineUrl && baselineUrl.startsWith('blob:')) URL.revokeObjectURL(baselineUrl);
    };
  }, [baselineUrl]);

  useEffect(() => {
    return () => {
      if (followupUrl && followupUrl.startsWith('blob:')) URL.revokeObjectURL(followupUrl);
    };
  }, [followupUrl]);

  const computeSha256 = async (file: File): Promise<string | null> => {
    try {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return null;
    }
  };

  const handleSelectFile = async (which: 'baseline' | 'followup', file: File | null) => {
    setErrorMsg(null);
    setIsDemoMode(false);
    if (!file) return;

    const isDicom = file.name.toLowerCase().endsWith('.dcm') || file.name.toLowerCase().endsWith('.dicom');
    const objUrl = isDicom ? undefined : URL.createObjectURL(file);
    const hash = await computeSha256(file);

    if (which === 'baseline') {
      if (baselineUrl && baselineUrl.startsWith('blob:')) URL.revokeObjectURL(baselineUrl);
      setBaselineFile(file);
      setBaselineUrl(objUrl);
      setBaselineHash(hash);
    } else {
      if (followupUrl && followupUrl.startsWith('blob:')) URL.revokeObjectURL(followupUrl);
      setFollowupFile(file);
      setFollowupUrl(objUrl);
      setFollowupHash(hash);
    }
  };

  const handleRunCompare = async () => {
    if (!baselineFile || !followupFile) {
      setErrorMsg('과거(T1) 영상과 현재(T2) 영상을 모두 선택해 주세요.');
      return;
    }
    setIsComparing(true);
    setIsDemoMode(false);
    setErrorMsg(null);
    try {
      const res = await comparePanoramas(baselineFile, followupFile, {
        baselineDate,
        followupDate,
      });
      setResult(res);
      if (res.baselineReport.imageMetadata.previewImageDataUrl) {
        setBaselineUrl(res.baselineReport.imageMetadata.previewImageDataUrl);
      }
      if (res.followupReport.imageMetadata.previewImageDataUrl) {
        setFollowupUrl(res.followupReport.imageMetadata.previewImageDataUrl);
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail ||
        (err as { message?: string })?.message ||
        '시계열 비교 분석 요청 중 오류가 발생했습니다. API 토큰 설정 및 백엔드 실행 상태를 확인해 주세요.';
      setErrorMsg(msg);
    } finally {
      setIsComparing(false);
    }
  };

  const handleLoadDemo = () => {
    setErrorMsg(null);
    setIsDemoMode(true);
    setBaselineFile(null);
    setFollowupFile(null);
    setBaselineUrl('/sample_panorama.png');
    setFollowupUrl('/sample_panorama.png');
    setBaselineHash(mockFinalReport.imageMetadata.sha256_hash || null);
    setFollowupHash(mockFinalReport.imageMetadata.sha256_hash || null);
    setResult(buildDemoLongitudinalPair());
  };

  const handleReset = () => {
    setBaselineFile(null);
    setFollowupFile(null);
    setBaselineUrl(undefined);
    setFollowupUrl(undefined);
    setBaselineHash(null);
    setFollowupHash(null);
    setResult(null);
    setIsDemoMode(false);
    setErrorMsg(null);
    setSyncedFdi(null);
  };

  const visibleChanges = (result?.comparison.toothChanges || []).filter(
    (c) => showStableTeeth || c.status !== 'STABLE'
  );

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <GitCompare className="w-5 h-5 text-sky-400" />
              <span>시계열 종단 비교 분석 (T1 과거 vs T2 현재)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              동일 환자의 과거와 현재 파노라마를 FDI 치아 번호 기준으로 자동 매칭해 신규 병소·치조골 소실 진행·치료 이력 변화를 탐지합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadDemo}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>종단 비교 데모 보기</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>초기화</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* T1 Baseline */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-sky-300 uppercase tracking-wide">1. 과거 영상 (T1 Baseline)</span>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={baselineDate}
                  onChange={(e) => setBaselineDate(e.target.value)}
                  placeholder="예: 2023-05"
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-xs text-slate-200 w-28"
                />
              </div>
            </div>
            <label className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 cursor-pointer transition">
              <span className="text-xs text-slate-300 truncate">
                {baselineFile ? baselineFile.name : isDemoMode ? 'sample_panorama.png (T1 데모)' : '과거 파노라마 파일 선택 (.png / .jpg / .dcm)'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 shrink-0 ml-2">
                <Upload className="w-3.5 h-3.5" /> 선택
              </span>
              <input
                type="file"
                accept="image/*,.dcm,.dicom"
                className="hidden"
                onChange={(e) => handleSelectFile('baseline', e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {/* T2 Follow-up */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 uppercase tracking-wide">2. 현재 영상 (T2 Follow-up)</span>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={followupDate}
                  onChange={(e) => setFollowupDate(e.target.value)}
                  placeholder="예: 2026-12"
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-xs text-slate-200 w-28"
                />
              </div>
            </div>
            <label className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 cursor-pointer transition">
              <span className="text-xs text-slate-300 truncate">
                {followupFile ? followupFile.name : isDemoMode ? 'sample_panorama.png (T2 데모)' : '현재 파노라마 파일 선택 (.png / .jpg / .dcm)'}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0 ml-2">
                <Upload className="w-3.5 h-3.5" /> 선택
              </span>
              <input
                type="file"
                accept="image/*,.dcm,.dicom"
                className="hidden"
                onChange={(e) => handleSelectFile('followup', e.target.files?.[0] || null)}
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-400">
            팁: 분석 완료 후 한쪽 파노라마의 치아 위에 마우스를 올리면 과거(T1)와 현재(T2) 양쪽 모두 동일 FDI 치아만 동시에 강조됩니다.
          </p>
          <button
            type="button"
            disabled={isComparing || !baselineFile || !followupFile}
            onClick={handleRunCompare}
            className="px-4 py-2 rounded-lg text-sm font-bold bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center gap-2 transition"
          >
            {isComparing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{isComparing ? 'T1 · T2 비교 추론 중...' : '시계열 비교 분석 시작'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Summary & Synchronized Dual Canvases */}
      {result && (
        <>
          {isDemoMode && (
            <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-600/60 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{result.comparison.clinicalNotice}</span>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-rose-950/40 border border-rose-800/60 rounded-xl p-4">
              <div className="text-xs text-rose-300 font-medium">악화 / 신규 병소</div>
              <div className="text-2xl font-bold text-rose-400 mt-1">
                {result.comparison.summary.worsenedCount + result.comparison.summary.mixedCount}개 치아
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                신규 우식 {result.comparison.summary.newCariesTeeth.length} · RBL 진행 {result.comparison.summary.rblProgressedTeeth.length} · 치근단 {result.comparison.summary.newPeriapicalTeeth.length}
              </div>
            </div>
            <div className="bg-sky-950/40 border border-sky-800/60 rounded-xl p-4">
              <div className="text-xs text-sky-300 font-medium">신규 치료 / 호전</div>
              <div className="text-2xl font-bold text-sky-400 mt-1">
                {result.comparison.summary.treatedCount}개 치아
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                수복·보철·임플란트 등 {result.comparison.summary.newlyTreatedTeeth.length}건
              </div>
            </div>
            <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-4">
              <div className="text-xs text-emerald-300 font-medium">유의 변화 없음 (유지)</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1">
                {result.comparison.summary.stableCount}개 치아
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                전체 비교 대상 {result.comparison.summary.totalComparedTeeth}개 치아 중
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-300 font-medium">동기화 포커스 치아</div>
              <div className="text-2xl font-bold text-cyan-300 mt-1">
                {syncedFdi != null ? `#${syncedFdi}` : '마우스 오버 대기'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                <span>{result.comparison.baselineLabel}</span>
                <ArrowRight className="w-3 h-3" />
                <span>{result.comparison.followupLabel}</span>
              </div>
            </div>
          </div>

          {/* First-Molar Mesiodistal Width Calibration & Focal Trough QC Panel */}
          {result.comparison.calibration && (
            <div
              className={`rounded-2xl p-4 border space-y-3 ${
                result.comparison.calibration.qcStatus === 'DISTORTION_WARNING'
                  ? 'bg-amber-950/35 border-amber-600/60'
                  : 'bg-slate-900 border-amber-500/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-amber-400" />
                  <span className="text-sm font-bold text-amber-200">
                    제1대구치 근원심 폭(M-D) 상대 확대율 보정 및 초점층(Focal Trough) QC
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      result.comparison.calibration.qcStatus === 'CALIBRATED'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : result.comparison.calibration.qcStatus === 'DISTORTION_WARNING'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {result.comparison.calibration.qcStatus === 'CALIBRATED'
                      ? '보정 정상 (CALIBRATED)'
                      : result.comparison.calibration.qcStatus === 'DISTORTION_WARNING'
                      ? '자세/확대 왜곡 주의 (QC)'
                      : '기준치 없음'}
                  </span>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-amber-200/90 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCalipers}
                    onChange={(e) => setShowCalipers(e.target.checked)}
                    className="rounded border-amber-600 bg-slate-950"
                  />
                  <span>캔버스에 황금색 근원심 캘리퍼 표시</span>
                </label>
              </div>

              <p className="text-xs text-slate-300">{result.comparison.calibration.qcMessage}</p>

              {result.comparison.calibration.perAnchorDetails.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-1">
                  {/* Left vs Right Magnification Balance Bar */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">좌우 수평 확대율 균형 (두부 회전 Yaw 검증)</span>
                      <span className="font-mono text-amber-300 font-bold">
                        비대칭 {result.comparison.calibration.lrAsymmetryPercent ?? 0}%
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-16 text-slate-400">우측(#16/#46)</span>
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-400 rounded-full"
                            style={{
                              width: `${Math.min(100, Math.max(15, ((result.comparison.calibration.rightScaleRatio ?? 1) / 1.5) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono text-slate-200">
                          {result.comparison.calibration.rightScaleRatio?.toFixed(2) ?? '-'}x
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="w-16 text-slate-400">좌측(#26/#36)</span>
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-sky-400 rounded-full"
                            style={{
                              width: `${Math.min(100, Math.max(15, ((result.comparison.calibration.leftScaleRatio ?? 1) / 1.5) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono text-slate-200">
                          {result.comparison.calibration.leftScaleRatio?.toFixed(2) ?? '-'}x
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Per-Anchor Molar Cards */}
                  <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {result.comparison.calibration.perAnchorDetails.map((a) => (
                      <div
                        key={a.toothNumber}
                        onMouseEnter={() => setSyncedFdi(a.toothNumber)}
                        onMouseLeave={() => setSyncedFdi(null)}
                        className={`bg-slate-950/70 border rounded-xl p-2.5 cursor-pointer transition ${
                          syncedFdi === a.toothNumber
                            ? 'border-amber-400 ring-1 ring-amber-400'
                            : 'border-slate-800 hover:border-amber-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-amber-300">#{a.toothNumber}</span>
                          <span className="text-[10px] text-slate-400">
                            {a.side === 'right' ? '우측' : '좌측'}
                          </span>
                        </div>
                        <div className="text-sm font-mono font-bold text-slate-100 mt-1">
                          {a.scaleRatio.toFixed(2)}x
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {a.t1WidthPx}px → {a.t2WidthPx}px
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Synchronized Side-by-Side / Stacked Canvases */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <PanoramaCanvasViewer
              imageUrl={baselineUrl}
              reportData={result.baselineReport}
              showSuspected={showSuspected}
              isDemoMode={isDemoMode}
              uploadedFileHash={baselineHash}
              externalHoveredToothNumber={syncedFdi}
              onHoverToothNumberChange={setSyncedFdi}
              titleOverride={`[T1 과거] ${result.comparison.baselineLabel}`}
              calibrationAnchorTeeth={showCalipers ? result.comparison.calibration?.anchorTeeth || [] : []}
            />
            <PanoramaCanvasViewer
              imageUrl={followupUrl}
              reportData={result.followupReport}
              showSuspected={showSuspected}
              isDemoMode={isDemoMode}
              uploadedFileHash={followupHash}
              externalHoveredToothNumber={syncedFdi}
              onHoverToothNumberChange={setSyncedFdi}
              titleOverride={`[T2 현재] ${result.comparison.followupLabel}`}
              calibrationAnchorTeeth={showCalipers ? result.comparison.calibration?.anchorTeeth || [] : []}
            />
          </div>

          {/* Per-Tooth Longitudinal Timeline Cards */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                <span>치아별 종단 변화 타임라인 ({visibleChanges.length}개 표시)</span>
              </h3>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStableTeeth}
                  onChange={(e) => setShowStableTeeth(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950"
                />
                <span>변화 없는 안정 치아도 함께 보기</span>
              </label>
            </div>

            {visibleChanges.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span>두 영상 간 유의한 치아 상태 변화가 탐지되지 않았습니다.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {visibleChanges.map((item) => {
                  const isActive = syncedFdi === item.toothNumber;
                  const borderClass =
                    item.status === 'WORSENED'
                      ? 'border-rose-600/70 bg-rose-950/25'
                      : item.status === 'MIXED'
                      ? 'border-amber-600/70 bg-amber-950/25'
                      : item.status === 'TREATED'
                      ? 'border-sky-600/70 bg-sky-950/25'
                      : 'border-slate-800 bg-slate-950/50';
                  const badgeClass =
                    item.status === 'WORSENED'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                      : item.status === 'MIXED'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : item.status === 'TREATED'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40';
                  const statusLabel =
                    item.status === 'WORSENED'
                      ? '악화 / 신규 병소'
                      : item.status === 'MIXED'
                      ? '치료 + 악화 복합'
                      : item.status === 'TREATED'
                      ? '신규 치료 / 호전'
                      : '안정 유지';

                  return (
                    <div
                      key={item.toothNumber}
                      onMouseEnter={() => setSyncedFdi(item.toothNumber)}
                      onMouseLeave={() => setSyncedFdi(null)}
                      className={`rounded-xl p-3.5 border transition cursor-pointer ${borderClass} ${
                        isActive ? 'ring-2 ring-cyan-400' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-bold text-slate-100">FDI #{item.toothNumber}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badgeClass}`}>
                          {statusLabel}
                        </span>
                      </div>
                      {item.events.length > 0 ? (
                        <ul className="space-y-1.5">
                          {item.events.map((ev, idx) => (
                            <li key={`${item.toothNumber}-${ev.code}-${idx}`} className="text-xs">
                              <div
                                className={`font-semibold ${
                                  ev.severity === 'worsened' ? 'text-rose-300' : 'text-sky-300'
                                }`}
                              >
                                - {ev.label}
                              </div>
                              <div className="text-[11px] text-slate-400 pl-2.5">{ev.detail}</div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-[11px] text-slate-400">
                          T1과 T2 간 신규 우식·치근단·RBL 진행·수복 변화 없음
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="text-[11px] text-slate-400 border-t border-slate-800 pt-3">
              {result.comparison.clinicalNotice}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
