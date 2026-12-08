# 또 한 살

작년 사진에서 달마다 한 장씩 골라, 인쇄소에 바로 맡길 수 있는 달력 PDF를 만드는 아이폰 앱.

- 기획서: https://claude.ai/artifact/G4Zq1mwC6798S8XddgUkDu (개요 탭 + 세부 기획 탭)
- 목표: 2026-12-18 앱스토어 제출, 12-21 출시

## 구조

```
src/app/                 화면 (Expo Router, 파일 = 화면)
  index.tsx              온보딩(예시 3장) + 사진 권한 + 이어서 만들기
  subject.tsx            주인공 유형, 자동 후보 카드(detectSubjects), 이름·생일
  pick-subject.tsx       후보가 없을 때 사진 3~5장으로 직접 등록(registerSubject)
  range.tsx              사진 연도·시작 월·달력 연도, 빈 달 미리 표시
  analyzing.tsx          스캔 → 분석·점수(rankMonths) → 썸네일 채움 → 그리드
  grid.tsx               표지 + 12개월, 해상도 배지, 다시 추천, 앞뒤 달에서 가져오기
  month/[month].tsx      후보 5장, 전체 보기(주인공만), 핀치 크롭, 메모, 잠금 ('cover'면 표지)
  design.tsx             템플릿 3종, 글꼴 2종, 요일 시작, 제목, 기념일
  preview.tsx            renderPreview 페이지 넘김, 재단선·안전 영역 표시
  export.tsx             판형, 프리플라이트, 결제(임시), 원본 준비, renderPdf, 공유, 사양서
src/components/          ui.tsx(공통), CropEditor.tsx(핀치·드래그 크롭)
src/store/               project.ts(프로젝트·추천 결과, 자동 저장), subjects.ts(주인공 후보)
src/lib/                 defaults(판형), holidays(2026·2027 공휴일), render(사진 칸 규칙·렌더 JSON),
                         storage(문서 폴더 저장), purchase(결제 자리), usePrintChecks
modules/calendar-core/   Swift 모듈
  ios/CalendarCoreModule.swift  JS 함수 정의
  ios/AnalysisStore.swift       분석 캐시·주인공 SQLite
  ios/Analyzer.swift            Vision 분석(얼굴·품질·동물·특징 벡터·선명도·미적 점수)
  ios/Subjects.swift            얼굴 묶기, 직접 등록, 병렬 처리
  ios/Ranker.swift              점수식과 월별 후보 5장
  ios/PhotoLoader.swift         썸네일·iCloud 원본
  ios/Renderer.swift            레이아웃·PDF·미리보기 (같은 코드)
```

사진 원본은 Swift 모듈 밖으로 나오지 않는다. JS에는 사진 ID(`localIdentifier`), 점수, 썸네일 주소만 넘어온다.

## Swift 모듈 진행 상황

| 함수 | 상태 |
| --- | --- |
| `requestPhotoAccess`, `scanLibrary`, `listAssets`, `checkPrint`, `cancel` | 구현 (`listAssets`의 `subjectOnly`는 마지막 추천 결과 기준) |
| `detectSubjects(range, limit, jobId)` | 구현: 표본 1,500장 → 얼굴·동물 특징 벡터 → 묶기 → 상위 후보 |
| `registerSubject` | 구현: 고른 사진의 가장 큰 얼굴(없으면 동물) 평균 벡터 |
| `rankMonths(req, jobId)` | 구현: S = 0.30Q + 0.30P + 0.20U + 0.20E, 유형별 규칙, 다양성 |
| `prepareOriginal` | 구현: iCloud 포함 원본을 캐시 폴더에 |
| `renderPdf`, `renderPreview` | 구현: 템플릿 3종, 표지 + 12쪽, 재단 여백, 300dpi |
| `clearCache` | 추가: 분석 캐시·원본·미리보기 삭제 |

**Swift 코드는 아직 Xcode로 빌드해 보지 않았다.** Linux 환경에서 작성해 JS 쪽(타입체크·린트·iOS 번들)만 검증했다. Mac에서 `npx expo run:ios`로 처음 빌드할 때 컴파일 오류를 먼저 잡아야 한다.

### 실기기에서 조정할 값

- `Subjects.faceThreshold`(0.32), `petThreshold`(0.30): 같은 사람으로 볼 얼굴 벡터 거리. 12/10 사진첩 3개 테스트로 정한다.
- `Analyzer.pixelStats`의 선명도 기준(라플라시안 분산 600), `Ranker.similarScene`·`nearDuplicate`.
- 분석은 동시에 4장(`Batch.run width`). 5,000장 60초 목표에 맞춰 조정.

### 아직 남은 일

- 결제: `src/lib/purchase.ts`(expo-iap, StoreKit 2)가 Pro 평생 1회 구매, 복원, 거래 내역 판정을 맡는다. 상품 ID는 `PRO_LIFETIME_ID` 상수 하나. 로컬 시험은 `storekit/Hanhae.storekit`을 Xcode 스킴에 연결해서 한다.
- 공휴일: `src/lib/holidays.ts`(2026·2027)는 관보와 대조 검수가 필요하다.
- 글꼴: 명조는 기기에 나눔명조·애플명조가 없으면 시스템 세리프로 대신한다. 출시 전 글꼴 파일을 앱에 넣을지 정한다.
- 발열·저전력 모드에서 분석 속도 낮추기, Sentry 연결.

## 개발 환경

`npm install`이 끝나면 `postinstall`에서 `patch-package`가 `patches/`의 패치를 `node_modules`에 적용한다. 지금 패치는 expo-modules-jsi 58.0.24의 `JavaScriptObject.swift`(Xcode 26.2+ 데이터 레이스 오류, expo/expo#52754)다. 업스트림이 고치면 패치 파일과 `patch-package` 의존성, `postinstall`을 함께 지운다.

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
