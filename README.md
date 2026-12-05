# 한해달력

작년 사진에서 달마다 한 장씩 골라, 인쇄소에 바로 맡길 수 있는 달력 PDF를 만드는 아이폰 앱.

- 기획서: https://claude.ai/artifact/G4Zq1mwC6798S8XddgUkDu (개요 탭 + 세부 기획 탭)
- 목표: 2026-12-18 앱스토어 제출, 12-21 출시

## 구조

```
src/app/                 화면 (Expo Router, 파일 = 화면)
  index.tsx              온보딩 + 사진 권한
  subject.tsx            달력 주인공 정하기
  range.tsx              사진 연도 / 달력 연도
  analyzing.tsx          스캔 → 주인공 인식 → 점수 계산
  grid.tsx               12개월 검토
  month/[month].tsx      월별 사진 교체
  design.tsx             템플릿, 공휴일, 기념일
  preview.tsx            미리보기
  export.tsx             인쇄 사양, PDF 내보내기
src/store/project.ts     프로젝트 상태 (Zustand)
src/types/project.ts     프로젝트 JSON 타입
src/lib/defaults.ts      판형 프리셋, 새 프로젝트 기본값
modules/calendar-core/   Swift 모듈 (PhotoKit, Vision, PDF)
```

사진 원본은 Swift 모듈 밖으로 나오지 않는다. JS에는 사진 ID(`localIdentifier`), 점수, 썸네일 주소만 넘어온다.

## Swift 모듈 진행 상황

| 함수 | 상태 |
| --- | --- |
| `requestPhotoAccess` | 구현 |
| `scanLibrary` | 구현 (월별 사진 수, 스크린샷 제외, 진행률 이벤트) |
| `listAssets` | 구현 (한 달치 사진, `ph://` 썸네일) |
| `checkPrint` | 구현 (크롭·판형 기준 실효 dpi) |
| `cancel` | 구현 |
| `detectSubjects`, `registerSubject` | TODO: Vision 얼굴 검출 + 특징 벡터 묶기 |
| `rankMonths` | TODO: 점수식과 월별 후보 5장 |
| `prepareOriginal` | TODO: iCloud 원본 다운로드 |
| `renderPdf`, `renderPreview` | TODO: UIGraphicsPDFRenderer, 300dpi, 재단 여백 |

## 개발 환경

Swift 모듈이 있어서 Expo Go로는 실행되지 않는다. 개발용 빌드가 필요하다.

```bash
npm install
npx expo run:ios          # Mac + Xcode 필요. ios/ 폴더는 자동 생성되며 커밋하지 않는다
```

Mac 없이 기기에 설치하려면 EAS 개발 빌드를 쓴다.

```bash
npx eas-cli@latest build --profile development --platform ios
```

확인 명령:

```bash
npm run typecheck
npx eslint .
```

`npx expo install`이 패키지 버전을 정하지 못하면 `EXPO_OFFLINE=1 npx expo install <패키지>`로 SDK에 맞는 버전을 받는다.
