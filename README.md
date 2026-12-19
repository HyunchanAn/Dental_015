![Status](https://img.shields.io/badge/Status-v1.0.0%20Release-brightgreen "Status") ![React](https://img.shields.io/badge/React-18.3%2B-blue "React") ![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-blue "TypeScript") ![Vite](https://img.shields.io/badge/Vite-5.0%2B-purple "Vite") ![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4%2B-06B6D4 "TailwindCSS") ![License](https://img.shields.io/badge/License-MIT-green "License") ![CI/CD Pipeline](https://img.shields.io/badge/CI%2FCD%20Pipeline-passing-brightgreen?logo=github "CI/CD Pipeline")

# Dental_015: Interactive Clinical Dashboard & Panorama Overlay Viewer (임상 대시보드 및 파노라마 오버레이 뷰어)

## 개요

`Dental_015` 모듈은 Dental 마이크로서비스 아키텍처(`Dental_001` ~ `Dental_014` 및 `Dental_Panoramic_Reader`)의 진단 분석 결과를 시각화하고 통합 관리하는 전용 임상 웹 프론트엔드 플랫폼입니다. Vite, React 18, TypeScript, TailwindCSS를 기반으로 구축되었으며, 9개 진단 모듈(`Dental_011` 포함) 오버레이 합성 화면, 실추론 결과와 데모 데이터의 명시적 분리(`isDemoMode`), 브라우저 내 이미지 무결성(SHA-256) 검증 게이트, 그리고 불확실 치아 FDI 번호 수동 보정 인터페이스를 제공합니다.

---

## 주요 기능 및 아키텍처

### 1. 핵심 기능
- [초기 빈 리포트 시작 및 명시적 DEMO 모드 분리 (`isDemoMode`)]:
  - 앱 초기 구동 시 고정 목업 데이터를 실추론 결과처럼 자동 표시하지 않으며, 빈 리포트(`emptyReport`) 상태로 시작합니다.
  - `[데모 불러오기 (Load Demo)]` 및 `[데모 리포트 초기화 / 비우기]` 토글을 제공하며, 데모 모드 활성화 시 캔버스 상단에 고정 경고 배너(`DEMO DATA — 실제 환자 판독 결과가 아닌 데모 화면입니다`)와 호박색(Amber) 경계선을 상시 렌더링합니다.
- [SHA-256 해시 불일치 방어 게이트 (`crypto.subtle.digest`)]:
  - 사용자가 파노라마 영상 파일을 선택할 때 브라우저 내 `crypto.subtle.digest('SHA-256', buffer)`로 즉시 해시를 계산합니다.
  - 현재 로드된 이미지의 SHA-256 해시와 리포트 메타데이터(`imageMetadata.sha256_hash`)가 일치하지 않을 경우 오버레이 렌더링을 즉시 차단하고 해시 불일치 경고를 표시합니다.
- [불확실(`uncertain`) 치아 FDI 수동 보정 및 Canvas 2D 대화형 HiTL 편집기]:
  - 검출된 치아 목록 및 캔버스 위에서 치아 박스와 우식 병변(`Dental_002`) 박스를 직접 선택·이동·크기 조절·신규 추가·삭제하고 FDI 번호(`11`~`85`, 과잉치 `19`~`49`) 및 치아별 수복 상태 태그(`Inlay/Onlay`, `Crown/Bridge`, `Implant`, `Endodontic (RCT)`)를 원클릭으로 교정할 수 있습니다.
  - `Dental_008` 초벌 추론 시드 JSON을 직접 불러오거나, 오답 교정 완료본을 학습용 표준 골든 JSON(`dental_core.panorama_hitl.v1`)으로 내보내기 및 백엔드 `Dental_000` HiTL 저장소로 전송할 수 있습니다.
- [선택적 치주 임상정보 입력 및 누락 데이터 경고 게이트]:
  - PSI 점수, 탐침 출혈(`BOP %`), 치태지수, 흡연 여부, 당뇨 상태를 선택 입력할 수 있으며, 파노라마 단독 입력 시 확정 치주 위험도 판정을 보류하고 누락 임상 항목 경고 배너를 표출합니다.
- [멀티 모듈 오버레이 및 32치아 FDI 오돈토그램 (`ClinicalSynthesis`)]:
  - 우식(`002`), 치조골 소실(`003`), 치아 식별(`008`), 매복치(`009`), 결손치(`010`), 치아 연령 추정(`011`), 치근단 병소(`012`), 수복물(`013`), 골다공증 스크리닝(`014`) 총 9개 모듈 진단 결과를 단일 캔버스 오버레이(레터박스 종횡비 보존)와 치료 우선순위 큐로 통합 시각화합니다.
  - 치아 마우스 호버 포커스 레이어: 다중 병소·치아 박스 중첩 시 특정 치아 위에 마우스를 올리면 해당 치아 및 귀속 병소·수복물·RBL만 최상단(`100%` 선명도 + 라벨 표시)으로 올리고 나머지 박스는 라벨을 숨긴 채 반투명(`14%`)으로 뒤로 배치합니다.
- [임상/개발자 화면 분리 (`디버깅 / 개발자 창`)]:
  - 메인 `파노라마 분석` 탭은 3단계(`1. 파노라마 사진 올리기 -> 2. AI 분석 시작 -> 3. AI 결과 직접 수정하기`)로 단순화하고, API 토큰 설정(`DPR_API_TOKEN`), 데모 불러오기, HiTL JSON 입출력·서버 저장 및 SHA-256 디버그 인스펙터는 별도 `디버깅 / 개발자 창` 탭으로 분리했습니다.
- [시계열 종단 비교 뷰어 (`시계열 비교 (T1 vs T2)`, `LongitudinalCompareView.tsx`)]:
  - 동일 환자의 과거(T1)와 현재(T2) 파노라마를 `POST /api/v1/compare`로 일괄 분석해 FDI 치아 번호 기준 악화(신규 우식·치근단·RBL 진행·치아 상실), 신규 치료(수복·보철·임플란트), 유지 상태를 자동 요약합니다.
  - 2분할 캔버스 간 FDI 치아 마우스 호버를 실시간 동기화하여 한쪽 영상에서 치아를 가리키면 T1·T2 양쪽에서 동일 치아만 동시에 최상단 강조되며, 내장 `[종단 비교 데모 보기]`로 오프라인 시연도 지원합니다.

### 2. 프로젝트 구조
```text
Dental_015/
├── src/
│   ├── api/          # MSA 게이트웨이 및 API 클라이언트 (client.ts)
│   ├── components/   # 파노라마 캔버스 뷰어 (PanoramaCanvasViewer.tsx)
│   ├── mocks/        # 데모 전용 샘플 리포트 (mockFinalReport.ts)
│   ├── types/        # TypeScript 리포트 스키마 정의 (finalReport.ts)
│   ├── utils/        # HiTL 직렬화·무결성·오버레이 편집 유틸리티 (hitlLogic.mjs / hitlLogic.d.ts)
│   ├── App.tsx       # 메인 임상 대시보드 및 FDI 수동 보정 컴포넌트
│   ├── main.tsx      # 애플리케이션 진입점
│   └── index.css     # TailwindCSS 스타일 정의
├── tests/            # 프론트엔드 리포트 구조·FDI 범위·SHA-256 검증 단위 테스트 (reportValidation.test.mjs)
├── public/           # 정적 에셋 (sample_panorama.png)
├── LICENSE           # MIT 라이선스
├── package.json      # 프로젝트 의존성 및 스크립트
└── README.md
```

---

## 벤치마크 및 검증 성능

- Node 내장 테스트 러너 기반 리포트 스키마 검증(`tests/reportValidation.test.mjs`): `sample_panorama.png` SHA-256 해시 일치 검증, 성인 FDI 번호 범위(`11`~`48`)·정규화 좌표(`[0.0, 1.0]`) 및 HiTL 라운드트립 검증 통과 (`3 passed`).
- TypeScript 컴파일(`tsc`) 및 Vite 프로덕션 번들 빌드(`vite build`) 무결성 통과.

---

## 데이터셋 출처 및 라이선스

- [샘플 파노라마 영상 (`public/sample_panorama.png`)]:
  - 출처: DENTEX Challenge Public Dataset Sample (`DENTEX public sample`, 치과 파노라마 방사선 공개 벤치마크 샘플).
  - 에셋 라이선스: `CC BY-NC-SA 4.0` (비영리·연구 시연 목적).
- [소스 코드 라이선스]:
  - 본 저장소의 모든 프론트엔드 소스 코드는 `MIT License` ([LICENSE](LICENSE), `Copyright (c) 2026 Hyunchan An`) 하에 배포됩니다.

---

## 설치 및 실행 방법

### 개발 환경 필수 조건
- Node.js v18.0.0 이상, npm v9.0.0 이상

```bash
# 1. 패키지 설치
npm install

# 2. 단위 테스트 실행
npm test

# 3. 개발 서버 실행 (기본 포트: http://localhost:3000)
npm run dev

# 4. 프로덕션 빌드
npm run build
```

---

## 참고 문헌 및 연구용 실행 주의사항

> [!WARNING]
> Research-Only Software: This viewer is intended strictly for academic research and prototyping. It is NOT a medical device, NOT for clinical diagnosis or patient treatment decisions, and is NOT FDA or MFDS cleared.

- DENTEX Challenge 2023: [https://dentex.grand-challenge.org/](https://dentex.grand-challenge.org/)
- [라이선스 및 사용 범위 구분]:
  - 소스 코드: `MIT License` ([LICENSE](LICENSE)) 하에 공개 및 재사용 가능
  - 샘플 영상(`public/sample_panorama.png`) 및 파생 모델 가중치: `CC BY-NC-SA 4.0` 등 원 데이터셋 라이선스 승계 (비영리 연구 전용, 상용 배포 금지)
  - 임상 및 보안 제약: 임상 진단 사용 금지, 오픈 데이터셋 외 민감 의료데이터(PHI 포함 실환자 영상) 외부 업로드 금지
  - 기본 실행 주소: `localhost:3000` -> 백엔드 게이트웨이 `127.0.0.1:8000` 연동 (로컬 전용 권장)
