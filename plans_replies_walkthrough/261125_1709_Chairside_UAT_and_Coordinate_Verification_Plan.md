# [ 261125 1709 랩탑 개발팀 ] (목요일 20:00 체어사이드 UAT·좌표계 검증 및 HF 배포 결정 계획서)

## 1. 일정 및 목적

- 예정 일시: 2026-11-26 (목) 20:00 KST
- 수행 주체: 안현찬 (치과의사 / 프로젝트 총괄) + 랩탑 개발팀
- 목적:
  1. `Dental_015` 프론트엔드와 `Dental_Panoramic_Reader` 백엔드 간 실제 파노라마·DICOM 영상 기반 좌표계 정합성 및 신규 임상 UI(`015#4`, `Reader#21/#22`) 육안 검증(UAT).
  2. UAT 통과 확인 후 보류 중인 [Dental_Panoramic_Reader#15](https://github.com/HyunchanAn/Dental_Panoramic_Reader/issues/15) (비공개 Hugging Face Space 실배포) 착수 여부 최종 결정.

---

## 2. UAT 실행 환경 기동 절차

### 2.1 백엔드 (`Dental_Panoramic_Reader`, 포트 `8000`)
```powershell
cd d:\Github\Dental_Panoramic_Reader
$env:DPR_API_TOKEN = "local-uat-token"
uvicorn api_server:app --host 127.0.0.1 --port 8000
```
- 확인: `http://127.0.0.1:8000/api/v1/health` 에서 모듈 로드 상태(`configured`, `loaded`, `ready`) 확인.

### 2.2 프론트엔드 (`Dental_015`, 포트 `3000` 또는 `5173`)
```powershell
cd d:\Github\Dental_015
npm run dev
```
- 브라우저에서 접속 후 좌측 상단 API 토큰 입력 또는 `localStorage.setItem('DPR_API_TOKEN', 'local-uat-token')` 설정.

---

## 3. 체어사이드 육안 검증 체크리스트 (5단계)

- [ ] [1. 레터박스 및 좌표계 정합성]:
  - 일반 파노라마(PNG/JPG) 및 데모(`sample_panorama.png`)에서 치아(`008`), 수복물(`013`), 매복치(`009`), 우식(`002`), 치조골 소실(`003`), 정중선(`midline_x`) 오버레이가 실제 해부학적 위치와 밀림 없이 일치하는지 확인.
  - 브라우저 창 크기 변경 및 `use_004=True` (2배 초해상화) 활성화 시에도 좌표가 어긋나지 않는지 확인.
- [ ] [2. DICOM(`.dcm`/`.dicom`) 서버 프리뷰 렌더링]:
  - `.dcm` 파일 업로드 -> `[Analyze]` 실행 후 서버가 반환한 `previewImageDataUrl`이 캔버스에 정상 출력되고, 오버레이 좌표 및 SHA-256 해시 게이트가 정상 통과하는지 확인.
- [ ] [3. 신규 임상 UI 및 컷오프 검수]:
  - 매복치(`#18/#28/#38/#48`)가 오돈토그램에서 `Impacted`(주황색)로 정상 표기되는지 확인 (`Sound` 녹색 오표시 해소 검증).
  - 우식 확정(`>= 0.45`) / 의심(`0.25 ~ 0.45`, 토글 제어) / 저신뢰도(`< 0.25` 상시 숨김) 동작 확인.
  - `hba1cPercent` 입력 및 치주 위험도 게이트(`hallucinationGuardBlockedClaims`) 표출 확인.
- [ ] [4. HiTL 편집 및 SHA-256 무결성 차단 게이트]:
  - 캔버스에서 치아/우식 박스 이동·리사이즈 -> Golden JSON 내보내기 -> 다른 파노라마 이미지가 선택된 상태에서 해당 JSON 재임포트 시 `[BLOCKED] 이미지 해시(SHA-256) 불일치` 차단이 정상 작동하는지 확인.
- [ ] [5. 배포 착수 결정 (`Dental_Panoramic_Reader#15`)]:
  - 위 1~4번 항목 이상 없음 확인 시 `Dental_Panoramic_Reader/plans_replies_walkthrough/261124_1624_HF_Private_Space_Token_and_Deploy_Runbook.md` 절차에 따라 비공개 HF Space 배포 진행.

---

## 4. 사전 참고사항

- `Dental_002`, `Dental_006`, `Dental_008` 로컬 폴더는 기존 `.git` 손상/미동기화 이력이 있으므로, 추후 해당 모듈 코드를 수정할 일이 생기면 `origin/main` 기준으로 재동기화한 뒤 작업할 것.

---

# [ 261130 1812 랩탑 개발팀 ] (체어사이드 UAT 육안 검증 결과 및 로컬 전용 운용 확정)

1. UI 개선 및 호버 포커스 반영
- `src/App.tsx` (커밋 `9ecda20`): 개발자/HiTL 도구를 `디버깅 / 개발자 창` 탭으로 분리하고 `파노라마 분석` 화면을 한국어 3단계로 단순화하며 UI 내 `[로컬 UAT 토큰 바로 적용]` 버튼 추가.
- `src/components/PanoramaCanvasViewer.tsx`: 다중 박스 중첩 시 판독성 저하를 해소하기 위해, 특정 치아 위에 마우스를 올리면 해당 치아 및 귀속 병소·수복물·매복치·치근단·RBL 박스만 최상단(`100%` 선명도 + 라벨 표시)으로 올리고 나머지 박스는 라벨을 숨긴 채 반투명(`14%`)으로 뒤로 배치하도록 개선.

2. 체어사이드 육안 검증(UAT) 결과
- 영구치열기 파노라마: 치아 분할, FDI 번호 매핑, 우식·수복물·매복치·치근단 병소 오버레이 위치 및 마우스 호버 포커스 동작이 정상임을 확인함.
- 소아/혼합치열기 파노라마(`sample_pano_004.jpg` 등): 현재 `Dental_008` 가중치(`yolov8m_best.pt`)가 성인 영구치열기 데이터셋(DENTEX 등) 중심으로 학습되어 있어 치조골 내부 미맹출 영구치 치배 탐지 및 유치(`51~85`)·영구치 자동 구분은 지원되지 않음을 확인함. 해당 영역은 UI/좌표 버그가 아닌 모델 학습 데이터 범위 한계로, 추후 소아 파노라마 데이터 또는 HiTL 수집 데이터를 활용한 `Dental_008` 파인튜닝 과제로 분리함.

3. 배포 결정 (`Dental_Panoramic_Reader#15`)
- 무료 계정(`isPro: False`) HF Docker Space `402 Payment Required` 차단 확인 및 오너의 로컬 전용 운용 결정에 따라 원격 배포는 보류 확정하고 `HyunchanAn/Dental_Panoramic_Reader#15` 이슈는 `CLOSED` (`NOT_PLANNED`) 처리 완료함.
