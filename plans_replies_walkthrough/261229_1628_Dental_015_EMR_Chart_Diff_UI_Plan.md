# [ 261229 1628 랩탑 개발팀 ] Dental_015 기존 EMR 차트 비교(Diff) 및 누락 기록 탐지 UI 기획서

## 1. 배경 및 참고 문헌

- 참고 논문: Furkan Göz, Meryem Paşaoğlu, Göktuğ Yersel (2026), Detection of dental treatments on panoramic radiographs using deep learning and vision-language models, Odontology (`DOI 10.1007/s10266-026-01638-3`, `PMID 43145203`)
- 열람 범위 명시: `PubMed 43145203` 초록 기준 (`Springer` 원문 페이지는 열람 시점 `HTTP 503 Service Unavailable`).
- 실무 시사점:
  - 논문은 영상 기반 기존 치료 내역 탐지 성능 평가 연구이며 EMR 자동 연동 효과를 검증한 연구는 아니다.
  - 따라서 AI가 EMR 차트를 자동으로 덮어쓰는 방식이 아니라, (1) 전용 탐지 모델(`Dental_008`, `Dental_013`)이 산출한 치아별 기존 치료 내역과 (2) 의료진이 불러온 기존 EMR 차트를 규칙 기반으로 비교(Diff)하여 불일치 항목만 의료진에게 확인 요청하는 보조 워크플로우로 설계한다.

## 2. 목표 및 설계 원칙

- 신규 AI 모델 없이 순수 결정론적(rule-based) 함수로 구현한다.
- 기존 `Dental_015/src/utils/chartExport.mjs`의 안전 게이트(`evaluateChartExportGate`: 비-DEMO 상태에서 SHA-256 무결성 미검증 시 Fail-Closed 차단, DEMO 시 `[DEMO]` 워터마크 강제)와 동일한 무결성 원칙을 적용한다.
- 임상 면책 고지(`[AI 보조 초안 — 치과의사 최종 확인 필수]`)를 모든 Diff 출력 화면 및 내보내기 결과에 고정 표시한다.
- 자동 차트 반영 기능은 구현하지 않는다. 모든 불일치 항목은 의료진 검토(HiTL) 후 수동 반영 대상이다.

## 3. 기능 범위

### Phase 1. 순수 비교 유틸리티 신설 (`src/utils/chartDiff.mjs`)

- 입력:
  1. `aiRows`: 기존 `buildPerToothChartRows(reportData)` 결과 (치아번호 FDI, 수복물/치료 태그 목록)
  2. `emrRecords`: 사용자가 업로드하거나 붙여넣은 기존 EMR 차트 JSON 또는 CSV (최소 스키마: `toothNumber`, `tags[]`, 선택적 `recordedAt`)
- 비교 대상 정규화 4대 범주 (`Dental_013` SSOT와 동일):
  - `Crown/Bridge` (보철물)
  - `Endodontic (RCT)` (근관치료)
  - `Inlay/Onlay` (수복물)
  - `Implant` (임플란트)
- 치아별 비교 판정 상태 (4종):
  - `MATCH`: AI 탐지 태그와 EMR 기록 태그가 동일
  - `MISSING_IN_EMR`: AI에서는 확정(`DEFINITE`, `confidence >= 0.45` 또는 수동 보정) 탐지되었으나 EMR에 미기록 (누락 기록 확인 후보)
  - `MISSING_IN_AI`: EMR에는 기록되어 있으나 AI에서 미탐지 (`Dental_013` Recall 한계 고려하여 `AI 미검출 확인 필요`로 표기, 삭제 권고 금지)
  - `CATEGORY_MISMATCH`: 양쪽 모두 항목이 있으나 범주가 불일치 (예: EMR `Inlay/Onlay` vs AI `Crown/Bridge`)
- 출력:
  - 요약 카운트 (`matchCount`, `missingInEmrCount`, `missingInAiCount`, `mismatchCount`, `unmappedRows`)
  - 치아별 Diff 리스트 (FDI 오름차순 정렬)
  - 한국어 클립보드 요약 문자열 (`AI_DRAFT_HEADER` 고정 포함, `isDemoMode` 시 `[DEMO]` 워터마크 강제)

### Phase 2. 단위 테스트 (`tests/chartDiff.test.mjs`)

- [x] 동일 차트 입력 시 전 항목 `MATCH` 확인
- [x] `MISSING_IN_EMR`, `MISSING_IN_AI`, `CATEGORY_MISMATCH` 경계값 테스트
- [x] 저신뢰도/의심(`SUSPECTED`, `confidence < 0.45`) 항목이 `MISSING_IN_EMR` 오탐 후보로 승격되지 않도록 필터링 검증
- [x] 비-DEMO 미검증 리포트(`isHashVerified=false`) 입력 시 Fail-Closed 차단 검증
- [x] `CSV` 파싱 오류 및 알 수 없는 FDI 번호(`unmappedRows`) 안전 처리 검증
- [x] `npm test` (13 passed, 0 failed) 및 `npm run build` 통과 확인

### 실행 기록 (`2026-12-29`)

- `src/utils/chartDiff.mjs` 구현 완료 (`TREATMENT_CATEGORIES`, `DIFF_STATUS`, `normalizeTreatmentTag`, `parseEmrChartInput`, `extractDefiniteAiTreatments`, `compareAiWithEmrChart`, `buildKoreanChartDiffSummaryText`).
- `tests/chartDiff.test.mjs` 단위 테스트 7건 신설 및 `package.json` `test` 스크립트 연동 완료.
- 검증 결과: `npm test` `13 passed, 0 failed (189.6ms)`, `npm run build` (`tsc && vite build`) 성공 (`3.92s`).
- 잔여 작업: Phase 3 UI 패널(`App.tsx` 연동 및 오돈토그램 클릭 강조).

### Phase 3. `Dental_015` UI 패널 연동

- [ ] 파노라마 분석 결과 화면(또는 초진 차트 요약 패널)에 `기존 EMR 차트 비교 (Diff)` 섹션 추가 (기본 접힘 상태로 기존 화면 복잡도 유지)
- [ ] 지원 입력 방식: JSON/CSV 파일 업로드 및 간이 텍스트 붙여넣기 (브라우저 로컬 메모리에서만 처리, 외부 서버 전송 없음)
- [ ] 결과 표시:
  - 불일치 필터 토글 (`전체` / `불일치만 보기` / `EMR 누락 후보`)
  - 해당 치아 행 클릭 시 기존 오돈토그램/파노라마 캔버스에서 해당 FDI 치아 강조 연동
  - `불일치 요약 복사` 버튼 (`AI_DRAFT_HEADER` 포함)

## 4. 보안 및 개인정보 처리 원칙

- EMR 비교 입력 파일에는 환자 성명, 주민등록번호, 차트번호 원문을 받지 않도록 안내 문구를 고정 표시하며, 비교 로직은 `toothNumber`와 치료 태그만 파싱한다.
- 업로드된 EMR 비교 데이터는 `localStorage`나 서버에 영속 저장하지 않고 세션 메모리에서만 유지한 뒤 화면 초기화 시 즉시 폐기한다.

## 5. 비범위(Out of Scope)

- 실제 병원 EMR API(HL7/FHIR 등) 양방향 연동 및 자동 쓰기
- VLM/LLM을 이용한 Diff 결과 자동 진단 또는 치료 계획 생성
- 우식(`Dental_002`), 치근단 병소(`Dental_012`), 치조골 소실(`Dental_003`)의 EMR Diff (1차 버전은 `Dental_013` 4대 기존 치료 범주에 집중)

## 6. 완료 기준 (Exit Criteria)

- [ ] `src/utils/chartDiff.mjs` 순수 함수 및 Fail-Closed 게이트 구현 완료
- [ ] `npm test` (신규 `chartDiff` 단위 테스트 포함) 및 `npm run build` 통과
- [ ] 로컬 파노라마 샘플에서 JSON/CSV 업로드 -> 불일치 필터 -> 치아 선택 강조 -> 한국어 요약 복사 동작 확인

## 7. 선행/연계 관계

- 선행 자산: `src/utils/chartExport.mjs` (`evaluateChartExportGate`, `buildPerToothChartRows`, `AI_DRAFT_HEADER`, `DEMO_WATERMARK`)
- 연계 모듈 개선: `Dental_013/plans_replies_walkthrough/261229_1628_Dental_013_Domain_Generalization_and_Recall_Plan.md` (외부 도메인 성능 및 Recall 개선 시 `MISSING_IN_AI` 발생률 자연 감소)
