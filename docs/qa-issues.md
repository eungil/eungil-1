# 한해달력 QA 이슈

작성 2026-12-05 (hanhae-qa). 대상: master 병합(74d7cb1) 뒤 수정 커밋 374e6a0, ecb8948, 5ef98ad. reviewer가 P0 없음으로 push 가능 판단함.
갱신 2026-12-08: 첫 EAS 빌드(334ffbf0) 로그로 QA-002, QA-023, QA-024, QA-032 해결. 요약 표는 등급별 전체, 해결, 남음 수로 다시 셌다.
갱신 2026-12-11: 흐름 재설계 미커밋 변경 검사(typecheck, eslint, swiftc -parse 통과). QA-035는 F-24 (a) 구현, 기기 확인 대기로 바꿨다. REV-1211-01 적용. 정적 점검 결과 QA-043 ~ QA-045 추가 (문서 끝 "정적 점검" 절).

등급 기준
- P0: 출시를 막는다. 앱이 죽음, 사진 원본이 기기 밖으로 나감, 키 노출, 결제 후 PDF가 안 나옴, 원본 손실
- P1: 출시 전 반드시 막는다
- P2: 출시 전에 고치거나 위험을 적어 둔다
- P3: 문서, 개선

## 요약

| 등급 | 전체 | 해결 | 남음 | 내용 |
|---|---|---|---|---|
| P0 | 1 | 0 | 1 | QA-012 A3, 탁상형 판형 결제 후 PDF 실패 (코드 수정 c422f23, 재검사 통과. 기기 D-10 확인 남음, 확인 전까지 P0 유지) |
| P1 | 13 | 6 | 7 | 해결: QA-002 (EAS 빌드에서 Swift 컴파일 성공), QA-015, QA-023 (EAS 로그에서 패치 적용 확인), QA-024 (EAS 로그), QA-026, QA-030. 남음: QA-001 (StoreKit 기기 확인), QA-003 (백업 복원 기기 확인 필요, 수정 방향 미정), QA-010 (관보 원문 대조), QA-013 (기기 S-18), QA-020 (기기 B-12), QA-034 (허브 재묶기 쪼갬, 12/10 기기), QA-035 (스키마 2 뒤 주인공 id 무효, 12/18 전) |
| P2 | 22 | 5 | 17 | 해결: QA-011, QA-016, QA-027, QA-031, QA-032 (EAS 로그에서 Node 22.23.4 확인). 남음: QA-028 (기기 TF-03, 빌드 10부터 무효), QA-004, QA-005, QA-006, QA-007, QA-008 (원문 미확인), QA-014 (기록만), QA-017, QA-018, QA-019, QA-021, QA-025, QA-036 (처리 시간, 12/10 측정), QA-037 (썸네일), QA-038 (그리드 간격), QA-043 (12달에서 뒤로 가기, 12/11 신규), QA-044 (이어서 만들기 저장본 불일치, 12/11 신규) |
| P3 | 7 | 3 | 4 | 해결: QA-009, QA-029, QA-033. 남음: QA-022 (Swift 경고, 기록만), QA-039 (가운데점), QA-040 (8a8c7da Swift 경고 확인), QA-045 (시나리오 B-06과 TF-03 옛 워터마크 기대, 12/11 신규) |

EAS 첫 빌드 (2026-12-08) 요약: 빌드 334ffbf0-1ea0-4993-9bc9-55569b5b775d, production, FINISHED, 빌드 번호 8 (인증서 설정 재시도로 번호가 먼저 올라감), 커밋 fd35948. Xcode 27.1 (27A9275), Node.js 22.23.4, eas-cli 28.2.0. patch-package 8.0.1 적용 확인. CalendarCore 포함 전체 아카이브와 내보내기 성공, 에러 0. 경고: `must restate inherited @unchecked Sendable` 4건, `variable never mutated` 등 (QA-022에 합산 전 개수 미집계). 로컬 Xcode 26.3과 EAS Xcode 27.1이 다르므로, 컴파일 판정은 EAS 기준으로 본다. 이 빌드 자체는 기기 판정이 아니다 (TF-01 ~ TF-04 남음).

자동 검사 결과 (2026-12-05, master 5ef98ad 기준)
- `npm run typecheck`: 통과
- `npx eslint .`: 통과 (경고, 오류 0)
- `npx expo-doctor`: 20/20 통과
- 키, 토큰 패턴 검색 (추적 파일과 최근 커밋 diff): 검출 없음

재검사 (2026-12-06, master 33799f8 기준, c422f23 수정 뒤)
- `npx tsc --noEmit`: 통과 (종료 코드 0)
- `npx eslint .`: 통과 (종료 코드 0)
- `swiftc -parse modules/calendar-core/ios/*.swift`: 파일 전부 통과 (문법만, 타입 검사는 iOS SDK 필요)
- `npx expo-doctor`: 20/20 통과
- QA-012 코드 추적: 칩(`export.tsx` PRESETS, `OTHER_PRESETS_ENABLED`=false면 A4만), `setPreset`(`usablePreset`), 저장본 `migrate`(`storage.ts`, `load` 경로가 이것 하나뿐), `newProject`(A4), `make()` 가드(`isMvpPage`, 결제보다 먼저), 버튼 `disabled`(`!isMvpPage`) 전부 A4만 통과. Swift `requireMvpPage`는 그대로 유지. 판정 통과
- QA-013 대조: 미니멀 표지 JS `MINIMAL_COVER_FRAME_MM` 180x240 = Swift `photoFrame(cover:)` mmRect(15,15,180,240). 미니멀 월 180x135 = `MonthSpec.minimal`. 풀블리드 전면 = `trimRect`. dpi 식은 JS `checkPrint`와 Swift `effectiveDpi`가 같은 식(칸 pt/72 인치, 크롭 픽셀 기준 최소값)이고, 기준선(250/150)도 같다. 판정 통과
- 회귀: PAGE_COUNT 14 (JS)와 pageCount 14, backCoverIndex 13 (Swift) 일치. 폴라로이드는 `POLAROID_ENABLED`=false로 `TEMPLATES`(design.tsx)에서 빠지고 `effectiveTemplate`과 Swift `template`이 미니멀로 보냄. 공휴일 `holidays.ts`는 4388030 뒤 바뀐 적 없음. 판정 통과
- 결제 흐름 추적 (QA-020 수정 ab94f13, 5f32cec 기록 범위): `npx tsc --noEmit` 통과, `npx eslint .` 통과, `npx expo-doctor` 20/20 통과. B-12 통과: `buy()`는 `paid`일 때 status를 먼저 `pro`로 바꾸고, `saveCache`가 쓰기 실패를 삼켜 `make()`가 `makePdf()`로 이어진다. 복원(`restore()`)도 같은 헬퍼를 써서 캐시 실패로 "구매 내역을 가져오지 못했어요"가 뜨지 않는다. 무료에서 Pro가 되는 경로는 없다. `status: 'pro'`는 StoreKit 판정(`fetchProEntitlement`, 구매 리스너 `isProPurchase`, `restorePro`)과 캐시 읽기(`readProCache`, 캐시는 StoreKit 확인 뒤에만 씀)에서만 온다. 오프라인에서 옛 캐시가 Pro를 유지하는 것은 QA-017 그대로. B-01~B-11 회귀 없음 (`buy` 취소, 대기, 실패 분기와 `make()` 판형 가드, `restore` 실패 분기는 바뀌지 않음). 판정 통과. B-12 기기 확인(저장 공간 가득 찬 기기)은 남음

## P0

### QA-012. A3, 탁상형 판형을 고르면 결제 후 PDF가 안 나온다
- 등급: P0 (push 막음. 기준: "결제 후 PDF가 안 나옴")
- 출처: hanhae-qa 코드 추적 (2026-12-06, 커밋 09768f0 이후 범위 검사)
- 시나리오: E-01, S-26 (신규 판정 대상 아님, 기존 흐름의 회귀)
- 원인 (코드 확인):
  - `src/app/export.tsx` 17행 `PRESETS`에 벽걸이 A3, 탁상형 칩이 그대로 있다. `templates.md` 13절 15항은 "A3 프리셋 값은 JS(`defaults.ts`) 쪽에서 숨긴다"고 적었는데 아직 안 숨겨졌다
  - `modules/calendar-core/ios/Renderer.swift`의 `requireMvpPage`(09768f0 추가)가 `wall-a4`와 210x297이 아니면 `InvalidProjectException`을 던진다
  - `make()`은 결제(`purchaseExport`)를 먼저 하고, 그다음 `renderPdf`를 부른다. 그래서 결제가 "paid"로 끝난 뒤 렌더가 실패한다
  - 실패 메시지는 `errorCode`가 null이라 기본 문구("PDF를 만들지 못했어요... 결제는 다시 하지 않아요")로 나온다
  - 재시도도 같은 실패다. `isPaid`가 true라 결제는 건너뛰고 같은 판형으로 다시 렌더가 실패한다. 판형을 A4로 되돌리기 전까지 PDF를 못 만든다
  - 결제 스텁이라 지금은 과금이 없지만, RevenueCat을 붙이면 돈을 받고 PDF를 못 주는 상태가 된다
- 재현:
  1. 내보내기 화면에서 판형 칩 "벽걸이 A3"를 누른다 (또는 "탁상형")
  2. "PDF 만들기"를 누른다
  3. 결제 스텁이 통과한 뒤 "PDF를 만들지 못했어요" 알림이 뜨는지 본다
  4. "PDF 다시 만들기"를 누른다
- 기대: A3, 탁상형은 칩이 안 보이거나 선택할 수 없다 (MVP는 A4 벽걸이만, 13절 15항). 결제 전에 막힌다
- 실제: 칩이 보이고 선택되며, 결제 후 렌더에서 실패하고 재시도도 같은 실패다
- 수정 방향 (hanhae-app, 작은 변경): `PRESETS`를 `wall-a4` 한 개로 줄이거나, `make()`의 결제 전에 `page.preset !== 'wall-a4'`이면 막는다. `defaults.ts`에서 A3, 탁상형 프리셋을 숨기는 것과 같이 한다. 판형 칩을 지우면 `specText`의 판형 줄은 그대로 둬도 된다
- 담당: hanhae-app (칩과 결제 전 가드), hanhae-swift (`requireMvpPage`는 유지)
- 상태: 수정, 커밋 c422f23 (2026-12-06). 칩 숨김(`OTHER_PRESETS_ENABLED`), 결제 전 `isMvpPage` 가드, 저장본 migrate와 setPreset에서 A4로 바꿈. 2026-12-06 재검사 통과(코드 추적, 위 재검사 항목). 기기 확인은 열림: D-10 (칩 안 보임, A3 저장본을 불러와도 A4로 열림, 결제 전 막힘)

## P1

### QA-001. 결제 상태가 메모리에만 있어 앱 재시작 시 재결제를 요구한다
- 등급: P1 (RevenueCat 연결 전 출시 불가 조건)
- 출처: reviewer P1 (1)
- 시나리오: B-02, N-07
- 재현:
  1. 내보내기 화면에서 "PDF 만들기"를 누른다 (지금 빌드는 결제 스텁이라 바로 통과한다)
  2. PDF 생성 뒤 앱을 강제 종료하고 다시 연다
  3. 같은 달력의 내보내기 화면에서 "PDF 만들기"를 누른다
- 기대: 이미 결제한 달력은 재결제 없이 PDF가 만들어진다 (RevenueCat 연결 뒤)
- 실제: `src/lib/purchase.ts`의 `paidProjects`가 메모리 Set이라 재시작 시 비어 있다. `isPaid()`가 false가 되어 `purchaseExport()`가 다시 불린다. 지금은 스텁이 항상 `'paid'`를 돌려주므로 과금은 없다. 결제가 실제로 붙는 순간 재결제 문제가 생긴다.
- 담당: hanhae-app (T-18 연결에서 구매 상태를 영구 보관, 복원 버튼 포함)
- 상태: 코드 수정 (2026-12-06). 결제는 expo-iap(StoreKit 2)로 바뀌었고 Pro 상태는 StoreKit 거래 내역으로 판정한다. 로컬 `pro.json`은 첫 화면용 캐시일 뿐이다. 구매는 달력 단위가 아니라 앱 전체 1회라 '달력마다 재결제' 문제 자체가 없다. 기기 확인 대기: 구매, 재시작 뒤 유지, 구매 복원 (Xcode의 StoreKit 설정 파일로 시험)

### QA-002. Swift 모듈이 컴파일되지 않았을 가능성이 있다
- 등급: P1
- 출처: reviewer P1 (2)
- 시나리오: 전체 (빌드 자체)
- 근거:
  - 커밋 74d7cb1, ecb8948 메시지에 "컴파일 미확인, swiftc -parse로 문법만 통과, 타입 검사는 iOS SDK 필요"라고 적혀 있다
  - 이 맥에는 Xcode가 없어서 타입 검사를 할 수 없다
  - 추가 확인: `modules/calendar-core/ios/CalendarRules.swift`는 `import Foundation`만 있는데 `PHAsset`을 쓴다 (`isCandidate(_ asset: PHAsset)`). 다른 파일은 `@preconcurrency import Photos`를 쓴다. 이 파일에 Photos 임포트가 빠져 있다. Swift는 파일마다 import를 요구하는 것이 원칙이라 컴파일러 설정에 따라 실패할 수 있다 (같은 모듈의 다른 파일 import가 보여서 통과할 수도 있어 확정은 못 함)
- 재현: `npx eas-cli@latest build --profile development --platform ios`를 돌리고 빌드 로그의 Swift 컴파일 단계를 본다
- 기대: 컴파일 오류 0
- 실제: 아직 확인 안 됨. 위 임포트 누락이 확인되면 첫 빌드에서 실패한다
- 담당: hanhae-swift (CalendarRules.swift에 `import Photos` 추가 후 전체 타입 검사)
- 확인 시점: 첫 EAS 빌드 또는 Xcode 설치 후
- 상태: 해결 (2026-12-08, EAS 빌드 334ffbf0에서 앱 타깃 전체 아카이브와 내보내기 성공, 에러 0). 이전 기록 (2026-12-07): 이 맥에서 Xcode 26.3으로 CalendarCore 타깃 컴파일 성공 (Swift 5 모드). 앱 타깃 전체 빌드는 회사 보안 도구 때문에 로컬에서 불가, EAS 빌드에서 확인한다. 임포트 수정은 c340c998cc0bd669b37a00612c99c894d1c3861d
- 같이 처리: expo-modules-jsi 58.0.24 `JavaScriptObject.swift:946` "sending 'slot' risks causing data races" 오류는 `patches/expo-modules-jsi+58.0.24.patch`(patch-package, postinstall)로 막는다. 업스트림 이슈 expo/expo#52754 (열림). 패치 내용과 제거 조건은 `docs/tasks.md` 참고
- 경고 11건(`@unchecked Sendable` 10, `var` range 1)은 QA-022 (P3)

### QA-003. 기기 복원이나 이전 뒤 주인공 분석 DB가 없어 주인공 없이 추천이 조용히 돈다
- 등급: P1
- 출처: reviewer P1 (3)
- 시나리오: N-06, S-07, R-07
- 원인 (코드 확인):
  - `AnalysisStore.directory`가 `Application Support/CalendarCore`를 `isExcludedFromBackup`으로 빼 둔다 (얼굴 벡터 보호 목적). 그래서 백업 복원과 기기 이전에서 분석 DB와 주인공 얼굴 기록이 사라진다
  - 프로젝트 JSON은 `Paths.document/projects`에 있어 백업으로 복원된다. 주인공 ID는 남는다
  - `Ranker.swift` 59행: `subjects(ids:)`가 빈 배열을 돌려준다
  - `Ranker.swift` 193행: `needSubject = mode == "pet" || !personCentroids.isEmpty || !petCentroids.isEmpty`가 false가 되어, 주인공 조건도 `no-subject-photos` 경고도 없이 점수가 그대로 나온다
- 재현:
  1. 주인공을 등록하고 분석을 끝낸다
  2. Mac Finder에서 iPhone 백업을 만들고, 두 번째 기기에 복원하거나 새 기기로 이전한다 (앱 삭제 후 재설치로는 프로젝트 JSON도 같이 지워져서 재현이 안 된다)
  3. 복원된 달력을 열고 분석을 다시 돌린다 (또는 기존 추천을 본다)
- 기대: 주인공 정보가 기기에 없다고 알리고 다시 등록을 안내한다. 또는 주인공 기반 추천이 멈추고 경고가 뜬다
- 실제: 주인공 없이 추천이 나오고, 어떤 경고도 없다
- 담당: hanhae-swift (주인공 DB 없음을 감지해 경고 코드를 낼 것), hanhae-app (안내 화면, 재등록 경로)
- 상태: 열림. 수정 방향은 12/7 이후 결정 (hanhae-pm과 함께)

### QA-013. 표지 사진 칸 비율이 인쇄물과 다르다 (미니멀)
- 등급: P1
- 출처: hanhae-qa 코드 추적 (2026-12-06)
- 시나리오: S-18, E-02, E-03 (표지 카드)
- 근거:
  - `src/lib/render.ts` `photoFrameMm(page, template, cover=true)`는 템플릿과 상관없이 전면(210x297)을 돌려준다
  - `Renderer.swift` `Layout.photoFrame(cover:)`는 미니멀 표지를 x 15, y 15, 180x240(3:4)으로 그린다. `templates.md` 13절 11항과 같다
  - 그래서 표지 크롭 화면(`month/[month].tsx` 27행, `usePrintChecks`의 표지 `checkPrint`)은 0.707 비율로 계산하고, 인쇄는 0.75 비율로 가운데 자른다. 크롭 칸과 인쇄 결과가 다르고, 해상도 경고 dpi도 어긋난다
  - 풀블리드 표지는 전면이 맞다. 미니멀 표지만 틀리다
- 재현: 미니멀 템플릿에서 표지 사진을 고르고 크롭을 조정한 뒤, 미리보기(Swift 렌더)와 크롭 칸 모양을 비교한다
- 기대: 크롭 칸 비율 = 인쇄 칸 비율 180:240 (미니멀 표지), 전면 (풀블리드 표지)
- 실제: 미니멀 표지도 전면 비율로 계산한다
- 수정 방향 (hanhae-app): `photoFrameMm`에서 `cover && template === 'minimal'`이면 `{ w: 180, h: 240 }`을 돌려준다 (미니멀 표지 칸은 `page.photoWidthMm`과 무관하게 고정이므로 상수로 두거나 `templates.md` 값으로 맞춘다). Swift는 바꾸지 않는다
- 담당: hanhae-app
- 상태: 수정, 커밋 c422f23 (2026-12-06). `render.ts` `photoFrameMm`이 미니멀 표지 180x240을 돌려준다. 2026-12-06 재검사로 Swift 좌표(`Layout.photoFrame`, `effectiveDpi`)와 대조 통과. 기기 확인은 열림: S-18 (크롭 칸 모양과 인쇄 결과 비교)

### QA-034. 허브 재묶기로 주인공 본인이 여러 카드로 쪼개질 수 있음 (reviewer, 2026-12-08)
- 등급: P1
- 출처: 커밋 8a8c7da 코드 리뷰 (`Subjects.swift` `cluster`, 허브 재묶기)
- 내용: 전체 얼굴의 40%를 넘고 50명 넘게 묶인 묶음(예: TestFlight 8의 "아이 953장")을 임계값 0.8배로 다시 나눈다. 실제 주인공이 그 묶음에 해당하면 자세와 조명에 따라 여러 묶음으로 갈라지고, 각 묶음이 최소 3장을 넘으면 후보 카드가 여러 장 생긴다. 사람 후보 상한이 8명이라 같은 사람이 슬롯을 차지해 다른 가족 후보가 밀려날 수 있다. subject 화면 안내문("같은 사람이 두 카드로 나뉘었으면 둘 다 고르세요")이 일부 완화하지만, 상한 8을 같이 생각하면 완화가 충분하지 않다
- 수정 방향: 12/10 기기 테스트에서 아이, 부모 사진 묶음 수를 본다. 같은 사람 카드가 2장 이상 나오면 재묶기 조건(40%, 50명)을 조정하거나 재묶기 결과를 병합 단계에 다시 넣는다. 임계값 조정 자체는 기기 데이터 뒤에 한다
- 담당: hanhae-swift
- 상태: 남음 (기기 확인 12/10)

### QA-035. 스키마 2 뒤 저장된 주인공 id가 조용히 무효가 됨 (reviewer, 2026-12-08)
- 등급: P1
- 출처: 커밋 8a8c7da 코드 리뷰 (`AnalysisStore.swift` 버전 2 초기화, `Ranker.swift` `subjects(ids:)`, `src/store/project.ts`의 `subject.ids`)
- 내용: 버전 2 마이그레이션은 `subjects` 테이블을 지운다. 직접 등록한 주인공(pinned)도 같이 사라진다. 프로젝트 JSON에는 옛 id가 그대로 남아 이름("OOO의 2027")도 그대로 보인다. `rankMonths`는 없는 id를 에러 없이 걸러서(`subjects(ids:)` 빈 결과) 주인공 가중치 없이 추천한다. grid의 `no-subject-photos` 경고가 일부만 드러낸다. 앱이 죽지는 않지만 사용자는 주인공이 반영된 줄 안다
- 수정 방향: (a) analyzing 시작 전에 `subject.ids`가 `allSubjects`에 있는지 확인하고, 없으면 주인공 선택(subject 화면)으로 보내면서 `setSubject`로 ids를 비운다, (b) 또는 Swift가 요청 id가 하나도 안 찾아지면 전용 에러를 던져 JS가 같은 경로로 보낸다. 업데이트 안내 문구를 TestFlight 노트에 넣는다
- 담당: hanhae-app (a), hanhae-swift (b 필요 시)
- 판정 (2026-12-08, QA): 빌드 9 배포는 막지 않는다. 영향 대상은 TestFlight 테스터 Gilbert 한 명이고 실사용자 데이터는 없다. device-test.md 14절 맨 앞에 "주인공 다시 고르기"를 넣어 거짓 불합격을 막는다. 제출 전 (a)는 필수 처리다 (b는 선택)
- 상태 (2026-12-11): F-24 (a) 구현 (`src/app/analyzing.tsx`, 후보 목록에 없는 주인공 id가 있으면 분석하지 않고 `setSubject`로 ids를 비운 뒤 주인공 화면으로 보낸다). 기기 확인 대기: `docs/qa/device-test.md` 16-3. 이 가드는 새 흐름(기간, 주인공, 사진 찾기 순서)에서 거의 타지 않으므로 재현이 안 돼도 실패로 보지 않는다 (보류 사유 "가드 경로 재현 어려움"). 기간을 바꾸면 주인공 화면이 mount될 때 선택이 비워지므로 같은 목적은 그 경로로도 충족된다. (b) Swift 전용 에러는 하지 않는다 (선택 항목). F-24 (b) 실패 화면 "직접 고르기" 이름 변경은 REV-1211-03으로 남음. 12/18 제출 전 기기 확인 필요

## P2

### QA-017. 오프라인이면 pro.json 캐시가 Pro를 계속 유지한다 (reviewer, 2026-12-06)
- 등급: P2 (수용 가능한 절충, 출시 뒤 확인)
- 위치: `src/store/pro.ts` `hydrate`의 catch 분기, `src/lib/purchase.ts` 캐시
- 내용: StoreKit 조회가 실패하면 캐시 pro 상태를 그대로 둔다. 환불된 사용자나 백업으로 옮겨 온 pro.json이 오프라인에서는 계속 Pro다. 온라인이 되면 StoreKit 판정으로 바로잡힌다. 손해는 PDF 한 번 분량으로 작다
- 상태: 열림. 정책 결정 필요 (캐시 유효 기간을 둘지)

### QA-018. 구매 결과 리스너가 안 오면 구매 버튼이 앱 재시작 전까지 막힌다 (reviewer, 2026-12-06)
- 등급: P2
- 위치: `src/lib/purchase.ts` `buyPro`의 대기(`pendingBuy`), `src/store/pro.ts` `busy`
- 내용: 구매 결과는 리스너로만 온다(expo-iap 6.x). 구매 시트가 비정상으로 닫히고 오류 이벤트가 없으면 `busy`가 풀리지 않는다. 실기기에서 시트를 강제로 닫는 경우를 확인한다
- 상태: 열림. 기기 확인 항목

### QA-019. 가격 로딩 전이나 실패 시 대체 문구 "9,900원"이 고정으로 나온다 (reviewer, 2026-12-06)
- 등급: P2 (심사 전 확인)
- 위치: `src/lib/purchase.ts` `FALLBACK_PRICE`, `src/app/export.tsx` `priceText`
- 내용: 스토어 가격을 못 받으면 원화 고정 문구를 쓴다. 해외 스토어 계정이나 가격 조회 실패 시 실제 결제 금액과 다를 수 있다. 심사 자료에는 현지화 가격 노출을 확인했다고 적는다
- 상태: 열림. 심사 전 가격 노출 확인

### QA-020. 구매는 됐는데 저장 실패 시 "결제는 되지 않았어요" 문구가 나온다
- 등급: P1 (출시 전 수정. 결제 후 PDF가 자동으로 안 나오는 조건이지만, 재시도에서 재결제는 없어서 P0로 올리지 않는다)
- 출처: hanhae-qa 코드 추적 (2026-12-06, 결제 흐름 검사 중)
- 위치: `src/store/pro.ts` `buy()`. `result === 'paid'` 분기의 `await writeProCache(true)`가 try 안에 있다
- 원인: 리스너가 구매를 확정하면 `onProChange`로 `status`를 먼저 `pro`로 바꾸고 `paid`를 돌려준다. 그다음 `buy()`의 `writeProCache`가 실패(저장 공간 부족 등)하면 catch로 빠져 "스토어에 연결하지 못했어요"를 띄우고 `'failed'`를 돌려준다. `make()`는 `'paid'`가 아니므로 PDF를 만들지 않는다
- 재현 (기기에서 재현은 어렵다. 저장 공간이 가득 찬 기기 필요):
  1. 저장 공간을 거의 다 쓴 기기에서 구매를 한다
  2. 구매 시트에서 승인한다
  3. 기대와 실제를 본다
- 기대: 구매 성공이 반영되고 PDF 만들기가 이어진다. 저장 실패가 있으면 "구매는 됐어요. 다시 열 때 확인할게요" 같은 문구이고, "결제는 되지 않았어요"는 나오지 않는다
- 실제: 구매 성공 뒤 실패 문구가 나온다. 버튼은 이미 Pro라 "PDF 만들기"로 바뀌어 있어서, 다시 누르면 재결제 없이 만들어진다 (결제 중복은 아님)
- 담당: hanhae-app. 수정 방향: `writeProCache`를 별도 try로 감싸 실패를 무시하거나 로그만 남기고, 결과는 `'paid'`로 돌려준다
- 시나리오: B-12
- 수정 (2026-12-06, hanhae-app): `saveCache` 헬퍼로 캐시 쓰기를 감싸 실패를 무시한다. `buy()`는 status를 먼저 `pro`로 바꾸고 `paid`를 돌려준다. 같은 패턴이 복원 경로(`restore()`)에도 있었다. 복원 때 캐시 쓰기가 실패하면 "구매 내역을 가져오지 못했어요"가 뜨고 `false`가 나왔다. 이것도 같이 고쳤다. `hydrate()`의 캐시 쓰기도 같은 헬퍼를 쓴다
- 상태: 코드 수정 완료, 기기 확인 대기 (B-12, 저장 공간 가득 찬 기기에서 구매 흐름)

### QA-021. 캐시 쓰기 실패를 조용히 삼켜서 실패 흔적이 안 남고, 주석이 복구를 과장한다 (reviewer, 2026-12-06)
- 등급: P2 (동작 영향 없음, 진단과 문서만)
- 위치: `src/store/pro.ts` `saveCache`의 주석과 `.catch(() => {})`, `src/lib/purchase.ts` `ensureListeners`의 `writeProCache(true).catch(() => {})`
- 내용: 판정 경로에는 영향이 없다. 무료 사용자가 Pro가 되는 경로는 없고, 상태는 항상 StoreKit 판정에서만 온다. 다만 주석은 "다음 실행 때 StoreKit 판정으로 다시 맞춘다"고 적었는데, 오프라인 실행이면 옛 캐시가 Pro를 유지한다(QA-017과 같은 경로). 쓰기 실패가 로그 없이 사라져 B-12 재현 때 원인을 못 본다. 같은 정책의 `.catch`가 `purchase.ts`에도 있어 두 곳이 따로 논다
- 선택지: `__DEV__`일 때 `console.warn`을 남기고 주석을 "온라인이면 다음 실행 때 맞춰진다"로 고친다
- 상태: 열림 (코드 변경 없음)

### QA-004. 취소 반영이 늦다
- 등급: P2
- 출처: reviewer P2 (취소 반영 지연). reviewer 원문의 세부 내용은 이 세션에서 받지 못했다. 아래는 코드에서 확인한 내용이다
- 확인한 것:
  - `analyzing.tsx`에는 취소 버튼이 없다. 취소는 앱이 백그라운드로 갈 때 `CalendarCore.cancel(jobId)`를 부르거나 화면을 떠날 때만 일어난다
  - Swift는 취소 플래그를 경계에서만 확인한다. Renderer는 페이지마다, Ranker와 Analyzer는 300장 청크마다
- 재현: 분석 중(사진 5,000장 이상) 앱을 백그라운드로 보내고 바로 다시 연다
- 기대: 백그라운드 전환 뒤 빠르게 중단되고, 복귀하면 깔끔하게 재시작된다
- 실제: 청크가 끝날 때까지 작업이 계속될 수 있다. 원문 기준으로 다시 확인한다
- 담당: hanhae-swift (청크 안에서도 취소 확인), hanhae-app (시나리오 A-05 문구 정리)
- 상태: 열림. reviewer 원문과 대조 필요

### QA-005. 디코드 실패와 분석 실패가 같은 nil로 처리된다
- 등급: P2
- 출처: reviewer P2 (decode nil 분류)
- 근거: `Analyzer.swift` 19행 `PhotoLoader.image(...)`가 nil이면 `return nil`, 20행 `analyze(image)`가 nil이어도 `return nil`. 두 경우가 구분되지 않는다. 결과가 nil이면 캐시에 저장되지 않아 다음 분석 때 다시 시도한다. iCloud 전용 사진(`network: false`)도 같은 nil로 빠진다
- 재현: 디코드가 안 되는 사진이나 iCloud 전용 사진이 섞인 사진첩에서 분석을 두 번 돌린다
- 기대: 건너뜀 이유(디코드 실패, iCloud 미다운로드, 분석 실패)가 구분되고, 같은 실패는 캐시에 남아 재시도를 줄인다
- 실제: 모두 같은 nil. 실패 사유가 사용자에게 안 나온다
- 담당: hanhae-swift
- 상태: 열림. 출시 전 정리 권장

### QA-006. npm audit moderate 3건
- 등급: P2
- 출처: reviewer P2 (npm audit moderate 3건)
- 근거: `minimatch` 7.0.0~11.0.7 (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). 체인은 `expo` → `@expo/fingerprint` → `minimatch`로, expo CLI 쪽 의존성으로 보인다
- 주의: `npm audit fix --force`는 expo 52로 다운그레이드를 제안한다. 실행하지 않는다
- 재현: `npm audit`
- 기대: Expo SDK 업데이트로 해소되거나, 위험이 낮다는 근거를 적어 둔다
- 담당: hanhae-app (Expo SDK 업데이트 때 재검사)
- 상태: 열림. 출시 전 `npm audit` 재실행

### QA-007. 해외에서 찍은 사진의 달 귀속 정책이 정해지지 않았다
- 등급: P2 (정책 결정 필요)
- 출처: reviewer P2 (해외 사진 Seoul 귀속 정책)
- 현재 구현: `CalendarRules.swift`가 모든 날짜를 Asia/Seoul로 센다. 해외에서 밤에 찍은 사진은 한국 날짜 기준으로 다음 날 또는 다음 달에 들어간다. 예: 뉴욕에서 12/31 23:30에 찍은 사진은 1/1로 센다
- 재현: 해외 기기 시간대에서 찍은 사진 중 한국 날짜와 현지 날짜가 다른 사진을 골라 격자 위치를 본다
- 기대: 정책대로 보인다. 정책은 hanhae-pm이 정하고, 사용자 안내 문구가 필요한지 판단한다
- 실제: 구현은 한국 날짜 기준으로 일관되다. 정책 문서와 사용자 안내는 아직 없다
- 담당: hanhae-pm (정책 결정), hanhae-swift (정책대로 유지 또는 변경)
- 상태: 열림. 12/10 전 결정

### QA-008. reviewer P2 나머지 항목 (원문 미확인)
- 등급: P2
- 출처: reviewer 리뷰 원문에 있는 P2 중 위 목록에 없는 항목. 이 세션에서 원문을 받지 못해 옮기지 못했다
- 재현, 기대, 실제: reviewer 원문에서 옮긴다
- 담당: reviewer가 원문을 hanhae-qa에 넘기면 hanhae-qa가 정리한다
- 상태: 미확인

### QA-036. 주인공 묶기 처리 시간 증가 (reviewer, 2026-12-08)
- 등급: P2
- 내용: 얼굴 특징 벡터 상한이 4에서 6명으로 늘어 얼굴 벡터 계산이 최대 50% 늘어난다. 스키마 2 초기화로 첫 실행 때 전체 사진을 다시 분석한다. 묶기는 최대 3번(기본 1번 + 허브 재묶기 2단계)이고 거리 계산은 768차원 이상 스칼라 루프다. 3만 장 기준 시간과 메모리는 측정하지 않았다
- 수정 방향: 12/10 기기에서 3만 장 첫 분석 시간과 주인공 후보 화면 시간을 잰다. 분석 진행률 표시가 전체 재분석 때도 보이는지 확인한다
- 담당: hanhae-qa (측정), hanhae-swift (필요 시 최적화)
- 상태: 남음 (기기 측정)

### QA-037. 주인공 썸네일 파일이 없을 수 있고 옛 썸네일이 남음 (reviewer, 2026-12-08)
- 등급: P2
- 내용: 썸네일 후보 3장이 모두 실패하면 `thumbPath`가 없는 파일을 가리킨 채 저장된다. 스키마 2 초기화 때 `subjects` 행만 지우고 `CalendarCore/subjects` 캐시 폴더의 옛 jpg는 지우지 않는다. 캐시 폴더라 시스템이 지울 수 있지만, 쌓이면 용량만 차지한다
- 수정 방향: JS `Thumb`이 로딩 실패 때 빈 원을 보이는지 확인한다. 마이그레이션 때 `thumbsDirectory`를 비운다
- 담당: hanhae-swift, hanhae-app (Thumb 확인)
- 상태: 남음

### QA-038. 주인공 4열 그리드 카드 간격 (reviewer, 2026-12-08)
- 등급: P2
- 내용: `subject.tsx`에서 카드 폭 25%, 가로 여백 0, 세로 간격만 14로 바꿨다. 카드가 맞닿아 선택 테두리(2px)가 옆 카드와 붙어 보인다. iPhone 가로 폭별 확인이 없다
- 수정 방향: 기기에서 선택 상태를 보고, 필요하면 카드 안쪽 여백(`paddingHorizontal`)을 준다
- 담당: hanhae-app
- 상태: 남음 (기기 확인)

### QA-042. 패키지 업데이트 리뷰 (reviewer, 2026-12-09)
- 등급: P2
- 내용: `expo` ~58.1.2, `expo-router` ~58.0.35, `expo-file-system` ~58.0.17, `react-native-screens` ~4.31.0으로 올린 변경을 검토했다. lock의 resolved 주소는 모두 registry.npmjs.org이고, 메이저 변경과 git, file 의존성은 없다. `react-native`(0.88.1)와 `expo-modules-jsi`(58.0.24)는 그대로라 `patches/expo-modules-jsi+58.0.24.patch`가 적용된 상태다. `react-native-screens` 4.31.0의 Stack v4 변경은 expo-router 기본 Stack(`fork/native-stack`, v4 참조 없음)에 해당하지 않는다. `headerTransparent: false`도 그대로다. `expo-doctor` 20/20, `typecheck`, `eslint .` 통과
- 참고 1: `npm audit --omit=dev`에 moderate 3건(minimatch 7.0.0 to 11.0.7, `@expo/fingerprint` 경유, 빌드 도구 쪽)이 있다. HEAD lock에도 같은 버전이 있던 기존 항목이다. `npm audit fix --force`는 expo 52로 내리므로 쓰지 않는다. 앱 번들에 들어가지 않는 개발 의존성이다
- 참고 2: 전이 의존성 `ws` 7.5.14가 `@react-native/dev-middleware` 아래에 새로 잡혔다(개발 서버 전용)
- 담당: hanhae-app (의존성 정리 시 확인)
- 상태: 남음 (audit은 expo 메이저 업을 기다리는 항목)

## P3

### QA-009. device-test.md의 "막힘 요인"이 이미 해결된 내용이다
- 등급: P3
- 근거: `eas.json`이 있고 `expo-dev-client`가 추가되었다 (374e6a0). 예전 문서의 막힘 1, 2번은 해소됐다
- 처리: 이 커밋에서 `docs/qa/device-test.md`의 해당 절을 고쳤다
- 상태: 해결 (이 커밋)

### QA-010. 2026, 2027 공휴일 데이터 대조 (2026-12-06)
- 등급: P1 (2027 달력이 기본 연도라 출시 전 고쳐야 함). 데이터 수정은 완료, 관보 원문 대조만 남음
- 출처: `src/lib/holidays.ts`, 우주항공청 2027년도 월력요항(2026-06-29 발표, 한국천문연구원 자료 페이지 대조), 인사혁신처 발표 보도(2026-04-28 국무회의, 노동절·제헌절 공휴일 지정)
- 틀린 것 (수정함):
  - 2026: 노동절 5/1(금), 제헌절 7/17(금) 누락. 법 시행으로 2026년부터 공휴일. 두 날 모두 평일이라 대체 없음
  - 2027: 노동절 5/1(토) 및 대체 5/3(월), 제헌절 7/17(토) 및 대체 7/19(월) 누락
- 맞은 것: 2027 설 2/6~2/8 연휴와 대체 2/9, 부처님오신날 5/13, 추석 9/14~9/16, 광복절·개천절·한글날·성탄절 대체, 현충일(대체 없음)
- 미확인 (관보 원문 대조 필요):
  - 2027 노동절 대체공휴일 적용 여부. 월력 자료와 인사혁신처 보도는 대체 적용으로 보지만, 일부 자료는 노동절 대체가 안 된다고 씀
  - 2026-06-03 지방선거일의 법적 성격. 월력 자료는 '선거'로 표기, 일부 언론은 임시공휴일로 보도. 이미 지난 날이라 영향은 표시뿐
- 2028: 데이터 없음, 미확정. `hasHolidayData(2028)`은 false이고 범위 화면에 "정보 없음" 안내가 뜬다. 2028 월력요항 발표 뒤 채운다
- Swift 측: `CalendarRules.swift`에는 공휴일 데이터가 없다. 공휴일은 JS(`holidays.ts`)에서 JSON으로 넘어오므로 Swift와 TS 데이터가 어긋날 여지는 없다
- 담당: hanhae-app (데이터), Gilbert (관보 대조 후 확인)
- 결정 (2026-12-06, Gilbert): 2027 노동절 대체공휴일(5/3)은 미확정이라 데이터에서 뺐다. 관보 확정 시 추가. 노동절 5/1과 나머지 항목은 그대로
- 상태: 데이터 처리 완료 (2027-05-03 제외). 열림: 관보 원문 대조(제헌절 대체 7/19 포함), 2026-06-03 지방선거일 성격(표시만 영향), 2028 미확정 건

### QA-011. 월 편집 화면의 "폴라로이드 템플릿에 들어가요" 문구 (reviewer, 2026-12-06)
- 등급: P2 (제품 결정 필요)
- 위치: `src/app/month/[month].tsx` 117행 라벨 "메모 (폴라로이드 템플릿에 들어가요)"
- 내용: 폴라로이드는 `POLAROID_ENABLED = false`로 숨김(`src/lib/flags.ts`). 화면에서 메모 칸을 보여 주면서 숨긴 템플릿을 가리킨다. 메모는 렌더에 들어가지 않는다(미니멀은 메모를 그리지 않음)
- 선택지: (a) 문구를 빼고 메모 칸을 숨긴다, (b) 메모 칸을 두되 "준비 중" 표시, (c) 미니멀에도 메모 한 줄을 넣는다. 셋 중 무엇인지 Gilbert 결정 필요
- 결정 (2026-12-06, Gilbert): (a) 선택. 메모 칸과 문구를 숨긴다
- 조치: `src/lib/flags.ts`에 `MEMO_ENABLED = POLAROID_ENABLED` 추가, `src/app/month/[month].tsx`에서 메모 입력과 라벨을 이 플래그로 가림. 저장 구조(`months[].memo`)는 그대로. 메모는 Swift `drawPolaroid`에서만 그려지므로 미니멀과 꽉 찬 사진에는 영향 없음
- 상태: 해결 (코드 반영, 기기 확인 전)

### QA-014. 죽은 코드 두 곳 (reviewer, 2026-12-06)
- 등급: P2 (정리만, 동작 영향 없음)
- 위치 1: `src/lib/render.ts` `photoFrameMm`의 polaroid 분기. `effectiveTemplate`이 플래그 꺼짐일 때 polaroid를 minimal로 바꿔서 이 분기에 도달하지 않는다. 폴라로이드를 켤 때 같이 살려야 한다
- 위치 2: `modules/calendar-core/ios/CalendarCoreModule.swift` `PageSpecRecord`의 기본값(사진 210x160). JS가 항상 `printSpecFor` 값을 넘기므로 기본값이 쓰이지 않는다. 기본값을 A4 미니멀(180x135)로 맞추면 헷갈리지 않는다
- 상태: 기록만. 코드 변경 없음

### QA-015. 2027-05-03 제외 뒤 테스트 문서 기대값이 옛 데이터다 (reviewer, 2026-12-06)
- 등급: P1 (QA가 정상 결과를 실패로 판정할 수 있음)
- 위치: `docs/qa/scenarios.md` M-06 (기대값 "5/3(월) 대체공휴일"), `docs/qa/device-test.md` D-05 2번 항목 ("3일 대체공휴일" 확인)
- 내용: `holidays.ts`에서 2027-05-03을 뺐는데 테스트 기대값은 그대로다. 기기에서 5월 3일 라벨이 없으면 실패로 잘못 적힌다
- 선택지: 기대값에서 "3일 대체공휴일"을 빼고 "관보 확정 전 제외"로 적는다
- 상태: 해결 (QA 문서 수정, 커밋 대기). M-06은 5/3 라벨 없음이 기대값, D-05 3번 항목 추가, D-12는 제헌절 대체만 관보 확인으로 좁힘. S-19도 메모 칸 숨김 기준으로 바꿈. 기기 확인 보류

### QA-016. 설날 대체 설명과 상태 문서가 옛 판단을 남긴다 (reviewer, 2026-12-06)
- 등급: P2 (문서만)
- 위치: `docs/design/templates.md` 191~192행 (2/8 대체 가능성, 2/9 "잘못 들어간 것으로 보임"), `.claude/harness/status.md` 16행 (QA-010 대체 확인이 아직 대기로 남음)
- 내용: 2027 설날 대체 2/9는 현재 `holidays.ts`에 맞게 들어가 있고 195행도 "요일과 대체 규칙은 맞음"이라고 적는다. 191~192행은 옛 판단이다. status.md는 QA-010 상태를 2026-12-06 결정(5/3 제외)에 맞게 고친다
- 상태: 해결 (templates.md 191~192행을 설날 연휴 마지막 날과 설날 대체로 고침, 커밋 대기). status.md는 메인이 고친다. 설날 2/7(일) 날짜는 우주항공청 월력요항 기준 자료와 맞음을 웹 검색으로 확인
- 남은 옛 판단 (QA-016 범위 밖, 메인 판단): templates.md 189행(2/6 "음력 설날 2/6로 알려짐"), 193행(2/5 "연휴 시작일로 들어갈 가능성"), 194행(5/1 "법정 공휴일 여부 확인 필요"). 셋 다 현재 데이터와 어긋난다

---

### QA-022. CalendarCore Swift 컴파일 경고 11건 (2026-12-07)
- 등급: P3 (경고, 오류 아님)
- 내용: `@unchecked Sendable` 10건, `var` range 1건 (Xcode 26.3, Swift 5 모드 컴파일에서 나옴)
- 상태: 기록만. 출시 전에 고치지 않는다. 동시성 경고는 Swift 6 모드로 올릴 때 같이 본다. EAS 빌드(12/8, Xcode 27.1) 로그에는 `must restate inherited @unchecked Sendable` 4건과 `variable never mutated` 등이 찍혔다. 총수는 로그에서 세지 않았다 (Xcode 27.1과 26.3 경고 수가 다를 수 있다)

### QA-023. expo-modules-jsi 패치의 postinstall이 EAS 설치 단계에서 안 돌아갈 수 있음 (2026-12-07)
- 등급: P1
- 내용: `patch-package`가 devDependency라, devDependencies를 빼고 설치하는 환경(`NODE_ENV=production`, `npm ci --omit=dev`)에서는 postinstall이 `patch-package: not found`로 실패하고 설치 전체가 멈춘다. 실패는 드러나지만 빌드가 막힌다. 이 맥에서는 `npm install` 기준 패치 적용(`expo-modules-jsi@58.0.24 ✔`)과 typecheck, eslint 통과를 확인했다. EAS 설치 환경은 확인하지 못했다
- 판정 (2026-12-07): 현재 설정에서는 위험 낮음. Expo 공식 문서는 EAS가 프로젝트 루트에서 `npm install`을 돌린다고 적는다(`eas-build-pre-install` 훅 문서가 "before Expo Build runs `npm install`"). `npm install`은 devDependencies를 기본으로 설치하므로 `patch-package`가 빠지지 않는다. 문서에는 "devDependencies를 설치한다"는 문장이 명시되어 있지 않아, 완전한 확인은 첫 EAS 빌드 로그다. `eas.json`에는 `NODE_ENV` 설정이 없다. 위험은 누군가 설치 환경에 `NODE_ENV=production`이나 `--omit=dev`를 넣을 때 생긴다
- 권고 (옮기지 않음, Gilbert 결정): `patch-package`를 dependencies로 옮기면 런타임 번들에는 영향이 없고(postinstall에서만 쓰임) 설치 위험만 없앤다. 비용은 거의 없으니 다음 패치 작업 때 같이 옮기는 것을 권한다
- 상태: 해결 (2026-12-08, EAS 빌드 334ffbf0 로그: `patch-package 8.0.1`, `Applying patches...`, `expo-modules-jsi@58.0.24 ✔`). devDependency여도 EAS 설치 단계에서 postinstall이 패치를 적용했다. 판정 시점의 위험 평가는 아래 판정 갱신 참고

### QA-024. 패치된 expo-modules-jsi의 Swift 컴파일 미확인 (2026-12-07)
- 등급: P1
- 내용: 패치는 `JavaScriptObject.swift:946` 오류를 막으려는 것이지만, 이 맥에서 expo-modules-jsi 타깃을 직접 컴파일하지 않았다. QA-002의 컴파일 성공 기록은 CalendarCore 타깃 기준이다
- 확인 (2026-12-07, `scratchpad/xcbuild5.log`): 스킴 CalendarCore 빌드(`-configuration Debug -sdk iphoneos`)가 `BUILD SUCCEEDED`, 오류 0건. 의존성 그래프에 `CalendarCore → ExpoModulesCore → ExpoModulesJSI`가 있고, 'Build ExpoModulesJSI xcframework' 단계가 "Built xcframework successfully in 29s (ios-arm64 외 5개 슬라이스)"를 찍었다. 이 단계가 패치된 `apple/Sources`를 nested 프로젝트로 컴파일해 xcframework를 만든다. 패치 적용 시각(11:17)이 빌드(11:18~11:19)보다 앞선다
- 한계: 로그에는 `JavaScriptObject.swift` 개별 컴파일 줄이 없다(nested xcodebuild 출력이 잘려 있음). 중간 산출물도 `npm install`로 지워져서 파일 단위 증거는 없다
- 판정: 해결 (로컬 빌드 기준, 오류 0건과 xcframework 성공으로 확인). 첫 EAS 빌드에서 재확인은 계속 권장
- 상태: 해결 (2026-12-07, xcbuild5.log 기준). 2026-12-08 EAS 빌드 334ffbf0에서도 전체 아카이브 에러 0으로 재확인

### QA-025. 패치 본문 정리 (2026-12-07)
- 등급: P2
- 내용: 패치 안에서 바깥 `let slot`과 클로저 안 `let slot`이 같은 이름으로 섀도잉된다. 주석 두 줄의 순서도 어색하다. 포인터를 `UInt`로 넘기는 방식은 컴파일러 Sendable 검사를 우회하는 것이다. 호출이 동기라 수명은 유지되지만, 업스트림이 고칠 때까지만 쓰는 임시 코드다
- 상태: 동작 영향 없음. 다음에 패치를 손볼 때 이름과 주석을 정리한다

### QA-026. B-06 시나리오가 옛 워터마크 문구를 기대한다 (reviewer, 2026-12-08)
- 등급: P1
- 내용: 앱 이름 변경(e30293f)으로 미리보기 워터마크가 "또 한 살 미리보기"가 됐다. `docs/qa/scenarios.md` B-06은 아직 "한해달력 미리보기"라고 적혀 있어, 기기에서 그대로 확인하면 거짓 불합격이 난다
- 수정 방향: hanhae-qa가 B-06 문구를 "또 한 살 미리보기"로 고친다 (T-32와 같이 처리)
- 상태: 해결 (2026-12-08, `docs/qa/scenarios.md` B-06을 "또 한 살 미리보기"로 고침. 워터마크 문구 자체는 Renderer.swift 839행과 일치)

### QA-027. 이름 반영 남은 곳: CLAUDE.md 제목, 설계 문서 표시 이름 (reviewer, 2026-12-08)
- 등급: P2
- 내용: T-35의 남은 항목이다. `CLAUDE.md` 1행 "# 한해달력"(README는 이미 바꿈), `docs/design/fonts.md`, `templates.md`, `review-frontend-design.md`, `docs/design/mockups/*.html`의 `<title>`과 제목이 옛 이름이다. `templates.md` 227행의 "한해달력" 크레딧 표기 여부는 아직 열린 질문이다
- 수정 방향: hanhae-pm이 CLAUDE.md와 설계 문서 제목을 고친다. 목업 `<title>`은 hanhae-designer가 같이 고친다
- 상태: 해결 (2026-12-08, PM 커밋 a410169. CLAUDE.md, docs/design 문서, 목업 title 반영. `review-frontend-design.md` 30행의 "한해달력"은 이력 문서라 남김)

### QA-028. 워터마크 줄바꿈과 크기가 기기에서 확인되지 않음 (reviewer, 2026-12-08)
- 등급: P2
- 내용: 문구 길이는 옛 것과 같은 10자(공백 포함)라 레이아웃이 달라질 이유는 코드상 없다. 폰트 크기는 페이지 폭 기준이고 줄바꿈 없이 한 줄로 그리므로 구조상 안전하다. 다만 실제 렌더 결과는 Xcode 빌드가 필요하다
- 수정 방향: B-06 확인 때 무료 미리보기 페이지 가로 720px에서 워터마크가 잘리지 않는지 본다
- 상태: 기기 확인 대기 (device-test.md 12절 3번, TestFlight 첫 설치 때)

### QA-029. 에이전트 설명문의 옛 이름 (reviewer, 2026-12-08)
- 등급: P3
- 내용: `.claude/agents/hanhae-*.md`의 설명과 제목에 "한해달력"이 남아 있다. 동작에는 영향이 없다
- 상태: 해결 (2026-12-08, PM 커밋 a410169. `.claude/agents/hanhae-*.md` 제목과 설명 반영)

### QA-030. 공개 레포 커밋 작성자 이메일 (reviewer, 2026-12-08)
- 등급: P1
- 내용: 전체 커밋 57개 중 55개의 작성자 이메일이 개인 Gmail이다. 479a927도 같은 주소다. 공개 레포 이력에 이미 남아 있어서, 이 커밋만 고쳐도 이력은 그대로 노출된다. 이력 재작성은 강제 푸시가 필요하므로 Gilbert 결정 사항이다
- 수정 방향: (a) GitHub noreply 주소를 `git config user.email`에 설정해 앞으로 커밋부터 적용, (b) 이력 재작성 여부는 Gilbert가 정한다. 479a927은 push 전이라 amend는 가능하나 아직 하지 않았다
- 상태: 해결 (2026-12-08, 커밋 이메일이 noreply 주소로 설정됨 (`git config user.email`). 과거 커밋 이력은 재작성하지 않는다(Gilbert 결정). 이후 커밋부터 노출 없음)

### QA-031. 최소 iOS 버전 기록 불일치 (reviewer, 2026-12-08)
- 등급: P2
- 내용: `CLAUDE.md`는 "최소 iOS 16", `app.json`의 `ios.deploymentTarget`은 16.4다. `deploymentTarget`은 Expo 기본 플러그인(`@expo/config-plugins` DeploymentTarget)이 읽으므로 expo-build-properties는 필요 없다. 16.4로 올리면 iOS 16.0~16.3 기기는 설치가 안 된다. 16.4를 고른 근거(RN 0.88 또는 expo 요구)는 기록에 없다
- 수정 방향: 근거를 확인해 값 하나로 맞춘다
- 결정 (Gilbert, 2026-12-08): 최소 iOS는 app.json 16.4 유지. CLAUDE.md, `.claude/agents/hanhae-swift.md`, `docs/qa/scenarios.md` C4 행을 16.4로 맞춤. `docs/qa/device-test.md`는 이미 16.4
- 상태: 해결 (2026-12-08). 16.0~16.3 기기는 설치 불가라는 점은 결정에 반영됨

### QA-032. EAS 빌드 Node 버전 미확인 (reviewer, 2026-12-08)
- 등급: P2
- 내용: `expo` 58.1.1의 engines는 `node ^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`이다. EAS 기본 Node 버전은 이 맥에서 확인할 수 없다. `eas.json`에 Node 지정은 없다
- 수정 방향: 첫 EAS 빌드 로그에서 `node -v` 줄을 확인한다. 범위 밖이면 빌드 프로필에 Node 버전을 고정한다 (키 이름은 EAS 문서로 확인 후)
- 상태: 해결 (2026-12-08, EAS 빌드 334ffbf0 로그: Node.js 22.23.4. expo engines 조건 `^22.13.0` 충족)

### QA-033. 커밋 메시지와 diff 불일치 (reviewer, 2026-12-08)
- 등급: P3
- 내용: 479a927 메시지는 "extra.router.asyncRoutes 제거"라고 쓰지만, bb26c1c와 479a927 어느 쪽 app.json에도 asyncRoutes가 없어 diff에 제거 줄이 없다. 실제 변경은 extra.eas.projectId와 owner 추가뿐이다
- 수정 방향: 메시지 정정은 push 전 amend로 가능하다. 동작 영향은 없다
- 상태: 해결 (2026-12-08, push 전 amend로 커밋 479a927 → 886846c. asyncRoutes 줄을 빼고 eas.json 변경을 메시지에 맞춤. 이력에 asyncRoutes는 한 번도 없었다. `expo config`에 나오는 `{"web": true}`는 expo-router 플러그인 기본값이다)

### QA-023 판정 갱신 (reviewer, 2026-12-08)
- 내용: `eas.json`의 어떤 프로필에도 `env`나 `NODE_ENV`가 없다. production 프로필은 development와 같은 설치 환경이라 새 위험을 더하지 않는다. `patch-package`는 devDependencies에 그대로 둔다. 첫 빌드 로그에서 postinstall이 `patch-package`를 실행해 패치 줄을 찍는지 확인하면 끝난다
- EXPO_USE_PRECOMPILED_MODULES: `expo-modules-autolinking` 코드상 opt-in(기본 꺼짐)이다. EAS에 넣으면 패치 안 된 미리 컴파일된 expo-modules-jsi가 링크되어 Xcode 26.2 오류가 되살아난다. eas.json에 넣지 않는다
- 상태: 2026-12-08 해결 (EAS 빌드 334ffbf0 로그에서 postinstall과 패치 적용 확인). 등급 P1은 그대로 두고 상태만 해결로 바꿨다
- 참고: `patch-package`를 dependencies로 옮기는 권고는 아직 하지 않았다 (Gilbert 결정 대기, 동작 영향 없음)

### QA-039. 가운데점(`·`) 사용 (reviewer, 2026-12-08)
- 등급: P3
- 내용: 커밋 8a8c7da에 가운데점이 들어갔다. `.claude/harness/status.md`의 "배경과 옷" 자리, `modules/calendar-core/ios/Analyzer.swift` 주석의 같은 자리, `src/app/subject.tsx` 주석의 "얼굴과 반려동물" 자리에 쓰였다. 사용자 규칙은 글에 가운데점을 쓰지 않는 것이다
- 수정 방향: 쉼표나 "와/과"로 바꾼다. 동작 영향 없음
- 상태: 해결 (2026-12-08). 커밋이 추가한 3곳(`status.md` 1곳, `Analyzer.swift` 주석 1곳, `subject.tsx` 12행 주석)과 같은 파일의 `subject.tsx` 34행 주석을 고쳤다. 코드 동작은 그대로다
- 남은 것 (P3, 별도 결정): (1) `subject.tsx` 82행 진행률 표시 문구("사진첩에서 찾는 중" 뒤의 구분 문자)는 화면에 보이는 글이라 이번에 안 바꿨다. (2) 이번 커밋 밖의 옛 문서와 주석에도 남아 있다: `scenarios.md` 여러 행, `device-test.md` 174행, `templates.md` 97행, `README.md`, 목업 주석 2곳, `Analyzer.swift` 6, 7, 133행. 글에서 쓰지 않는다는 규칙이라 문서 정리 때 같이 바꾼다

### QA-040. 8a8c7da Swift 동시성 경고 미확인 (reviewer, 2026-12-08)
- 등급: P3
- 내용: `Subjects.Cluster`는 `final class`이고 Sendable이 아니다. 현재 `detect`, `save`는 같은 격리 안에서 쓰여 문제는 없어 보이지만, 로컬 Xcode에는 iOS SDK 빌드가 없어서 Swift 6 경고 여부를 확인하지 못했다. QA-022와 함께 EAS 로그에서 확인한다
- 상태: 남음 (EAS 로그 확인)

## 기기 판정 보류 항목 요약

Swift 빌드와 기기 판정은 Gilbert 몫이다. 아래는 코드 기준으로 판정할 수 없는 항목이다.
- QA-002: 해결 (12/8 EAS 빌드 전체 아카이브 성공, CalendarCore 컴파일은 2026-12-07 통과). 기기 판정 대상 아님
- QA-003: 백업 복원 기기에서 확인
- QA-001: StoreKit 로컬 파일(`storekit/Hanhae.storekit`) 구매, 복원, 재시작 확인 (RevenueCat 아님). 절차는 `docs/qa/device-test.md` 11절
- QA-020: 저장 공간 부족 상태의 구매 (재현 어려움, 코드 수정 뒤 확인)
- 시나리오 N-01 ~ N-09 전부: `docs/qa/scenarios.md` 10절 참고

### QA-041. 문의하기와 리뷰 요청 변경 리뷰 (reviewer, 2026-12-09, 결정 반영)
- 등급: P1 (1, 4번은 수정 완료, 2번은 결정으로 해결, 3번은 설명 정정)
- 1. 공유 실패 판정 (수정됨): `share()`가 공유 시트를 띄웠을 때만 `true`를 돌려주고, 아니면 실패 Alert로 간다. "다시 보내기"는 반환값을 쓰지 않는다
- 2. 리뷰 시점 (해결, 결정 12/9): PDF 공유 시트를 두 번째로 띄운 뒤 한 번만 리뷰 창을 연다. `expo-sharing`은 취소와 전송을 구분해 주지 않으므로, 시트를 연 횟수로 센다. 이 근사의 손실: 두 번 열고 모두 취소한 사람에게도 묻는다. 리뷰 창은 Apple이 1년에 최대 3번까지만 띄우고, 사용자가 닫을 수 있어서 이 손실은 감수한다
- 3. TestFlight 동작 (설명 정정, 12/9): 앞서 적은 "TestFlight에서 플래그가 소비된다"는 틀렸다. `expo-store-review`의 `isAvailableAsync`는 `!isRunningFromTestFlight()`를 돌려준다 (`node_modules/expo-store-review/ios/StoreReviewModule.swift`). 그래서 TestFlight 설치본에서는 리뷰 창이 뜨지 않고 `requested`도 세우지 않는다. 공유 횟수(`shares`)만 센다. 배포본(App Store)에서는 두 번째 공유 때 한 번 뜬다. EAS 개발 빌드는 `isRunningFromTestFlight`가 거짓이라 창이 뜰 수 있다. 판정 절차는 `docs/qa/device-test.md` 15-3절
- 4. 주소 라벨 (수정됨, 결정 12/9): Alert 버튼은 "주소 공유하기"다. 버튼은 `Share.share`를 호출하므로 클립보드 복사가 아니라 공유 시트를 연다
- 5. 리뷰 플래그 주석 (수정됨): `review.ts` 주석이 실제 동작(3번)과 맞는다
- 6. 사진 정보와 키 (확인): 메일 본문에는 앱 버전, 빌드 번호, iOS 버전, 기기 모델 이름만 들어간다. 제목과 본문 모두 `encodeURIComponent`로 인코딩한다. 처리방침 3절 설명과 일치한다 (12/9 curl 대조)
- 7. 가운데점 (수정됨): 사용자에게 보이는 문구의 가운데점을 쉼표, 콜론, 마침표로 바꿨다. 주석의 가운데점은 그대로 뒀다 (QA-039와 같은 기준). 화면 문구 기준 남은 가운데점은 0건
- 8. 처리방침과 코드 대조 (P3, 미수정): 처리방침 1절 "앱이 다루는 정보" 목록에 리뷰 요청 기록(`review.json`, 공유 횟수와 요청 여부)이 없다. 개인 정보는 아니지만 목록이 완전해야 하니 한 줄 추가를 권한다. 수정은 gh-pages 브랜치에서 한다. 나머지 대조 항목(백업 제외, 권한 하나, 외부 전송 없음, 분석 도구 없음, 문의 메일 내용)은 코드와 일치했다
- 9. 검사 (12/9): `npm run typecheck` 통과, `npx eslint .` 통과. `expo-doctor`는 처음 19/20이었고 실패 1건은 기존 버전 어긋남(expo ~58.1.2 대 58.1.1, expo-file-system, expo-router, react-native-screens 4.31 대 4.30.1)이었다. `npx expo install --fix`로 맞춘 뒤 20/20 통과. 새 패키지 `expo-device`, `expo-store-review`는 어긋남이 없었다. 해결 (12/9)
- 상태: 1, 2, 3, 4, 5, 6, 7, 9 해결 또는 확인. 8은 P3 미수정

## 리뷰 기록 (2026-12-11, 흐름 재설계 미커밋 변경)

대상: 주인공 층화 표본(F-10), 주인공별 사진 목록(F-11), 워터마크 제거(F-13, F-27), 흐름 순서(F-20), 사진 찾기 가드(F-24 a). 리뷰 메모는 `.claude/harness/roles/reviewer.md` 기준.
검사: `npm run typecheck` 통과, `npx eslint .` 통과, `swiftc -parse` 전체 통과. Swift 컴파일 오류는 이 맥에서 확인 불가라 EAS 로그로 본다.

### REV-1211-01. 혼합 선택에서 반려동물 사진의 P 점수가 0 (reviewer, 2026-12-11)
- 등급: P1 (적용됨, 2026-12-11)
- 내용: `Ranker.rank`에서 반려동물 맞춤은 `matched`(주인공 사진 집합, 보관용)에만 들어가고 점수 P는 얼굴 기준으로만 계산한다. 사람과 반려동물을 함께 고르면 반려동물 사진은 `hasSubject`가 참이 되어 ×0.3 감점은 면하지만 P는 0이다. 반려동물만 고른 `pet` 모드는 동물 상자 크기로 P를 준다. 같은 반려동물이 혼합 모드에서는 P를 받지 못해 구조적으로 불리하다.
- 의도 판단: 주인공 목록에 사람과 반려동물을 함께 두는 방향(확정 흐름)에는 맞다. 점수 쪽이 절반만 반영된 상태다.
- 제안: 혼합 블록에서 맞춘 반려동물마다 `p = max(p, min(1, sqrt(동물 상자 넓이) * 1.6))`로 `pet` 모드와 같은 식을 쓴다. 점수가 바뀌므로 Gilbert 또는 PM 확인 뒤 적용한다.
- 적용: 혼합 블록에서 맞춘 반려동물마다 `p = max(p, min(1, sqrt(동물 상자 넓이) * 1.6))`. `present`(함께 나온 사람 수)와 `isGroup`은 그대로다. 사용자 지시로 적용했다. 기기 확인은 `docs/qa/device-test.md` 16-4.
- 상태: 적용됨 (기기 확인 대기)

### REV-1211-02. 칩 전환으로 반려동물 선택이 남아 혼합 선택이 생긴다 (reviewer, 2026-12-11)
- 등급: P2
- 내용: `src/app/subject.tsx`의 `shown`은 `selected`에 있으면 종류와 상관없이 보여 준다. 반려동물을 고른 뒤 "아이"나 "가족 전체" 칩으로 바꾸면 반려동물 id가 그대로 `setSubject`로 넘어가 혼합 선택이 된다. F-22에서 종류 칩을 없애면 사라지는 문제다.
- 상태: 남음 (F-22에서 해소, 그 전까지는 기기에서 확인)

### REV-1211-03. 분석 실패 화면의 "직접 고르기" 이름 미변경 (reviewer, 2026-12-11)
- 등급: P2
- 내용: F-24 (b)가 빠져 있다. `src/app/analyzing.tsx` 실패 화면의 "직접 고르기"를 "사진 고르기 화면으로" 등으로 바꿔야 grid의 "직접 고르기"와 헷갈리지 않는다. (a) 가드는 반영됨.
- 상태: 남음

### REV-1211-04. `subjectId` 생략 시 Swift Record 기본값 처리 (reviewer, 2026-12-11)
- 등급: P2 (확인 필요)
- 내용: `ListQueryRecord.subjectId`는 기본값 `""`이고 JS 타입은 `subjectId?: string`이다. 현재 호출부(`month/[month].tsx`, `pick-subject.tsx`)는 키를 아예 넣지 않으므로 문제가 없다. F-29에서 `subjectId: undefined`를 넘기면 Expo Record 디코딩이 실패할 수 있으니 기기에서 확인한다.
- 상태: 남음 (F-29 기기 확인 때 함께)

### REV-1211-05. 주인공별 사진 목록은 마지막 추천 뒤에만 채워진다 (reviewer, 2026-12-11)
- 등급: P2 (F-29에서 처리)
- 내용: `listAssets`의 `subjectId`는 마지막 `rankMonths` 결과 기준이다. 추천을 아직 안 했거나 그 주인공이 없으면 빈 목록을 돌려준다. F-29 화면에 빈 상태 문구를 둔다.
- 상태: 남음

### REV-1211-06. 주인공별 사진 집합 메모리 (reviewer, 2026-12-11)
- 등급: P2 (측정 대기)
- 내용: `Ranker.lastSubjectMembers`는 주인공마다 `Set<String>`(사진 id)을 든다. 사진 30,000장, 주인공 5명이면 최대 15만 항목이다. 대략 수십 MB 안쪽으로 보이지만 추정일 뿐이다. T-23(사진 수 측정) 때 메모리를 함께 잰다.
- 상태: 남음 (T-23)

### REV-1211-07. 층화 표본에서 생성일 없는 사진 처리 (reviewer, 2026-12-11)
- 등급: P3
- 내용: `Subjects.stratifiedSample`은 `creationDate`가 없는 사진을 표본과 총수 양쪽에서 뺀다. 이전 `evenSample`은 포함했다. 촬영일이 없는 사진은 드물고 `rangeAssets`가 이미 날짜 범위로 거르므로 영향은 작다. 추정 사진 수가 그만큼 줄어든다는 점만 알아 둔다.
- 상태: 남음 (의도 확인)

### REV-1211-08. 검증 메모: 층화 표본 불변식 (reviewer, 2026-12-11)
- 내용: `stratifiedSample`의 물 채우기 로직을 PHAsset 없이 복제해 무작위 3,000개 조건으로 검사했다. 표본 수는 min(total, 전체)와 같고, 달별 표본은 그 달 사진 수를 넘지 않고, 중복 id가 없고, 가중치 합은 표본을 낸 달의 사진 수와 같다. 전체 달이 표본에 들면 가중치 합은 전체 사진 수와 같다. 위반 0건.
- 상태: 해결 (검증 완료)

## 정적 점검 (2026-12-11, 흐름 재설계 미커밋 변경, hanhae-qa)

검사 결과
- `npm run typecheck`: 통과 (종료 코드 0)
- `npx eslint .`: 통과 (종료 코드 0)
- `swiftc -parse`: `modules/calendar-core/ios/*.swift` 8개 전부 통과
- Swift 컴파일은 이 맥에서 못 한다. 특히 `Ranker.subjectAssetIds(for:)`(정적 메서드)와 `subjectAssetIds`(정적 프로퍼티) 공존, `stratifiedSample`의 `months[i...]` 슬라이스, `let (assets, monthIndex) = try self.rangeAssets(range)`(라벨 튜플 분해)는 문법상 문제가 없어 보이지만 EAS 빌드 로그에서 확인한다 (F-60)
- 흐름 경로 점검: index, range, subject, analyzing, grid 순서는 끊기지 않는다. `subject`에서 `analyzing`은 `replace`, `analyzing`의 뒤로 가기와 스와이프는 막혀 있다. QA-035 가드의 리다이렉트는 `replace('/subject')`라 스택이 깨지지 않는다. `pick-subject`는 `router.back()`으로 `subject`에 돌아오고 mount가 다시 일어나지 않으므로 후보 목록이 유지된다.
- RESUMABLE: 실제 목록은 `src/app/_layout.tsx` 10행에 있다(F-20 문서에는 `storage.ts`라고 적혀 있다, 문서 정정 필요). `['/grid', '/design', '/preview', '/export']`. 새 순서의 range, subject, analyzing은 목록에 없다. 즉 흐름 화면이 저장 경로로 남지 않는다. 대신 아래 QA-044가 생긴다.

### QA-043. 12달 화면에서 스와이프 뒤로 가면 기간 화면으로 돌아가 다시 분석할 수 있다 (2026-12-11, hanhae-qa)
- 등급: P2
- 위치: `src/app/_layout.tsx` `grid` 화면 옵션 (`headerBackVisible: false`만 있고 `gestureEnabled`는 기본 true)
- 내용: 12달 화면의 스택은 `[index, range, grid]`다(analyzing이 grid로 replace되므로). 스와이프로 뒤로 가면 기간 화면이 나온다. "다음"을 누르면 주인공을 다시 고르고 분석이 다시 돈다. `applyPicks`는 잠기지 않은 달만 덮어쓴다. 수동으로 바꾼 달이 잠기는지(`month/[month].tsx`에서 `locked`를 세우는지)는 확인하지 않았다. 잠기지 않았다면 수동 교체가 사라진다. 옛 흐름도 grid에서 subject로 돌아가는 같은 구조였으므로 이번 변경으로 새로 생긴 문제는 아니다.
- 재현: 12달 화면에서 왼쪽 가장자리를 오른쪽으로 쓸기 → 기간 화면 → "다음" → 주인공 "다음" → 12달 재생성. 수동으로 바꾼 달이 그대로인지 본다.
- 수정 방향: grid에 `gestureEnabled: false`를 주고, 기간과 주인공을 바꾸는 길은 F-30의 "기간과 주인공 바꾸기" 버튼(수동 고른 달이 있으면 손실 확인 Alert)으로 연다. 이 결정은 Gilbert 또는 hanhae-pm 확인 뒤.
- 기기 확인: `docs/qa/device-test.md` 16-6, 17-7 (기록만)
- 상태: 처리됨 (코드 반영 확인 2026-12-11, 기기 확인 대기). `_layout.tsx` grid에 `gestureEnabled: false`, `grid.tsx`에 "기간, 주인공 바꾸기" 버튼(확인 Alert 뒤 사진 범위 화면). 수동으로 잠근 달은 `applyPicks`가 건너뛴다

### QA-044. 이어서 만들기가 새 기간이나 주인공에 옛 추천 결과를 붙여 연다 (2026-12-11, hanhae-qa)
- 등급: P2
- 위치: `src/store/project.ts` 자동 저장 구독(편집마다 0.5초 후 `saveProject`), `src/lib/storage.ts` `saveSession`, `src/app/index.tsx` `resume`
- 내용: 기간 화면 "다음"(`setPhotoRange`)과 주인공 화면 "다음"(`setSubject`)은 프로젝트를 즉시 저장한다. `session.json`의 route는 마지막 RESUMABLE 화면(`/grid`)에 그대로 남는다. 분석 중이나 주인공 화면에서 앱을 강제 종료하고 "이어서 만들기"를 누르면, 새 기간과 새 주인공이 옛 추천 결과(picks)와 함께 12달 화면으로 열린다. 화면의 사진과 설정이 맞지 않는다. 이 경로는 스와이프 뒤로(QA-043)로 기간 화면에 갔을 때만 생긴다.
- 재현: 12달까지 만든 뒤 스와이프로 기간 화면 → 기간을 바꿔 "다음" → 분석 중 앱 강제 종료 → 앱 재실행 → "이어서 만들기" → 12달의 사진과 기간을 비교한다.
- 수정 방향 두 가지 중 택일: (1) 분석을 시작하는 `analyzing` 마운트 때 `session.json`의 route를 `/range`로 바꾸거나 지워서 옛 결과로 열리지 않게 한다. (2) picks에 기간과 주인공 키를 같이 저장하고 불일치하면 이어서 만들기를 막는다. (1)이 작다.
- 기기 확인: `docs/qa/device-test.md` 16-7, 17-8 (기록만)
- 상태: 처리됨 (코드 반영 확인 2026-12-11, 기기 확인 대기). `_layout.tsx` `RESUMABLE`에 `/range`, `/subject`, `/analyzing`을 넣었다. 강제 종료 뒤 이어서 만들기가 분석 화면이면 분석을 다시 돌고, 옛 picks로 12달이 열리지 않는다. (수정 방향 (1)을 이 방식으로 적용)

### QA-045. 시나리오 B-06과 기기 절차 TF-03이 옛 워터마크를 기대한다 (2026-12-11, hanhae-qa)
- 등급: P3
- 위치: `docs/qa/scenarios.md` B-06, `docs/qa/device-test.md` 12절 TF-03, 14절 주변 QA-028 참조
- 내용: 워터마크 제거(F-13, F-27)로 "또 한 살 미리보기" 대각선 글자가 없어졌다. B-06은 워터마크 문구를 기대하고, TF-03은 워터마크 잘림을 본다. 이 둘을 그대로 기기에서 보면 거짓 불합격이 난다. QA-028은 `docs/tasks.md`에서 이미 무효로 정했다.
- 처리: 빌드 10 이후 TF-03은 판정하지 않고 "무효 (워터마크 제거)"로 적는다. device-test 16-5에 이 내용을 넣었다. B-06 삭제는 F-50(hanhae-qa, 12/13)에서 한다.
- 상태: 열림 (F-50에서 처리)

## 리뷰 기록 (2026-12-11, 흐름 재설계 2차 미커밋 변경, reviewer)

A4 좌표 대조, B5 값, 결제 경로, 미리보기와 해상도 검사 판형, 온보딩, 이어서 만들기, grid 스와이프, 꾸미기와 생일, 월 칩을 봤다. typecheck, eslint, `swiftc -parse` 통과. P0는 없다.
- 결제 우회: export의 A4 경로는 `make('wall-a4')`에서 `isPro`가 아니면 반드시 `buy()`가 `'paid'`를 돌려준 뒤에만 `makePdf`로 간다. cancelled, pending, failed와 복원은 PDF로 이어지지 않는다. 재시도도 같은 가드를 거친다.
- A4 좌표: `SheetSpec.a4`와 기존 `MonthSpec`/Layout 상수 대조 결과 모두 같다. fbTitle 200 = 262 - 62, 경고 분기도 A4에서는 이전과 같은 결과다.
- B5 값: `templates.md` 14-2, 14-3, 14-5, 14-6, 14-8과 대조해 모두 일치한다.

직접 수정
- REV-1212-00 (P1, 수정함): `src/components/Intro.tsx` "다음" 버튼이 점과 버튼 라벨만 바꾸고 페이저를 넘기지 않았다. `scrollTo`를 호출하도록 고쳤다.

P2 (열림)
- REV-1212-01: `src/lib/storage.ts` `readPrefs`는 읽기 실패 시 `{}`를 돌려 소개가 다시 뜬다. 주석("읽지 못하면 봤다고 본다")과 반대다. 쓰기가 계속 실패하면 매 실행 소개가 뜬다.
- REV-1212-02 (12/16 처리: 이름 입력 추가, 생일과 기념일을 목록(월, 일 고르기)으로 바꿔 잘못된 입력이 store에 남을 경로를 없앰, 기기 확인 대기): `src/app/design.tsx`에 이름 입력이 없었다. F-26 요구이고 F-25의 `setSubjectName`도 아직 없다. 생일 입력란이 잘못된 값일 때 store에는 이전 생일이 남는다(경고만 뜬다).
- REV-1212-03: `src/lib/render.ts` `photoFrameMm`의 B5 칸 156x208, 156x117이 `PAGE_PRESETS.b5`의 `photoWidthMm`과 따로 적혀 있다. 한쪽만 바뀌면 어긋난다.
- REV-1212-04: `src/lib/flags.ts` 18행 주석("저장본의 A3·탁상형 값도 A4로 바꾼다")이 옛 동작이다. 지금은 B5로 바꾼다.
- REV-1212-05: `modules/calendar-core/ios/Renderer.swift` `drawPolaroid`의 안전 영역 `mmRect(5, 5, 200, 287)`이 A4 고정이다. 폴라로이드는 플래그가 꺼져 있어 지금은 안 탄다. v1.1에서 판형별로 바꿔야 한다.
- REV-1212-06: 이미 쓰던 사용자는 업데이트 뒤 소개를 한 번 더 본다. 의도인지 확인이 필요하다(기록만).
- REV-1212-07: `src/lib/purchase.ts` 캐시(`pro.json`)가 있으면 StoreKit 확인 전에 Pro로 보인다. 오프라인 허용으로 둔 설계이므로 기록만 한다.
- REV-1216-01: 되돌리기(`month/[month].tsx` restoreRecommended)가 이미 다른 달에 쓰는 사진을 다시 넣을 수 있다. grid의 borrow처럼 `used`를 피해야 한다. **처리됨 (12/16): 되돌리기는 다른 달이 쓰는 사진을 피하고, 남은 추천이 없으면 버튼을 숨김.**
- REV-1216-02: `pick-subject.tsx`에서 주인공을 등록했는데 이미 5명이 고른 상태면 카드만 추가되고 선택은 안 된다. 안내 문구가 없다. 등록 뒤 "5명이 다 골라져 있어요" 안내가 필요하다. **처리됨 (12/16): 등록 시 이미 5명이면 안내 Alert를 띄움.**
- REV-1216-03: `src/lib/anniversaries.ts` `anniversariesFromLegacy`가 기념일 30개로 자를 때 생일을 맨 뒤에 넣어, 옛 events가 30개 이상이면 생일이 조용히 사라진다. 생일을 맨 앞에 넣는다. **처리됨 (12/16): 생일을 목록 맨 앞에 넣어 30개 상한에서도 남김.**
- REV-1216-04: `src/components/Intro.tsx` 15행이 "직접 고른 달은 잠겨서"라고 말한다. 잠금 칩을 숨긴 취지와 어긋난다. 문구를 "직접 고른 달은 그대로 남아서"로 바꾼다. **처리됨 (12/16): Intro 문구를 "그대로 둬요" 표현으로 바꿈.**
- REV-1216-05: `src/app/subject.tsx` 이름 입력 흔적은 없어졌지만 `subject.name`은 꾸미기에서만 바뀐다. 기기에서 꾸미기 이름과 표지 제목 기본값 연동을 확인한다(QA).
- REV-1216-06 (P3): `renderPayload`가 `subject.info`(썸네일 경로)와 `anniversaries`를 Swift에 함께 보낸다. Swift는 무시하지만 payload를 줄이려면 `info`를 빼는 편이 낫다.

## 정적 점검 (2026-12-11, 흐름 재설계 2차 미커밋 변경, hanhae-qa)

검사 결과
- `npx tsc --noEmit`: 통과 (종료 코드 0)
- `npx eslint .`: 통과 (종료 코드 0)
- `swiftc -parse`: `modules/calendar-core/ios/*.swift` 8개 전부 통과. 컴파일은 EAS 로그에서 확인 (F-60)
- JS와 Swift 계약: `renderPdf(projectJson, page, jobId)`, `renderPreview(projectJson, pageIndex)`, `listAssets`의 Record 필드가 `CalendarCore.types.ts`와 맞는다. `renderPreview`에서 워터마크 인자는 양쪽 모두 없다
- 워터마크: `src/`와 `modules/calendar-core/src`에 워터마크 문구와 인자가 남지 않았다 (F-13, F-27)

결제 경로 (정적)
- PDF를 만드는 호출은 `src/app/export.tsx`의 `makePdf` 한 곳뿐이다. `make('wall-a4')`는 `isPro`가 아니면 `buy()`가 `'paid'`를 돌려준 뒤에만 `makePdf`로 간다. `cancelled`, `pending`, `failed`는 PDF로 가지 않는다.
- `buy()`는 `'paid'`일 때만 상태를 `pro`로 올린다. 캐시 저장 실패는 결제 결과를 바꾸지 않는다(기존 설계).
- 무료 B5는 `make('b5')`로 결제를 거치지 않는다. 판형은 `printTarget(isPro)`로 정해지고 프로젝트의 `page` 값은 판형 선택에 쓰지 않는다.
- 결제 버튼은 `checking` 상태에서 비활성화된다. A4 버튼은 `empty`(사진 없는 달)일 때 비활성화된다.

흐름 이동 (정적)
- 순서: index → range → subject → analyzing(replace) → grid(replace). `analyzing`과 `grid`는 스와이프 뒤로가 꺼져 있다(`gestureEnabled: false`). 기간과 주인공은 grid의 "기간, 주인공 바꾸기"로 연다.
- 분석 실패의 "추천 없이 직접 고르기"는 `applyPicks([])`로 잠기지 않은 달을 비우고 grid로 간다. `applyPicks`는 `locked`인 달을 건너뛴다. REV-1211-03의 버튼 이름은 "추천 없이 직접 고르기"로 이미 바뀌어 있다. 기기 확인 전이라 그 기록은 그대로 둔다.
- 이어서 만들기: `RESUMABLE`에 `/range`, `/subject`, `/analyzing`이 들어가 있어 `session.json`의 route가 흐름 화면을 가리킨다. `RESUME_STACK`은 `/analyzing`이면 분석부터 다시 돈다.
- 꾸미기: 미리보기 → 꾸미기(modal) → "꾸미기 마치기"(back) → 미리보기. 생일은 `setBirthday`로 store에 들어간다.

새 이슈
### QA-046. 소개 세 번째 장의 가격 문구가 고정 글자다 (2026-12-11, hanhae-qa)
- 등급: P3
- 위치: `src/components/Intro.tsx` 세 번째 장 `price` ("B5 PDF는 무료, 벽걸이 A4 고화질은 ₩9,900 한 번")
- 내용: 소개 가격은 고정 글자다. 내보내기 화면은 스토어 가격(`usePro.price`)을 쓰고 못 받으면 `PRICE_FALLBACK`(₩9,900)을 쓴다. 스토어 가격을 바꾸면 소개와 내보내기 버튼 가격이 어긋난다. 현재 값은 확정 가격과 같다.
- 수정 방향: 가격을 바꿀 때 `Intro.tsx`와 `export.tsx`의 `PRICE_FALLBACK`을 같이 고치거나, 소개도 `usePro.price`를 쓰게 한다. 가격 변경 체크리스트에 넣는다.
- 상태: 열림 (출시 전 정리 권장, 동작 영향 없음)

검사 밖 메모 (이번 점검에서 판정하지 않음)
- 실제 PDF 쪽 크기: 무료 B5 188 x 263mm, Pro A4 216 x 303mm (재단 여백 포함). `device-test.md` 17-2, 17-3에서 기기 확인한다.
- REV-1211-03 (분석 실패 화면 이름)은 코드상 반영됨. 기기 확인 뒤 상태를 정한다.
- 기기 판정은 `docs/qa/device-test.md` 16절과 17절 (Gilbert 몫)

## 정적 점검 (2026-12-16, 빌드 10 기기 피드백 구현과 REV-1216 수정, hanhae-qa)
검사: `npm run typecheck` 통과, `npx eslint .` 통과. 시나리오 정적 점검: 신규 프로젝트, 옛 저장본 이어서 만들기(migrate), 5명 상한 경로(toggle, setCandidates, beginSearch, addRegistered, setSubject, 저장본 로드), 되돌리기 경계(다른 달 사진 회피, 추천 없음), 기념일 경계(30개, 2/29, 같은 날 합침, 이름 12자), 렌더 payload(events, anniversaries, holidays). 실제 흐름 판정은 기기에서 한다 (`docs/qa/device-test.md` 18절).

P0: 없음.

직접 수정 (P1)
- QA-047 (P1, 처리됨 12/16): 직접 등록한 주인공이 사라진다. `src/store/subjects.ts` `setCandidates`가 자동 찾기 결과로 후보를 통째로 바꾸고 고른 목록을 그 안에서만 남겨서, (a) 자동 찾기가 끝나기 전에 "직접 추가"로 등록하면 찾기가 끝날 때 등록분이 빠지고, (b) 주인공 화면을 다시 열 때마다(`beginSearch`) 등록한 사람이 선택에서 조용히 빠졌다. 등록분을 `registered`로 따로 들고 후보와 합치도록 고쳤다. 48768aa(주인공 단순화)에서 생긴 회귀다. 기기 확인: `device-test.md` 18-2.
- QA-048 (P1, 처리됨 12/16): 저장본 주인공이 5명을 넘을 수 있다. 예전 빌드는 상한 없이 고를 수 있었고, 이어서 만들기는 주인공 화면을 거치지 않고 그리드로 가서 `store/project.ts` `load`를 그대로 탄다. 그러면 6명 이상으로 셈과 칩이 돌아간다. `src/lib/storage.ts` `migrate`에서 `ids`를 5명으로 자르고 `info`도 맞춘다.

P2 (열림, 기기 확인 뒤 판단)
- QA-049: 예전 저장본의 기념일과 생일 이름이 12자를 넘을 수 있다. `anniversariesFromLegacy`는 이름 길이를 자르지 않는다. "{이름} 생일"은 이름이 10자 넘으면 13자 이상이다. 인쇄 칸에서 넘치는지 Swift 쪽 줄 처리를 함께 봐야 한다.
- QA-050: 앱을 강제 종료한 뒤 "사진 고르는 중"(`/analyzing`)으로 이어 열면 주인공 선택이 지워진다. 찾은 후보 목록이 메모리에만 있어서 `analyzing.tsx`가 ids를 알 수 없다고 보고 주인공 화면으로 보낸다. 주인공을 다시 고르는 것은 안전하지만 기기에서 불편하게 느껴질 수 있다. 17-8 절차와 함께 본다. **처리됨 (12/16): 강제 종료 뒤 이어 열면 저장된 주인공 선택을 지우지 않고 주인공 화면에서 되살림.**
- QA-051: 자동 찾기가 끝나기 전에 "다음"을 누르면 `chosen`이 빈 채로 `setSubject(family, [])`가 돼서 앞서 고른 주인공이 지워진다. 로딩 중에는 "다음"을 막거나 기존 ids를 유지하는 편이 맞다. **처리됨 (12/16): 찾는 중에는 '다음'을 막음(찾는 중 표시), 앞서 고른 주인공이 지워지지 않음.**
- QA-052: 예전 기념일이 30개를 넘으면 `anniversariesFromLegacy`가 말없이 자른다(생일은 맨 앞이라 남는다, REV-1216-03). 사용자에게는 알리지 않는다. 옛 저장본은 드물어서 기록만 한다. **처리됨 (12/16): 예전 기념일은 자르지 않고 모두 유지(30개 넘으면 새로 추가만 막힘).**

P3 (기록만)
- QA-053: 등록한 주인공(`registered`)은 앱을 켜 있는 동안 모든 달력에 남는다. 새 달력을 만들어도 옛 등록분이 후보에 보일 수 있다. 앱을 끄면 사라지고, 그때는 저장본 ids가 분석 화면에서 주인공 화면으로 보내져 정리된다. 같은 기기 안이라 노출 문제는 없다.
- REV-1216-05 (QA, 기록): 꾸미기 이름을 바꾸면 표지 제목 기본값도 따라간다. 표지 제목을 직접 고친 뒤에는 따라가지 않는다. 기기 확인 대상이다 (18-7).
- REV-1216-06 (P3, 열림): `renderPayload`가 `subject.info`(썸네일 경로)를 Swift에 보낸다. 기능 영향은 없다.
- REV-1216-07 (P1, 처리됨 12/16 리뷰): `subject.tsx` 찾기 effect의 정리(cleanup)가 옛 작업을 취소하면 CANCELLED 거절이 `setCandidates([])`를 불러 `loaded`를 켜고 고른 주인공을 지웠다. 새 찾기 중에 옛 결과가 늦게 와도 같았다(QA-051 재발 경로). 취소 오류는 무시하고 `alive` 가드로 옛 결과를 버리게 고쳤다.
- REV-1216-08 (P2, 처리됨 12/16): 찾기가 끝나지 않으면(네이티브 무응답) '다음'과 '찾는 중…'이 계속 막힌다. 제한 시간이나 '다시 찾기' 버튼이 없다. Swift `detectSubjects`가 무응답할 수 있는지 확인 필요. **처리: 찾기가 20초 넘게 답이 없으면 '다시 찾기'와 '건너뛰기'를 보여 줌. 건너뛰면 고른 주인공은 남고 '다음'이 켜짐.**
- REV-1216-09 (P2, 처리됨 12/16): `storage.ts` `capSubject`가 6명째 이후 주인공을 말없이 자른다. QA-052에서 기념일을 말없이 자르지 않게 바꾼 기준과 맞지 않는다. 자른 뒤 `subject.mode`도 다시 계산하지 않는다. **처리: 저장본 주인공이 5명을 넘으면 앞의 5명만 남기고 모드를 modeFor로 다시 계산함. 주인공 화면에 뺀 사실을 한 번 알림.**
- REV-1216-10 (P3, 열림): `subject.tsx`의 `failed` 상태는 찾기를 다시 시작해도 초기화되지 않는다. effect 안 setState는 린트(set-state-in-effect)에 걸려 이번에는 넣지 않았다. 키를 바꾸거나 찾기 함수로 빼서 처리한다.
- REV-1216-11 (P3, 처리됨 12/16): 꾸미기 안내는 "30개까지 넣을 수 있어요"인데, 예전 저장본은 30개를 넘게 유지된다(QA-052). 안내 문구와 넘친 상태의 표시를 다듬는다. 렌더는 Swift에 상한이 없어 모든 기념일이 나간다. **처리: 기념일이 30개를 넘는 저장본은 넘었다는 안내로, 30개 이하는 '더 넣으려면 하나를 지워 주세요'로 문구를 나눔.**

## 정적 점검 (2026-12-16 2차, REV-1216-07 ~ 11 수정 커밋 8dc6ea9, fc0f200, b2886df, hanhae-qa)
검사: `npm run typecheck` 통과, `npx eslint .` 통과. 시나리오 정적 점검: 찾기 성공, 0명, 실패, 무응답(20초 뒤 다시 찾기와 건너뛰기), 취소 오류 무시, 직접 등록 유지, 강제 종료 뒤 이어 열기(analyzing 재진입), 옛 저장본(5명 상한, 기념일 30개 초과). 실제 흐름 판정은 기기 18-9와 17-8에서 한다.

P0: 없음.

직접 수정 (P1)
- QA-054 (P1, 처리됨 12/16 2차): 찾기를 건너뛰면 '다음'이 고른 주인공을 지운다. `skipSearch`는 후보를 등록분만 남기는데, `analyzing.tsx`는 고른 id가 후보에 없으면 빈 목록으로 바꾸고 주인공 화면으로 되돌린다. 커밋 b2886df의 "건너뛰면 고른 주인공은 남는다" 주장과 달랐다. `subjects.ts`에 `skipped` 플래그를 두고, 건너뛴 경우에는 후보 대조를 건너뛰어 고른 주인공을 그대로 분석한다. 트레이드오프: 기간을 바꾼 뒤 건너뛰면 옛 기간의 id가 분석에 들어갈 수 있다(QA-035 가드가 빠진다). 이 id는 기간에 사진이 없으면 셈에서 빠지는지 기기 18-9 4번에서 본다.

P2, P3 (열림)
- REV-1216-12 (P3, 열림): 저장본 주인공 축소 안내(`trimmed`)는 주인공 화면을 열 때마다 '다음'을 누를 때까지 뜬다. `types/project.ts` 주석은 "한 번 알리고"라고 적었는데 실제와 다르다. 고른 뒤에만 사라지는 쪽이 의도에 맞는지 Gilbert가 정하고 주석이나 동작을 맞춘다. 기기 18-3 4번.
- REV-1216-13 (P3, 열림): 건너뛰기를 누르면 실패가 아니어도 "후보가 없어요" 문구가 뜬다. 문구를 "건너뛰었어요"로 나눌지는 기기 보고 판단한다.
- REV-1216-10 (P3, 열림, 2차에서도 그대로): `failed`가 다시 찾기 때 초기화되지 않는다.

확인 기록 (정적, 문제 없음)
- 찾기 0명: `sorted`가 비면 안내 문구가 뜨고 '다음'이 켜진다. `modeFor([])`는 family로 떨어진다.
- 찾기 실패: catch에서 `failed`와 `loaded`를 켠다. '다음'이 켜진다.
- 취소 오류(CANCELLED): alive 가드로 무시한다. 옛 찾기의 늦은 결과도 버린다.
- 다시 찾기: attempt 증가로 effect가 새로 돈다. 옛 타이머와 작업은 cleanup에서 정리된다.
- 직접 등록 유지: `registered`에 남는다. 찾기 재시작에도 등록분은 후보에 합쳐진다.
- 강제 종료 뒤 이어 열기: 후보가 없고 `loaded`가 false면 analyzing이 주인공 화면으로 보내고, 저장된 선택을 `beginSearch`가 되살린다.
- 옛 저장본: `capSubject`가 5명을 자르고 mode를 다시 계산한다. 기념일은 자르지 않는다.

## 리뷰 기록 (2026-12-18, 주인공 단계 개편 A안 0a99d84, reviewer)

- P1 (처리됨 12/18): 찾는 중(`subject-search`)에서 20초 전까지 뒤로 나갈 길이 없었다(헤더 뒤로와 스와이프 막음). 헤더 뒤로와 스와이프를 열었다. 화면을 떠나면 effect 정리가 찾기를 취소한다.
- P1 (처리됨 12/18): 찾기가 실패하면 `setCandidates([])`가 고른 주인공을 지웠다. 건너뛰기와 같게 `skipSearch()`로 바꿔 고른 주인공을 남긴다. 빈 결과(찾았으나 0명)는 기간이 바뀌었을 수 있어 여전히 지운다(QA-035).
- P1 (처리됨 12/18): 그리드 '다시 추천'이 주인공 0명으로 `rankMonths`를 불렀다. 0명이면 찾는 중으로 보낸다.
- P1 (처리됨 12/18): 주인공 0명인 저장본을 그리드, 미리보기, 꾸미기, 내보내기로 이어 열면 분석 없이 그 화면으로 갔다. 0명이면 기간과 찾는 중부터 다시 돈다(`index.tsx`).
- P1 (처리됨 12/18): 건너뛰기나 실패로 고른 주인공이 후보에 없으면 고르기 화면에 카드가 없어 보이지 않았고 뺄 수도 없는데 '명으로 계속'은 켜졌다. 저장본 얼굴(`project.subject.info`)로 카드를 보여 준다. 캡션은 "이전에 고른 사람".
- P3 (처리됨 12/18): 이미 고른 사람을 다시 등록해도 상한 안내가 떴다. 고른 사람이면 안내하지 않는다.
- P2 (기기 확인 필요): 찾는 중은 앱이 백그라운드로 가도 찾기를 멈추거나 다시 시작하지 않는다(`analyzing`과 다름). 돌아왔을 때 멈춰 보이면 20초 뒤 건너뛰기만 뜬다. 기기 18-9에 추가.
- P2 (트레이드오프, QA-054 연장): 기간을 바꾼 뒤 건너뛰거나 실패하면 옛 기간의 주인공 id가 분석에 들어갈 수 있다(QA-035 가드가 빠짐). 기기 18-9 4번에서 확인.
- P3: 찾기 실패는 고른 주인공을 남기고 빈 결과는 지운다. 기준이 다르니 의도를 코드 주석에 남겼다.
- P3 (이번 커밋 밖): `src/components/CropEditor.tsx` 43행 주석에 가운데점(`·`)이 있다. 프로젝트 글 규칙 위반이라 다음 정리 때 고친다.
- 확인함, 문제 없음: 주인공 0명으로 `analyzing`에 닿는 길은 `analyzing` 가드(ids 0, `!loaded`, QA-035)가 모두 막는다. '명으로 계속'과 확인 화면 `start`는 1명 이상일 때만 열린다. 딥링크 `/subject`, `/subject-confirm`, `/analyzing`은 찾는 중으로 보낸다. 직접 알려 주기 등록은 `addRegistered`가 5명 상한을 지킨다(QA-047 등록분 유지). QA-050, REV-1216-07(취소 오류는 무시), QA-054(`skipped`)가 유지된다.

## 정적 점검 (2026-12-18, 주인공 단계 개편 A안과 리뷰 P1 뒤, hanhae-qa)

범위: 커밋 0a99d84, 91d7c73, 136353d와 같은 날 수정 커밋 18feda7. 검사: `npx tsc --noEmit` 종료 0, `npx eslint .` 종료 0. 시나리오는 `docs/qa/scenarios.md` 12절 W-01 ~ W-16으로 정했고, 기기 절차는 `docs/qa/device-test.md` 18절을 새 흐름으로 고쳐 썼다.

- QA-055 (P1, 처리됨 12/18, 커밋 18feda7): 자동 찾기는 얼굴 id를 호출마다 새로 만든다(`Subjects.swift` save의 UUID). 게다가 다시 찾기 전에 자동 후보를 지운다(`deleteUnpinnedSubjects`). 그래서 기간을 그대로 두고 다시 찾거나 뒤로 갔다가 "다음"을 누르면 고른 사람이 전부 목록에서 빠졌다. `subject-search.tsx`의 "고른 것은 되살린다" 주석과 달랐다. 처리: 같은 기간이고 방금 찾아 한 명 이상 나왔으면 다시 찾지 않고 목록을 그대로 쓴다(`searchKey`, `reuseSearch`). 새로 찾기를 시작하면 `searchKey`를 비운다. 빠진 주인공 수를 고르기 화면에 알린다(`lost`). 기기 18-5로 확인.
- QA-056 (P2, 열림): 앱을 끄고 이어 열면 저장된 주인공 선택은 복원되지 않는다. 새 찾기가 얼굴 id를 새로 만들고, 아직 분석 전이면 native가 이전 자동 후보를 지웠기 때문이다. 지금은 "앞서 고른 N명은 ... 뺐어요" 안내로 알린다. QA-050의 "선택을 되살림" 약속은 이 빌드에서 깨졌다. 완전한 복원은 Swift 변경이 필요하다. 고른 시점에 pin하고 detect가 고정된 주인공을 함께 돌려주는 방식이다. 이 맥에서는 Swift를 컴파일할 수 없으니 `hanhae-swift`가 EAS 빌드에서 확인해야 한다. 기기 18-6으로 확인.
- QA-054 연장 (P2, 열림, 기존 트레이드오프): 기간을 바꾼 뒤 찾기를 건너뛰면 옛 기간의 주인공 id가 분석에 들어갈 수 있다(QA-035 가드가 빠짐). 그 id가 native에서 사라졌으면 분석은 주인공 없이 돈다. 12달에 "주인공 없음"이 보이는지 기기 18-3과 18-5로 확인한다. 기간을 바꾸면 고른 주인공을 비우는 쪽이 더 안전하다. Gilbert 결정이 필요하다.
- QA-057 (P2, 열림, 12/18 리뷰 P2 그대로): 찾는 중에 앱을 백그라운드로 보내도 찾기를 멈추거나 다시 시작하지 않는다(`analyzing.tsx`와 다르다). 돌아왔을 때 멈춰 보이면 20초 뒤 건너뛰기로만 빠져나간다. 기기 18-13으로 확인.
- QA-058 (P3, 열림): 찾는 중에서 직접 알려 주기로 가면 단계 막대가 "고르기"(2단계)로 켜진다. 실제 위치는 찾기 뒤이므로 "찾기"가 맞다. 고치기는 쉽지만 기기 확인 뒤에 한다.
- QA-059 (P3, 열림): 같은 앱 실행 안에서 다른 달력을 이어서 열 때 주인공 스토어(`skipped`, `loaded`, `candidates`)가 이전 달력 값을 가질 수 있다. 분석 화면 가드가 대부분 막지만 `skipped`가 남아 있으면 QA-035 가드를 건너뛴다. 이어 열기 때 스토어를 비우면 막힌다. 실제 흐름에서는 드물다.
- 기존 P3 (열림): `src/components/CropEditor.tsx` 43행 주석의 가운데점(`·`). 12/18 리뷰 기록에 적은 그대로다. 다음 정리 때 고친다.

확인함, 문제 없음 (정적 시나리오, `docs/qa/scenarios.md` 12절): 찾기 성공과 0명과 실패와 건너뛰기가 각각 고르기나 직접 알려 주기로 간다. 찾는 중의 뒤로 가기는 찾기를 취소하고 늦은 결과를 무시한다(QA-051, REV-1216-07 유지). 확인에서 다시 고르기는 선택을 지우지 않는다. 주인공 0명으로 분석과 12달 다시 추천에 닿는 길은 가드가 막는다. 5명 상한은 토글, 직접 등록, 저장본 자르기 세 곳에서 지킨다. 뒤로 가기는 기간에서 index, 찾는 중에서 기간, 고르기에서 기간이나 찾는 중 대체, 확인에서 고르기, 직접 알려 주기에서 고르기나 기간으로 맞다. 분석과 12달은 뒤로 가기를 막는다(설계).

## 네이티브 리뷰 (2026-12-18, QA-055, QA-056 native 해결 변경, 미커밋 상태)

범위: `modules/calendar-core/ios/{AnalysisStore,CalendarCoreModule,Subjects}.swift`, `src/app/subject-search.tsx`, `src/app/subject.tsx`, `src/store/subjects.ts`와의 계약. 검사: `swiftc -parse` 통과, `npx tsc --noEmit` 종료 0, `npx eslint .` 종료 0. 컴파일은 이 맥에서 못 해서 EAS 빌드 로그에서 확인해야 한다.

- REV-1218-01 (P1, 처리됨): 옛 버전이 주인공 썸네일을 Caches/CalendarCore/subjects에 뒀다. 새 코드는 Application Support만 보므로 옛 경로를 가진 주인공은 파일이 있어도 다음 찾기에서 `leftovers`와 `cachedSearch`가 옛 경로를 그대로 쓰거나 버렸다. 처리: `AnalysisStore.migrateThumbPaths()`가 열 때 옛 파일을 새 폴더로 옮기고 경로를 고친다. 옛 파일이 없으면 경로만 바꿔 다음 찾기에서 다시 만든다.
- REV-1218-02 (P1, 처리됨 12/19, Gilbert 결정): Caches 정리로 썸네일이 사라진 고른 주인공이 다음 찾기에서 같은 얼굴로 안 맞으면 `leftovers`가 파일 없음 조건으로 뺀다. 고르기 화면은 저장본 썸네일 경로로 빈 칸을 보여 주므로 선택 수는 맞지만 사진이 안 나온다. 파일이 없는 고른 주인공은 이번 묶음 얼굴로 되살리는 쪽이 낫다. Gilbert 결정 필요.
  - 12/19 결정(Gilbert): 썸네일 없는 고른 주인공은 빼지 않고 실루엣으로 남긴다. `leftovers`는 파일 유무를 보지 않는다. `Thumb`가 실루엣을 보여 준다. 기기 18-16으로 확인.
- REV-1218-03 (P1 -> P2 12/19, EAS 로그 확인 대기): `start` 작업 클로저의 self 캡처와 `previous` var 캡처. 12/19에 `previous`를 `let waitFor`로 옮겨 var 캡처를 없앴다. `modules/calendar-core/ios/CalendarCore.podspec`이 `swift_version '5.9'`라 Swift 5 모드다. 그래서 `@Sendable` 클로저의 self 캡처는 오류가 아니라 경고(또는 무경고)다. 빌드 11 EAS 로그에서 오류 0을 확인한다. 오류가 나면 SubjectJobs 작업 클로저에 필요한 값만 넘기도록 줄인다.
- REV-1218-04 (P2, 열림): 합류 호출이 `cancel`을 부르면 공유 작업 전체가 취소된다(`resolve`). 화면이 떠날 때 `end(true)`가 찾기를 멈추면 원래 호출자도 CANCELLED를 받는다. 지금 구조에서는 같은 화면만 찾기를 부르므로 실제 영향은 작다.
- REV-1218-05 (P2, 열림): `subject-search.tsx`의 `.catch`는 CANCELLED를 조용히 무시한다. 다른 원인으로 취소되면 찾는 중 화면이 멈춘 채 남는다(20초 뒤 건너뛰기로만 나간다).
- REV-1218-06 (P2, 처리됨 12/19): 자동 후보 썸네일을 다시 만들었는데 세 장 모두 실패하면 경로가 없는 파일을 가리킨다. `cachedSearch`가 그 캐시를 매번 버려서 같은 기간을 다시 찾을 때마다 전체 분석을 한다. 성능 문제다. 처리: `cachedSearch`의 파일 검사를 뺐다. 주인공 기록(id)만 본다. 파일이 없으면 실루엣이다.
- REV-1218-07 (P3, 열림): `subject-search.tsx`에서 `currentSubjectJob`이 답하기 전에 온 진행률 이벤트는 `activeId`가 없어 버린다. 막대가 잠깐 0에 머문다.
- QA-056 상태: 처리됨, 기기 확인 대기 (12/19). 고른 시점에 `pinSubjects`로 고정하고 찾기 때 고정된 주인공을 `keep`으로 돌려준다. 자세한 내용은 아래 "12/19 네이티브 리뷰 처리" 절.

## 12/19 네이티브 리뷰 처리 (빌드 11 대상, 커밋 전)

범위: 12/18 미커밋 변경 전체와 12/19 수정. 검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse`로 `modules/calendar-core/ios/*.swift` 전부 통과. Swift 실제 컴파일은 이 맥에서 rsync 권한 문제로 못 한다. 빌드 11의 EAS 로그에서 확인한다.

- QA-055 (P1, 처리됨, 기기 확인 대기): 같은 기간 다시 찾기에서 고른 사람이 전부 빠지던 문제. JS 쪽 `searchKey`(다시 찾지 않음)와 native 쪽 id 재사용(벡터 거리), 기간별 후보 캐시가 함께 들어갔다. 기기 18-5 1, 2번.
- QA-056 (P2, 처리됨, 기기 확인 대기): 앱을 껐다 켠 뒤 고른 주인공 복원. 고른 시점에 `pinSubjects`로 고정하고, 찾기 때 고정된 주인공을 `keep`으로 넘겨 결과 끝에 붙인다. 복원이 되면 "뺐어요" 안내가 없어야 한다. 기기 18-6 3번.
- QA-060 (P1, 처리됨 12/19, 기기 확인 대기): 기간을 바꾸면 옛 기간에서 고른 사람이 그대로 남던 회귀. 12/18 native `keep` 도입 때 생겼다. 그래서 QA-035 가드와 "뺐어요" 안내(W-11)가 뜨지 않았다. 처리: 확인 화면이 고른 기간을 `subject.period`에 저장하고, 찾기는 기간이 같을 때만 `keep`으로 넘긴다. 저장본에 기간이 없으면(예전 저장본) 같은 기간으로 본다. 다른 기간이면 옛 id는 새 목록에 없어 고르기에서 빠지고 안내가 뜬다. 기기 18-5 3번.
- QA-061 (P1, 처리됨 12/19, 기기 확인 대기): 업데이트 뒤 기존 주인공 얼굴이 12달 월별 칩에서 실루엣으로 보이던 문제. 프로젝트에 저장된 썸네일 주소가 옛 Caches 경로라서다. 처리: `Thumb`가 옛 주소를 Application Support 주소로 바꿔 읽고(`currentThumbUri`), 모듈이 올라올 때(`OnCreate`) 분석 저장소를 열어 파일 이전이 JS보다 먼저 돌게 했다. 기기 18-14.
- REV-1218-01 (P1, 처리됨): 옛 경로 이전. 위 QA-061과 같이 기기 18-14로 확인.
- REV-1218-02 (P1, 처리됨, Gilbert 결정): 썸네일 없는 고른 주인공은 빼지 않고 실루엣으로 남긴다. 기기 18-16.
- REV-1218-03 (P2, EAS 로그 확인 대기): 위에 기록. 빌드 11 로그에 오류가 없으면 닫는다.
- REV-1218-06 (P2, 처리됨): `cachedSearch`의 썸네일 파일 검사를 뺐다. 캐시 결과의 썸네일 경로와 장수는 지금 기록에서 읽는다(이전 뒤 경로가 바뀌었어도 맞다).
- QA-062 (P2, 열림, 시간 기록 뒤 판단):  기간별 캐시가 사실상 바로 전 찾기에서만 맞는다. `pruneUnpinnedSubjects`가 새 찾기마다 `period_cache`를 지우고 옛 기간의 자동 후보 id도 지운다. 그래서 다른 기간으로 바꿨다가 돌아오면 캐시를 못 쓰고 전체 분석을 다시 한다(수만 장이면 수십 초). 앱을 껐다 켠 같은 기간 재찾기는 캐시로 빠르다. 고치려면 자동 후보를 기간 사이에 남기는 구조가 필요하다(prune 정책과 id 수명). 기능은 맞고 성능만 나쁘다. hanhae-swift와 Gilbert가 판단한다. 기기 18-17로 시간만 잰다. Gilbert 결정 (12/19): 지금 손대지 않는다. 기기 18-17에서 걸린 시간을 보고 정한다.
- QA-054 연장 (P2, Gilbert 결정: 유지, 닫힘, 범위 줄어듦): 기간을 바꾼 뒤 찾기를 "건너뛰기"로 끝내면 옛 기간 id가 고르기에 남는다. 건너뛰기는 고른 주인공을 남긴다는 설계라서다. 완료된 찾기 경로는 QA-060으로 막혔다. Gilbert 결정 (12/19): 유지. 기간을 바꾸고 건너뛰어도 고른 주인공은 비우지 않는다. 코드 변경 없음, 닫힘. 기기 18-18은 기록만.
- QA-057 (P2, 열림, 변화 없음): 찾는 중 백그라운드. 기기 18-13.
- REV-1218-04, 05, 07 (P2, P2, P3, 열림, 변화 없음).

Gilbert 결정 (12/19) 반영:
1. QA-054 연장: 유지, 닫힘.
2. 고정 주인공 정리: 달력을 지우면 그 달력이 고른 주인공(`pinned`)을 지운다. 다른 저장 달력이 같은 id를 쓰면 남긴다. 구현은 아래 "12/19 고정 주인공 정리" 절.
3. QA-062: 기기 18-17 시간을 보고 정한다. 지금은 손대지 않는다.

## 12/19 고정 주인공 정리 (Gilbert 결정 2, 커밋 전, hanhae-swift와 hanhae-app)

- 결정 1 (QA-054 연장): 유지, 닫힘. 기간을 바꾸고 건너뛰어도 고른 주인공은 비우지 않는다. 코드 변경 없음. 기기 18-18은 기록만.
- 결정 2 (고정 주인공 정리): 달력을 지우면 그 달력이 고른 주인공을 지운다. 다른 저장 달력이 같은 id를 쓰면 남긴다. 구현:
  - native `releaseSubjects(ids)` (`CalendarCoreModule.swift`, `AnalysisStore.release(ids:)`): 주인공 기록을 지우고 썸네일 파일을 지운다. 지운 id를 담은 `period_cache` 줄만 지운다. 다른 기간 캐시는 남긴다. 이미 있는 함수로는 안 되어 새로 만들었다 (`pinSubjects`는 고정만 하고 지우지 못함).
  - JS 계약: `CalendarCoreModule.ts`에 `releaseSubjects(ids: string[]): Promise<void>` 추가. `CalendarCore.types.ts`는 타입만 있어 바꾸지 않았다.
  - 앱: `src/lib/storage.ts` `deleteCalendar(projectId)`. 달력 파일 두 개를 지우고, 지운 달력의 `subject.ids`에서 다른 저장 달력이 쓰는 id를 뺀 나머지만 `releaseSubjects`로 넘긴다. 다른 저장본을 하나라도 못 읽으면 주인공 정리를 건너뛴다(안전 쪽). native 실패는 삭제 성공으로 둔다.
  - 빠진 것: 앱에 달력 삭제 화면이 없다. 홈의 "새 달력 만들기"(`reset`)는 현재 달력을 메모리에서만 바꾸고 옛 파일을 지우지 않는다. 그래서 `deleteCalendar`는 아직 호출하는 곳이 없다. 삭제 화면을 만들지, '새 달력 만들기'를 삭제로 볼지 Gilbert 결정이 필요하다. 결정 전에는 기기에서 이 동작을 확인할 수 없다 (기기 18-19는 삭제 화면이 생긴 뒤 판정).
  - 알려진 경쟁: 같은 달력의 찾기 작업이 도는 중에 삭제하면 찾기가 지운 id를 다시 쓸 수 있다. 실제 흐름에서는 드물다.
- 결정 3 (QA-062): 손대지 않는다. 기기 18-17 시간을 보고 판단한다.
- 검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse` (`AnalysisStore.swift`, `CalendarCoreModule.swift`) 통과. Swift 컴파일은 EAS 빌드 로그에서 확인한다.

## 리뷰 기록 (2026-12-19, 고정 주인공 정리 431b24d..1d31296, reviewer)

- P0: 없음. 직접 고친 것 없음. 사진 원본은 Swift 밖으로 나가지 않는다(주고받는 값은 id와 썸네일 경로). 키 없음, 가운데점과 한자 없음.
- REV-1219-01 (P1, 처리됨 12/19, EAS 컴파일 확인 대기, hanhae-swift): 찾는 중 삭제 경쟁으로 지운 고정 주인공이 되살아난다. `Subjects.swift` `identify`(232행 `saveSubject(s)`, 썸네일 있을 때)와 고정 경로(315 ~ 316행 `saveSubject`), `persist`(362행)가 찾기 도중 읽어 둔 `SubjectRecord`를 `INSERT OR REPLACE`로 다시 쓴다. `release` 뒤에 실행되면 행이 돌아오고 `pinned`가 참이라 다음 찾기 후보(`pool`, 기간과 무관)에 들어간다. 방향: `AnalysisStore`에 지운 id 집합(프로세스 수명)을 두고 `saveSubject`가 그 id를 건너뛰게 한다. 이 경우 찾기 뒤에 썸네일 파일이 없으니 실루엣으로만 보인다. Swift 컴파일 확인 필요라 이번에는 고치지 않았다. 찾는 중 백그라운드(QA-057)와 겹쳐야 일어나므로 빈도는 낮다. 처리: `AnalysisStore.released`(프로세스 수명 집합)를 두고 `release`가 먼저 표시한다. `saveSubject`와 `saveSearch`는 그 id를 건너뛰고, `persist`는 막힌 썸네일 파일을 지운다. 찾기 pool은 놓인 id를 뺀다. 경로: 찾는 중 화면을 떠나면 cleanup이 cancel을 보내지만 네이티브는 배치 경계에서만 확인하므로 취소 뒤 짧은 저장이 남을 수 있다. 미리 찾기는 없다(`detectSubjects` 호출처는 `subject-search.tsx` 하나).
- REV-1219-02 (P2, 열림): `deleteCalendar`의 `inUse`는 저장본 하나라도 못 읽으면 주인공 정리 전체를 건너뛴다. 안전 쪽으로 맞다(잘못 지우면 다른 달력의 고정 주인공이 사라진다, 건너뛰면 기록만 남는다). 다만 깨진 JSON 파일 하나가 남아 있으면 이후 모든 삭제에서 정리가 계속 막힌다. 깨진 저장본을 무시하고 나머지 id만 보호하는 방식은 Gilbert 판단.
- 확인한 것 (문제 없음): 확인 창 취소와 바깥 눌러 닫기 모두 `false`, `finally`에서 `busy` 해제. 권한 거부나 제한은 확인 뒤, 삭제 전에 막힌다. `session.json`은 `projectId`가 일치할 때만 지운다. `releaseSubjects` 실패는 삭제 성공으로 둔다. 새 Swift 함수 셋(`release`)은 `NSLock`을 중첩하지 않는다(`allSubjects`를 잠금 밖에서 부른다). `AsyncFunction` 인자 `[String]`은 기존 `pinSubjects`와 같은 형태.
- 검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse` (`AnalysisStore.swift`, `CalendarCoreModule.swift`) 종료 0. Swift 컴파일은 빌드 12 EAS 로그에서 확인한다.

## 12/19 빌드 12 점검 (새 달력 만들기 삭제, 고정 주인공 정리, hanhae-qa, 커밋 대상, push 안 함)

범위: `431b24d..HEAD` (1d31296, e7a4d7d, dcd386e) 와 그 뒤 수정. 검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse modules/calendar-core/ios/*.swift` 전 파일 통과. Swift 컴파일은 빌드 12 EAS 로그에서 확인한다. P0 없음.

- QA-063 (P1, 처리됨 12/19, 기기 확인 대기 18-19 3, 4번): 홈의 저장본 상태(`saved`)가 화면이 열릴 때 한 번만 읽혀 옛 값이 남았다. 흐름에서 뒤로 나온 뒤 '새 달력 만들기'를 누르면 상태가 옛 값이라 확인 창과 삭제 대상이 틀어졌다. 새 달력을 만든 뒤 홈으로 돌아오면 '이어서 만들기'가 사라져 있었다. 확인 창을 건너뛴 '시작하기'는 옛 달력을 지우지 않아 그 달력의 고정 주인공이 남았다. 남은 고정 주인공은 찾기 후보 `pool`에 기간과 무관하게 들어간다 (`modules/calendar-core/ios/Subjects.swift`, `var pool`). 처리: 홈에 다시 올 때마다 `useFocusEffect`로 저장본을 디스크에서 다시 읽고(`src/app/index.tsx` 47~51행), '새 달력 만들기'는 `loadLastProject()`로 읽은 달력을 지운다(105행 부근).
- QA-064 (P2, 처리됨 12/19: 파일마다 try로 감쌈, 기기 확인 불필요): `deleteCalendar`의 파일 삭제(`src/lib/storage.ts` 65~67행, `f.delete()`)가 try 밖이라 던지면 함수가 끝난다. 주인공 정리(78~81행)까지 못 가고, 홈은 `.catch(() => {})`로 실패를 숨긴다. 옛 달력 파일과 고정 주인공이 남고 사용자는 알 수 없다. 제안: 파일마다 try로 감싸고 주인공 정리는 항상 돌린다. 실패가 드문 경우라 P2로 둔다.
- QA-065 (P2, Gilbert 판단 필요): 저장본이 여러 개 남을 수 있다. `saveProject`는 프로젝트 id별 파일을 쓰고(`src/store/project.ts` 151행, 편집 뒤 0.5초), `reset()`마다 새 id다. 주인공 정리 전 빌드는 '새 달력 만들기'에서 옛 파일을 지우지 않았다. 지금 화면은 세션이 가리키는 한 개만 보여 주므로 나머지는 보이지 않지만 파일과 고정 주인공은 남는다. 고정 주인공은 기간과 무관하게 찾기 `pool`에 들어가 유령 후보가 될 수 있다. 정리 방법: (a) 앱은 달력 하나만 쓴다는 전제로 세션이 가리키지 않는 저장본을 시작 때 모두 지운다. (b) 지금처럼 두고 두 번째 달력이 생길 때만 정리한다. 권장은 (a)지만 단일 달력은 제품 결정이라 보고만 한다.
  - **Gilbert 결정 (12/19): (a) 채택. 처리됨 (12/19, 기기 확인 대기 18-20).** 앱을 켜고 처음 홈에 올 때 `pruneOnceOnLaunch`(`src/lib/storage.ts`)가 `session.json`이 가리키지 않는 `projects/*.json`과 `*.picks.json`을 지운다. 세션 기준으로만 남긴다: session.json이 없거나 깨졌거나 세션 달력 파일을 못 읽으면 아무것도 안 지운다. 지운 달력이 고른 주인공 중 세션 달력(ids와 info 키)이 안 쓰는 것만 `CalendarCore.releaseSubjects`로 놓는다. 실패는 조용히 넘어가고 앱 시작과 홈 표시를 막지 않는다. 홈의 저장본 읽기는 정리가 끝난 뒤에 한다(`src/app/index.tsx`). 자동 저장(QA-066)과의 경쟁: 정리는 첫 홈 진입에서 한 번만 돌고 그때 메모리의 달력은 저장 전 기본값이라 지우는 대상이 아니다. 세션이 아직 안 써진 채 꺼진 새 달력은 세션이 없으니 정리가 건너뛰어진다(안전 쪽, 다음 실행의 세션이 생기면 그때 정리된다).
- QA-066 (P3, 열림): 편집 자동 저장 타이머(`src/store/project.ts` 146~151행)가 삭제 직전에 걸려 있으면 옛 달력을 되쓸 수 있다. 같은 순간 `reset()`이 타이머를 지우므로 실제 확률은 낮다. 기록만.
- REV-1219-01 Swift 쪽 (확인 대기, 빌드 12 로그): 코드 읽기로 `released` 집합이 `saveSubject`(`AnalysisStore.swift` 214행), `saveSearch`(369행), `persist`(`Subjects.swift` 366행)의 되살림을 막는다. `allSubjects` 호출은 잠금 밖에서 일어나 중첩이 없다. 찾는 중 뒤로 나와 바로 새로 만들기는 이 경로이며 기기 18-19 7번으로 확인한다.
- 확인한 것 (코드 읽기, 기기 미확인): 확인 창 취소와 `onDismiss`가 모두 `false`로 끝난다. iOS에서 `cancelable`과 `onDismiss`는 무시되지만 취소 버튼이 있어 문제 없다. 권한 거부는 확인 뒤, 삭제 전에 막힌다(18-19 8번). `session.json`은 같은 `projectId`일 때만 지운다. 주인공 정리 실패는 삭제 결과를 바꾸지 않는다. 다른 저장본을 하나라도 못 읽으면 주인공 정리를 건너뛴다(REV-1219-02와 같은 판단).
- 기록: 기기 18-19 절차를 실제 동작에 맞췄다. 1번은 저장본이 한 개만 생긴다는 점, 3번 이후는 '이어서 만들기'가 새 빈 달력을 가리키는 것이 맞다는 점, 6번은 옛 저장본이 있을 때만 본다는 점, 7, 8번(찾는 중 바로 새로 만들기, 권한 거부)을 추가했다.

## 리뷰 기록 (2026-12-19, QA-065 (a) 정리 b6f6a48..a71a57f, reviewer)
코드만 읽었고 고친 코드는 없다. `npm run typecheck`와 `npx eslint .` 모두 통과.

- P0: 없음. 세션이 없거나 깨졌거나 세션 달력 파일을 못 읽으면 지우지 않는 가드는 맞게 동작한다 (`src/lib/storage.ts` 115~133행). 새 달력 시작 흐름(`src/app/index.tsx` 104~122행)은 `deleteCalendar`가 세션을 먼저 지우고 `reset()` 뒤 `/range`에서 세션을 새 id로 쓰므로, 정상 경로에서 새 달력 파일이 옛 세션 기준으로 지워질 경로는 없다.
- P1-1 (처리됨 12/19, 기기 18-20에서 확인): `src/app/_layout.tsx` 35행 `saveSession(...).catch(() => {})`가 실패를 삼킨다. 세션 쓰기가 실패하고 옛 세션 파일이 남아 있으면 다음 실행의 정리가 새 달력 파일(`projects/<새id>.json`)을 세션 밖으로 보고 지운다. 두 번의 조용한 실패가 겹쳐야 하므로 확률은 낮다. 고치려면 세션 쓰기 재시도 또는 실패 표시가 필요하고, 제품 판단이 들어간다.
  - 처리: 정리는 session.json의 수정 시각보다 나중에 쓰인 파일을 지우지 않는다. 수정 시각을 못 읽으면 지우지 않는다 (`isOlderThan`, `src/lib/storage.ts`). 세션 쓰기가 실패해 옛 session.json이 남아도 새 달력 파일은 지워지지 않는다. 기기 확인은 18-20에 덧붙인다.
- P1-2 (열림, 기기 확인 필요): 정리가 놓은 주인공 id는 Swift `AnalysisStore.released`에 들어가 앱을 끌 때까지 `saveSubject`, `saveSearch`를 막는다 (`AnalysisStore.swift` 214, 369행). 얼굴 묶음 id가 달력 사이에서 같으면, 정리 뒤 새 달력에서 같은 사람을 골라도 주인공 기록이 저장되지 않을 수 있다. 같은 사람을 다시 고르는 시나리오를 기기에서 확인한다.
  - 확인: 해당 없음. 정리가 놓은 id가 `released`에 있어도 같은 사람은 pool에서 빠지고(Subjects.swift 176행), 새 찾기에서는 새 id를 받아 저장된다(189행). 같은 사람을 다시 고르는 것은 막히지 않는다.
- P2-1: 놓기(`releaseSubjects`)는 파일 삭제 뒤에 한다. 그 사이에 앱이 꺼지면 다음 실행에는 지울 파일이 없어서 주인공 기록이 영영 남는다. 놓기를 먼저 하거나 세션 기준 재정리를 넣을 수 있다.
- P2-2: 세션이 없거나 세션 달력 파일이 없으면 정리가 아무것도 안 한다. 안전하지만 옛 파일이 계속 남는다 (세션은 새 달력 시작 때 다시 생기므로 자연히 풀린다).
- P2-3: 읽지 못한 옛 저장본은 주인공 없이 지운다 (`storage.ts` 150~152행). 설계대로이나 복구 여지가 없다는 점을 기록한다.
- 확인함: picks 파일 이름 규칙 `<id>.picks.json`은 세션 쪽 이름 집합과 맞고, `.picks.json`도 `.json`으로 끝나므로 빠짐없이 모인다. id는 `Date.getTime()` 숫자 문자열이라 점이 없어 이름 규칙이 깨지지 않는다 (`src/lib/defaults.ts` 77행). 시작 정리는 모듈 단위 Promise로 한 번만 돌고 항상 resolve된다. 자동 저장(0.5초)은 현재 메모리 달력만 쓰고, 정리 시점에 그 달력은 저장 전 기본값이라 지울 대상이 아니다 (QA-066과 같은 판단).

## 12/21 QA-065 (a) 정리 코드 점검 (hanhae-qa, b6f6a48..e9fa9fa, push 안 함)

범위: 커밋 a71a57f, 85eedc0, e9fa9fa (`src/lib/storage.ts`, `src/app/index.tsx`). 검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0. 기기 미확인. 아래는 코드를 따라간 추적이다.

- P0: 없음. P1: 없음. 고친 코드 없음.
- 시나리오 추적 (코드 기준, 기기 판정 아님):
  - 첫 설치: `projects/` 폴더가 없어 바로 돌아간다. 안전.
  - 빌드 12 이하에서 옛 파일 여러 개: session.json의 수정 시각보다 오래된 저장본만 지운다. 세션 달력 파일 두 개와 그 주인공은 지우지 않는다. 세션이 없거나 깨졌거나 세션 달력을 못 읽으면 아무것도 안 지운다. 안전.
  - 새 달력 시작 직후 강제 종료: 확인 뒤 `deleteCalendar`가 세션을 먼저 지운다. 재실행 때 세션이 없어 정리하지 않는다. 새 달력 파일이 생기기 전이면 세션이 가리키는 파일도 없다. 안전.
  - 이어서 만들기 중 강제 종료: 세션 달력은 keep 집합과 세션 파일 이름 집합에 들어가 지워지지 않는다. 편집 중 자동 저장으로 세션보다 새로워진 파일도 세션 파일이면 제외된다. 안전.
  - 세션 쓰기 실패: 세션이 없으면 정리하지 않는다. 옛 세션이 남은 경우 새 달력 파일은 세션 수정 시각보다 나중이라 지우지 않는다. P1-1 수정이 맞게 동작한다 (`isOlderThan`).
  - 새 달력 만들기 확인 뒤 바로 종료: `deleteCalendar`가 달력 파일과 세션을 지운 뒤 `releaseSubjects` 전에 앱이 꺼지면, 그 달력의 고정 주인공이 남는다. 다음 실행에는 지울 파일이 없어 다시 놓지 않는다. 기간과 무관하게 찾기 후보 pool에 섞일 수 있다. 리뷰 P2-1과 같은 내용이다.
- P2 (열림, 리뷰 P2-1 그대로): 정리와 삭제 모두 주인공을 놓는 시점이 파일 삭제 뒤다. 앱 종료 틈이 짧아 빈도는 낮다. 바꾸는 방법: 주인공 id를 먼저 모아 놓고(`releaseSubjects`) 나서 파일을 지운다. 정리 대상은 세션이 아니므로 놓기 뒤 꺼져도 다음 실행에서 다시 정리된다. 이번 점검에서는 P0, P1만 고치는 기준에 따라 손대지 않았다. 빌드 13 올리기 전 Gilbert 판단이 필요하다.
- 기록 (기존 P2-2, P2-3, QA-066): 그대로 열림. 세션이 없으면 옛 파일이 남는 것은 설계다.
- 기기 확인: `docs/qa/device-test.md` 18-20 (빌드 13 첫 실행, 옛 빌드가 남긴 달력이 있는 기기). 18-19는 빌드 12 이후 흐름이다.

## 12/22 사람 묶기 FaceGroupAnalyzer 변경 점검 (빌드 14 대상, hanhae-qa, 커밋 전, push 안 함)

범위: 미커밋 변경 `FaceGroups.swift`(새 파일), `Subjects.swift`, `AnalysisStore.swift`, `CalendarCoreModule.swift`, `CalendarCore.types.ts`, `eas.json`. 리뷰 P1과 P2 목록은 Gilbert가 불러 준 내용으로 적었다. 리뷰 기록 원문은 레포에 없다.

검사:
- `npm run typecheck` 종료 0, `npx eslint .` 종료 0 (수정 뒤 다시 확인).
- `swiftc -parse` `modules/calendar-core/ios/*.swift` 아홉 개 전부 종료 0 (수정 뒤 다시 확인).
- 한계: 이 맥의 SDK는 iPhoneOS 26.2이고 `MediaIntelligence`가 없다. 그래서 `#if canImport(MediaIntelligence)` 안쪽(`FaceGroupRunner`, FaceGroupAnalyzer 호출과 인자 이름, `MediaIntelligenceImageAsset`, `FaceGroupAnalyzer.purge`)은 여기서 컴파일되지 않는다. 구문만 확인했다. **빌드 14 EAS 로그(Xcode 27.1)에서 컴파일 오류 0을 확인하기 전에는 기기 시험을 시작하지 않는다.** 이 위험은 P0 후보이지만 코드 결함이라고 확인된 것은 아니어서 P0로 올리지 않는다.

고친 것 (직접 수정, 이번 커밋 전):
- QA-067 (P1, 처리됨 12/22): 기간 캐시 토큰이 `v1`인 채로 남아 있었다. 업데이트한 기기는 옛 찾기 결과(사람 묶기 옛 방식)를 캐시에서 그대로 받아 새 방식이 안 돌았다. 기간을 다시 찾아도 결과가 같게 보여 빌드 12와 14 비교도 무효가 된다. `searchToken`을 `v2`로 올렸다 (`Subjects.swift` `searchToken`). 옛 캐시는 한 번 빗나가고 다시 찾는다. 번갈아 설치해도 토큰이 달라 서로의 캐시를 쓰지 않는다.
- QA-068 (P1, 처리됨 12/22, 리뷰는 P2로 분류, 근거 달라 올림): 작업 폴더(`fgin-*`)를 `defer`로 지웠다. 시간 초과(`attempt`의 `.timedOut`)가 나면 함수는 바로 돌아가 폴더를 지우는데, 백그라운드 `FaceGroupRunner`는 아직 `insertOrUpdateAssets`나 `update()`에서 썸네일 파일을 읽는 중일 수 있다. 파일이 없으면 얼굴 없는 자산이 갤러리에 들어가고 `known`에 올라 다음 찾기부터 다시 분석하지 않는다. 캐시 지우기 전까지 영구다. 고침: 폴더 지우기를 백그라운드 작업 클로저 안, 분석기 호출이 끝난 뒤로 옮겼다. 함수가 일찍 끝나는 경로(썸네일 쓰기 실패, 취소)만 `defer`로 지운다 (`handedOff` 플래그).
  - 확인 필요: API 문서가 파일을 읽는 정확한 시점을 말하지 않는다. 고침은 분석기 호출이 끝날 때까지 파일을 남기므로 어느 시점에 읽어도 안전하다.

열린 P1: 없음 (위 두 건은 처리됨).

리뷰에서 남긴 P2 (Gilbert 불러 준 목록, 열림):
- QA-069 (P2, 열림): Jaccard 오대응. `takeGalleryMatch`는 갤러리 집합 Jaccard 0.5 이상이면 저장된 주인공에 붙인다. 아이 갤러리(953장)와 엄마 갤러리(600장)가 사진 550장을 같이 가지면 Jaccard가 550 ÷ 1003, 약 0.55로 넘어 엄마 묶음이 아이 주인공에 붙는다. 고정 주인공(pinned)은 중심을 안 바꾸므로 썸네일과 이름이 어긋난 채 남는다. 완화 후보: (a) 1위와 2위 Jaccard 차이가 충분할 때만 붙이기, (b) 갤러리 매칭과 얼굴 중심 거리 둘 다 맞을 때만 붙이기. 값(0.5)은 추정이다. 기기에서 같은 가족 사진이 많은 기간으로 확인한다 (`device-test.md` 19절 2번, 3번).
- QA-070 (P2, 열림): `deleteAssets` 미사용. 사진 보관함에서 지운 자산이 FaceGroupAnalyzer 갤러리에 남는다. 그러면 `known`과 엔티티 갤러리가 부풀고 Jaccard 분모도 커진다. 지운 자산을 분석기에서 빼는 호출이 필요하다. API 이름은 Xcode 27 SDK에서 확인해야 한다(지금 로컬에 없음).
- QA-071 (P2, 열림): `try?`가 실패 원인을 삼킨다. `knownAssetIds`, `group`의 `try?`와 `FaceGroupRunner` 안의 `try`가 모두 `legacyAfterError`로만 보인다. 기기에서는 "분석기 오류"와 "시간 초과"를 구분할 수 없다. 고침 후보: `os.Logger`로 오류 종류와 소요 시간을 남기고 `grouping` 값은 그대로 둔다. 로그는 맥 콘솔에서 본다 (Jamf 맥이라 기기 로그 접근은 Gilbert 확인 필요).
- QA-072 (P2, 열림, 등급 확인): "파일 재읽기 시점"은 QA-068과 같은 원인이다. 리뷰는 P2로 올렸고 여기서는 P1로 고쳤다. 리뷰 등급과 다르면 reviewer와 맞춘다.
- QA-073 (P2, 뜻 확인 필요): "RC 이미지"는 레포에서 뜻을 찾지 못했다. 코드에서 맞아 보이는 것은 `Subjects.swift`의 분석기 입력 썸네일(512px, JPEG 품질 0.9 재인코딩)이다. 재인코딩 손실이 얼굴 벡터를 바꾸는지는 기기 전에는 알 수 없다. 뜻이 다르면 reviewer가 다시 적는다.
- QA-074 (P2, 열림): 시간 예산 추정치. `budgetSeconds`는 `max(60, 30 + 새 자산 × 0.04)`이고 0.04초와 `knownAssetIds`의 30초는 실측이 없는 추정치다. 1,500장 표본에서 60 ~ 90초가 나올 수 있다. 찾기 화면은 20초 뒤 건너뛰기를 보여 주므로 대부분 건너뛰기가 뜬다. 기기에서 걸린 시간(`device-test.md` 19절 4번)을 재고 맞춘다.

이번에 새로 본 P2:
- QA-075 (P2, 열림): iOS 27 미만에서도 `assetFaces`에 표본 1,500장의 얼굴 배열(특징 벡터 포함)을 담는다. 옛 경로에서 쓰이지 않는 메모리다. 고침 후보: `FaceGroups.isAvailable`일 때만 담는다. 사진 30,000장 기기에서 메모리 확인 항목(시나리오 2절)과 같이 본다.
- QA-076 (P2, 열림): 묶기 단계 진행률이 멈춰 보인다. `groupPeopleWithFaceGroups`의 `progress`는 빈 클로저다. 썸네일 쓰기 뒤부터 분석기가 끝날 때까지 막대가 100%에 머문다. 사용자가 멈춘 것으로 오해할 수 있다.
- QA-077 (P3, 열림): `detect`의 캐시 경로에서 `leftovers` 결과에는 `grouping`이 안 붙는다. JS는 이 값을 아직 안 쓰므로 영향은 없다. 표시를 붙이면 맞춘다.

확인함, 문제 없음 (코드 추적):
- 얼굴 상자 좌표: Vision 얼굴 상자는 `topLeft`로 바꾼 0~1 값이고(`Analyzer.swift` 67행), FaceGroups 상자도 왼쪽 위 원점 정규화 값이다. 같은 512px 썸네일 기준이라 IoU 비교가 맞다.
- iOS 27 미만: `isAvailable`이 false라 `legacy`를 돌려주고, 묶음과 맞춤과 주인공 저장이 옛 경로와 같은 순서로 돈다. 달라지는 것은 (1) 토큰 `v2`로 한 번 다시 찾는 것, (2) 결과에 `grouping: "legacy"` 필드가 붙는 것(JS는 무시), (3) QA-075 메모리, (4) `subject_gallery` 테이블이 생기는 것(쓰지 않으면 빈 테이블) 뿐이다.
- 주인공 id 유지: 갤러리 대응은 `subject_gallery`에 저장되고 `saveGallery`는 주인공 행이 있을 때만 쓴다. 맞춘 주인공은 `adopt`로 같은 id를 받는다. 앱 재시작 뒤에도 갤러리 집합으로 맞춘다(엔티티 id에 기대지 않는다).
- pin, release: `pin`은 바뀌지 않는다. `release`와 `pruneUnpinnedSubjects`는 `deleteGallery`를 부른다. 놓기 뒤에 `saveGallery`는 `released`를 보고 막는다. 고아 갤러리 행은 남지 않는다.
- period_cache: 토큰 바꾸면 옛 캐시는 안 맞는다. 저장 형식(`SubjectSummary.grouping`은 `Codable` 선택 필드)은 옛 캐시를 읽는 데 문제없다.
- `clear()`는 `subject_gallery`도 지운다. `clearCache`는 `FaceGroups.purge()`로 분석기 작업 폴더를 지운다.
- 앱 시작 정리(QA-065): `cleanupStaleInputs`는 tmp의 `fgin-*`만 지운다. `projects/`와 `session.json`은 건드리지 않는다.
- 취소: `attempt`의 취소 확인(200ms 간격)은 찾기 취소와 같은 `isCancelled`를 쓴다. 취소되면 `CancelledException`으로 나간다. 합류(REV-1218-04)는 바뀌지 않았다.

기록 (이번 변경 밖):
- REV-1218-03(빌드 11 로그 확인 대기)과 빌드 12 EAS 로그 확인은 이번에도 열려 있다.
- 기기 확인: `docs/qa/device-test.md` 19절(빌드 14 비교), 18-20(빌드 13 항목).

- QA-078 (P0, 처리됨 12/23): 앱 시작 정리(`cleanupStaleInputs`)가 아직 도는 분석 작업의 `fgin-*` 입력 폴더를 지울 수 있었다(QA-068 위반). 고침: 작업을 큐에 넣을 때 폴더 이름을 진행 중 표시에 넣고, 정리는 그 이름을 건너뛴다. 폴더 지우기는 `FaceGroups.releaseInput`으로 작업이 끝난 뒤에만 한다.
- QA-079 (P1, 처리됨 12/23, 기기 확인 대기): 같은 찾기를 시간 초과 뒤 다시 누르면 작업이 하나씩 더 쌓였다. 고침: 같은 표본(wanted 집합)의 작업이 돌고 있으면 썸네일을 다시 만들지 않고 그 작업에 합류한다(`FaceGroups.runningJob`). 이미 큐에 있는 자산은 새 작업이 넣지 않는다(`queuedAssetIds`). 작업은 앞 작업이 끝난 뒤 돌도록 줄을 잇는다(`tail`), 그래서 뒤 작업이 앞 작업이 넣은 자산을 본다. 작업은 폴더 이름으로 진행 중 표시를 하고 `releaseInput`에서 뺀다. 기기 확인: 1,500장 기간을 240초 넘게 돌려 옛 결과가 나온 뒤 같은 기간을 다시 찾아 2회차가 1회차만큼 길지 않은지(device-test 19-1). 시간 초과 경로 자체는 기기에서 로그로 확인한다.
- QA-080 (P1, 열림, 리뷰 12/23): 분석기 호출이 돌아오지 않으면 게이트가 영구히 잡힌다. 이후 모든 작업과 `clearCache`(`FaceGroups.purge`)가 게이트에서 기다린다. 취소로는 framework 호출을 멈출 수 없다. 고침 후보: 기기에서 호출 시간을 로그로 확인하고, 게이트 대기에 상한을 두는 방법을 정한다.
- QA-081 (P1, 열림, 리뷰 12/23): `inserted.txt`와 분석기 저장소가 어긋날 수 있다. 분석기 파일만 사라지고 기록이 남으면 자산이 얼굴 없이 `known`에 들어 다음 찾기부터 다시 넣지 않는다. 옛 `knownAssetIds`는 분석기의 실제 자산 목록을 봤으므로 이 확인이 빠졌다. 고침 후보: 분석기 생성 때 자산 수를 비교하거나 분석기 버전 파일을 같이 둔다.
- QA-082 (P1, 열림, 제품 위험, 리뷰 12/23): 순도 검사 값(`purityMinTopShare` 0.5, 재묶기 임계값 `faceThreshold`)은 실측 없는 추정치다. 아이 얼굴이 1년 사이 퍼지면 한 사람 묶음이 섞임으로 빠져 후보가 사라질 수 있다. 기기 확인 때 묶음별 얼굴 수와 최대 하위 묶음 비율을 로그로 남겨 맞춘다.
- QA-083 (P2, 처리됨 12/23): 시간 초과나 오류로 `legacyAfterError`가 되면 `pruneUnpinnedSubjects`를 건너뛴다. 자동 후보는 다음 성공 찾기에서 정리된다. 기기 확인: device-test 19-2 뒤 자동 후보 목록이 줄지 않는지.
- QA-084 (P2, 열림, 리뷰 12/23): 시간 초과 때 진행률이 0.99 근처에서 멈추고, 옛 경로가 끝난 뒤에야 100%로 맞춰진다. 사용자가 멈춘 것으로 볼 수 있다. QA-076과 함께 본다.
- QA-074 갱신(리뷰 12/23): 예산은 `min(240, 120 + 새 자산 × 0.08)`으로 바뀌었다. 0.08초도 실측 없는 추정치이므로 기기 로그로 맞출 때까지 열어 둔다.
- QA-085 (P2, 열림, 빌드 전 점검 12/23): 줄을 잇는 방식(`tail`)이라 앞 작업이 넣기에 실패하면(예: `insertOrUpdateAssets` 오류) 큐에 있던 자산은 기록되지 않는다. 이번 찾기에서는 그 자산이 결과에서 빠지고, 다음 찾기에서 다시 넣는다. 고침 후보: 실패한 작업이 넣기로 한 자산을 기록 없이 큐에서만 빼는지 확인하고, 실패 로그를 남긴다.
- QA-086 (P2, 열림, 빌드 전 점검 12/23): QA-080과 같은 문제가 줄 잇기에도 있다. 분석기 호출이 돌아오지 않으면 뒤 작업이 모두 그 뒤에서 기다린다(이전 게이트와 같은 동작). QA-080과 함께 본다.
- QA-087 (P3, 열림, 빌드 전 점검 12/23): 앱 시작 정리 창이 남아 있다. 입력 폴더를 만든 뒤 `markActive`를 부르기 전까지는 정리가 이 폴더를 지울 수 있다. 시작 정리는 모듈이 올라올 때 한 번만 돌므로 실제로는 드물다. 고침 후보: 폴더를 만들기 전에 표시한다.

## 주인공 사진 집합 리뷰 (12/23, 리뷰 기록)

- QA-088 (P2, 열림, 리뷰 12/23): `saveRankSubjects`가 `released`를 보지 않는다. 달력 삭제(`release`)와 `rankMonths` 저장이 겹치면 놓은 주인공 id가 `subject_assets`에 다시 들어갈 수 있다. 고침 후보: 저장할 때 `released`에 있는 id의 members를 거른다.
- QA-089 (P2, 열림, 리뷰 12/23): 전체 집합(`""` 키)은 달력 삭제와 자동 후보 정리 때 줄지 않는다. 그래서 '주인공 모두'에 지운 주인공의 사진이 남는다. 다음 `rankMonths`까지 유지하는 설계라 지금은 둔다. 기기에서 어색하면 release 때 다시 계산하는 방식을 검토한다.
- QA-090 (P2, 열림, 리뷰 12/23): 추천 전이거나 캐시 지우기 뒤 '주인공 모두'가 비면 "이 달에는 주인공이 나온 사진이 없어요"가 뜬다. 추천을 한 번도 안 한 상태(`picks` 비어 있음)는 "추천을 마치면 여기에 모여요" 문구로 나눈다.
- QA-091 (P2, 열림, 리뷰 12/23): `saveRankSubjects`가 `BEGIN IMMEDIATE`와 `COMMIT` 결과를 보지 않고 `rankCache`를 새 값으로 바꾼다. 트랜잭션이 실패하면 DB와 캐시가 어긋난다. 고침 후보: 실패하면 `rankCache`를 nil로 두고 다음 읽기에 DB에서 올린다.
- 확인한 것 (코드 읽기, 기기 미확인): 동시성은 모두 `AnalysisStore.lock` 하나로 직렬화된다. 중첩 잠금은 없다(`exec`은 잠그지 않고 잠근 안에서만 불린다). 지우는 지점은 `clear`, `release`, `pruneUnpinnedSubjects`(defer), 자동 후보 정리 모두 `deleteRankSubjects`를 거친다. `rankMonths` 호출 두 곳(`analyzing.tsx`, `grid.tsx`)은 모두 전체 `photoRange`로 부르므로 집합을 통째로 바꿔도 달 일부가 빠지지 않는다. 페이지 더 불러오기는 `listKey`와 같은 `filterQuery`를 써서 필터가 맞다.
- 기기 확인: 앱을 끄고 켠 뒤 '주인공 모두'가 그대로 나오는지, 달력 삭제 뒤 주인공 칩과 목록이 맞는지, 캐시 지우기 뒤 빈 상태 문구와 '모든 사진 보기' 버튼이 뜨는지.

- QA-092 (P2, 열림, QA 12/23): 캡처 제외 기대와 코드가 어긋날 수 있다. `CalendarRules.isCandidate`는 PHAsset의 스크린샷 유형(`photoScreenshot`)만 뺀다. 카톡 저장 이미지는 보통 일반 사진으로 저장되므로 주인공이 나오면 '주인공 모두'에 남는다. 기획이 '카톡 저장 이미지 제외'를 뜻한다면 제외 규칙(파일 출처, 크기, 비율 등)을 PM이 정해야 한다. 지금은 코드를 바꾸지 않고 기기 절차 20절 2번에 기록만 받는다.

## 리뷰 기록 (2026-12-25, 인쇄 PDF 레드프린팅 맞춤 미커밋 변경, reviewer)

대상: 미커밋 `Renderer.swift`, `CalendarCoreModule.swift`, `export.tsx`, `defaults.ts`, 새 파일 `PrintOutput.swift`. 로컬은 swiftc -parse, typecheck, eslint만 가능. 컴파일과 PDF 색은 EAS 빌드와 교정으로 확인해야 한다.

- QA-093 (P1, 해결 12/25 reviewer): 사진 CMYK 변환을 단순 공식에서 ColorSync로 바꿈. `PrintImage.cmyk`가 genericCMYK 비트맵 컨텍스트에 sRGB 이미지를 그리고, 칸 크기(300dpi 픽셀)로 줄여서 만든다. 원본 해상도 CMYK 사본과 중간 RGB 배열 세 벌을 없앴다.
- QA-094 (P2, 열림): `drawFlattenedFullbleedCover`의 비트맵 생성 실패 경로가 스크림 없이 사진만 그린다. 흰 제목이 사진 위에 놓인다. 실패는 거의 없지만, 실패하면 경고를 내고 표지 스크림을 굳힌 다른 경로를 만들어야 한다.
- QA-095 (P2, 열림, 기기 확인): 글자 줄 위치(단일 줄 기준선은 top + ascender, 여러 줄은 CTFrame 기준)가 기존 NSAttributedString 결과와 1pt 안쪽으로 같은지 PDF를 펼쳐 눈으로 확인. 특히 제목 줄간격 1.3과 말줄임.
- QA-096 (P2, 열림, 교정 확인): `PrintInk.cg`는 미리보기에서도 genericCMYK 색을 쓴다. ColorSync가 RGB로 바꾸어 그리므로 미리보기는 RGB 결과다. 인쇄 PDF 색 공간이 DeviceCMYK로 나오는지(ICCBased로 나오는지) PDF를 열어 확인한다.
- QA-097 (P2, 숨김 기능): 폴라로이드 그림자(`setShadow`, 알파 0.18)가 투명 효과다. 기능 플래그가 꺼져 있어 지금은 PDF에 나오지 않는다. 켜기 전에 평탄화하거나 제거한다.
- QA-098 (P3): `UIColor(hex:)` 확장과 `Palette` 옛 RGB 주석이 쓰이지 않는다. 정리 대상.

## QA 점검 (2026-12-25, 인쇄 PDF 레드프린팅 맞춤 미커밋 변경, hanhae-qa)

검사: typecheck 종료 0, eslint 종료 0, `swiftc -parse` 전 파일 0. 추가로 `swiftc -typecheck`를 iOS 26.2 SDK로 돌림 (ExpoModulesCore는 임시 스텁, `CalendarCoreModule.swift`는 제외). 실제 EAS 컴파일은 아직 확인 전.

- QA-099 (P0, 고침 12/25 QA): `PrintOutput.swift`의 `CTFontGetAscender`는 CoreText에 없는 이름이라 컴파일이 실패한다. `CTFontGetAscent`로 바꿔 고쳤다. 타입 체크에서만 잡혔고 `swiftc -parse`는 통과했다. 컴파일 오류가 더 있는지는 EAS 빌드 로그에서 확인한다.
- QA-100 (P2, 열림): `drawFlattenedFullbleedCover`에서 `PrintImage.cmyk`가 nil이면 `guard ... else { return }`으로 아무것도 그리지 않는다. 표지 사진과 스크림이 모두 없어져 흰 종이에 흰 제목만 남는다. 경고 없이 조용히 실패한다. 고침 후보: RGB 평탄화 이미지를 그대로 넣고 경고 문구를 낸다. QA-094와 같은 함수지만 실패 원인이 다르다.
- QA-101 (P2, 열림, 기기 확인): 꽉 찬 표지 평탄화 때 메모리가 한꺼번에 든다. RGB 300dpi 비트맵(2480 x 3508, 약 26MB)과 CMYK 사본(약 35MB), 원본 사진 디코드가 겹친다. 사진이 많은 달력을 연속으로 내보낼 때 메모리 경고가 나는지 기기에서 본다(`docs/qa/device-test.md` 21절).
- QA-102 (P3, 기록): 검사 스크립트는 PDF 색 공간과 투명도를 구조로 본다. 교정지 색 차이는 스크립트가 알 수 없다.

## 리뷰 (2026-12-26, 미커밋 9개 파일, reviewer)

고친 것(P0, P1): 표지 후보 합치기(표지 대표 12장이 1월 목록에 있을 때만 올라가던 문제), 기본 제목 연도 갱신(`setPhotoRange`), 표지 제목 기본값 판정을 이 달력 연도로만(사용자가 쓴 "2026 달력"을 지우던 문제).

- REV-001 (P1, 기기 확인 필요): JPEG CMYK 표지와 사진. ImageIO가 쓴 Adobe 마커 JPEG를 Quartz가 PDF에 넣을 때 `/Decode [1 0 1 0 1 0 1 0]`을 붙이는지, 색이 반전되지 않는지 실제 PDF로 확인한다. 이 맥에서는 불가. 확인 방법: EAS 기기에서 내보낸 PDF를 Acrobat과 Preview로 열어 사진 색을 비교하고, `scripts/check-print-pdf.py`의 Decode INFO 줄을 본다. JPEG 실패 폴백은 코드에 있다.
- REV-002 (P2): 첫 페이지(120장) 밖의 추천 후보는 특정 주인공 필터에서 목록 맨 앞에 안 올라간다(로딩된 목록 기준). 전체 목록 스크롤에서는 그대로 보인다.
- REV-003 (P2): 기존 저장본에 남은 옛 기본 제목("2026 달력")은 새 연도에서 그대로 보인다. 꾸미기 화면의 표지 제목 칸을 비우면 기본값으로 돌아간다. 출시 전이라 마이그레이션은 하지 않았다.
- REV-004 (P2): 표지 JPEG 인코딩 시 `PrintImage.jpeg`가 CMYK 비트맵을 한 번 더 복사한다. 기기에서 메모리를 본다(QA-101과 함께).
- REV-005 (P2): 검사 스크립트의 Form XObject 재귀 호출은 색 공간 상태를 상속하지 않는다(기본 GRAY로 시작). 현재 생성 PDF에서는 영향이 없다고 보지만 Form 안 색을 세는 경우 INFO가 틀릴 수 있다.
- REV-006 (P3): 검사 스크립트 `"smask":(` 들여쓰기 한 칸 누락.

## QA 점검 (2026-12-26, 빌드 17 전, 미커밋 11개 파일, hanhae-qa)

검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse` modules/calendar-core/ios/*.swift 전부 0, `python3 -I -m py_compile scripts/check-print-pdf.py` 0. P0 없음. P1 없음(리뷰에서 고친 P0, P1 세 건은 확인했다). 컴파일과 실제 흐름은 EAS 빌드 17 로그와 기기에서 본다.

- QA-103 (P2, 열림): 달 상세의 표지 후보가 중복되면 목록 맨 앞에 같은 id가 두 번 올라간다. `pinned`를 만들 때 중복 제거를 하지 않는다. 표지의 열두 달 대표 중 두 달이 같은 사진을 쓰면 FlatList key가 겹친다. 중복 자체는 `choose()`가 다른 달이 쓰는 사진을 막지 않아서 생긴다(기존 동작). 고침 후보: `pinned`를 id 기준으로 중복 제거(한 줄), 그리고 `choose()`에서 다른 달 사용 여부 경고. 재현은 기기에서 같은 사진을 두 달에 고르고 표지 화면을 본다.
- QA-104 (P3, 열림): 이름이 있는 달력에서 사용자가 표지 제목을 "2027 달력"으로 직접 쓰면, Renderer의 `coverTitle`이 기본값으로 보고 "이름의"로 바꿔 그린다. 직접 쓴 글을 덮는 경우다. 고침 후보: 이름이 있을 때는 "이름의 연도"만 기본값으로 판정한다.
- REV-006 확인: 검사 스크립트 `"smask":(` 들여쓰기는 그대로 남음(P3, 기능 영향 없음).
- 정적 추적 OK: `design` 모달 해제 뒤 `preview`의 "꾸미기로 돌아가기"는 `router.back()`으로 design에 돌아간다. RESUME_STACK의 `/design`, `/preview`, `/export` 순서는 grid, design, preview, export와 맞다. `month/[month]`의 "다음 달"은 `replace`라 뒤로가기 한 번이면 열두 달로 돌아간다. 12월은 `headerRight`가 undefined라 버튼이 없다. `setSubjectName`과 `setPhotoRange`의 기본 제목 갱신은 `defaultTitle`과 같은 기준이다.
- 미확인(기기): REV-001 JPEG CMYK 반전 여부, QA-101 메모리 피크, 표지 JPEG 용량 예상치 30MB와 70MB. 기기 절차 22절.

## 리뷰 (2026-12-26, 미커밋 11개 파일: 기념일 휠, 표지 제목 분리, 온보딩 4장, 사용 안내 다시 보기, 첫 진입 띠, reviewer)

검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0. P0, P1 없음, 직접 고친 파일 없음.
확인한 것: 옛 저장본 이행(`migrateTitle`)은 옛 렌더 결과와 같은 표지를 낸다(빈 제목, "{이름}의 {연도}", "{연도} 달력" 세 경우 모두). 이행은 `loadLastProject`의 `migrate`로만 렌더 경로에 들어가고 다른 읽기 경로는 표지를 그리지 않는다. 이름을 쓰는 곳은 `Renderer.swift`의 `Subject` 디코드(무시됨)와 `storage.ts` 이행 한 곳뿐이다. 휠 일 범위는 `pickMonth`에서 `Math.min`으로 보정된다(2월 29일 포함). `draftOk`는 이름만 본다. 휠은 항상 값을 가지므로 맞다. `@react-native-picker/picker` 2.11.4는 `expo/bundledNativeModules.json`의 SDK 58 버전과 같다. 키, 토큰, 한자, 가운데점은 추가 줄에 없다. `coverTitle`은 이름을 읽지 않고 컴파일 문법에 문제가 없어 보인다(눈 검사). 작은 화면(SE 667pt)은 `winH` 계산과 페이지 세로 합이 맞고, 넘치면 ScrollView가 받는다.

- REV-007 (P2): `hasSeenGridHint`와 `hasSeenIntro`는 `readPrefs`가 읽기 오류 때 `{}`를 돌려주므로 "읽지 못하면 닫았다고 본다"는 주석과 반대로 띠와 첫 소개가 다시 뜬다. 고침: 두 함수에서 읽기 실패를 잡아 `true`를 돌려준다. `hasSeenIntro`는 이번 변경 전부터 있던 동작이다.
- REV-008 (P2): `Renderer.swift` 955행 `kCGPDFContextTitle`이 `project.title ?? "\(year) 달력"`이라서, 새 달력은 제목이 `""`이므로 PDF 메타데이터 Title이 빈 문자열이 된다. `fileName`처럼 `isEmpty`로 판정하면 된다. 표지에는 영향이 없다.
- REV-009 (P2, 결정 필요): 이름이 있던 옛 저장본의 기본 제목은 이행 뒤 "보리의"가 된다. 표지는 그대로지만 내보내기 파일명이 "보리의 2027 (...).pdf"에서 "보리의 (...).pdf"로 바뀐다. 연도를 파일명에 남길지 정한다. 남기려면 이행값을 "보리의"가 아니라 "보리의 연도"로 두고 표지 판정도 맞춰야 한다.
- REV-010 (P2): `setPhotoRange`는 제목이 `"{이전 연도} 달력"`과 같으면 지운다. 사용자가 직접 그 글을 썼다면 연도를 바꿀 때 지워진다. 기본 제목과 구별할 수 없으므로 의도된 동작인지 확인한다.
- REV-011 (P3): `subject.name`은 새 코드에서 아무도 쓰지 않는다. 옛 값은 저장 파일과 스토어에 남고 이행이 읽을 때만 쓰인다. 이행 때 비워 두면 저장본이 정리된다. 기능 영향 없음.
- REV-012 (P3): QA-104(이름 있는 달력의 "2027 달력" 직접 입력을 "이름의"로 덮는 문제)는 이름 칸과 `coverTitle`의 이름 분기가 없어져 해당 없음. QA-104는 닫아도 된다.

### 빌드 18 정적 점검 (2026-12-26, hanhae-qa, 커밋 안 함, push 안 함)

검사: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `swiftc -parse` 전 파일(`modules/calendar-core/ios/*.swift`) 오류 0. Swift 컴파일(SDK 링크와 타입 검사)은 이 맥에서 확인 못 함, EAS 빌드 18 로그에서 확인.
P0: 없음. P1: QA-105 한 건을 직접 고침. P2 열림: REV-007, REV-010 (결정 필요).

Gilbert 수정 반영 (REV-008, REV-009):
- REV-008 처리됨: `Renderer.swift`에 `docTitle(_:)` 추가. PDF 메타 Title(`kCGPDFContextTitle`)이 빈 제목이면 "{연도} 달력"을 쓴다. 파일 이름도 같은 함수를 쓰므로 맞춰진다.
- REV-009 처리됨: 같은 `docTitle`로 제목에 연도가 없으면 뒤에 연도를 붙인다("보리의" → "보리의 2027"). 파일 이름에 연도가 다시 들어간다. 이행 값을 바꾸지 않아도 되므로 표지는 그대로다. 기기 확인은 빌드 18 절차 23-8.

- QA-105 (P1, 직접 고침): `migrate`의 `migrateTitle`은 `loadLastProject`마다 돈다. 이름이 남아 있으면 사용자가 표지 제목을 비우고 앱을 다시 켤 때 "{이름}의"가 되살아났다(빈 제목을 옛 기본값으로 판정). 고침: 이행 때 `subject.name`을 `''`로 비운다(`storage.ts` `migrate`). 이름은 새 코드에서 아무도 안 쓰므로 기능 영향 없다. 이행은 한 번만 일어난다(이름이 비면 `migrateTitle`은 제목을 그대로 둔다). 기기 확인: 빌드 18 절차 23-6, 23-7.
- REV-011 처리됨: 이행 때 `subject.name`을 비우므로 저장본이 정리된다.
- REV-012: 확인함, 닫음.

REV-007 (P2, 열림): 아직 고치지 않았다. 띠와 첫 소개가 읽기 실패 때 다시 뜬다. 이번 빌드 범위 밖이라 Gilbert 판단 대기. 기기에서 띠가 반복되면 그때 고친다.
REV-010 (P2, 결정 필요): 표지 제목이 "2026 달력"이었는데 기간 연도를 2027로 바꾸면 제목이 비워진다. 기본 제목으로 판정하는 동작이 의도인지 Gilbert 확인. 기기 절차 23-6의 5번.

추가로 본 것 (눈 검사, 문제 없음): 휠 값은 항상 있으므로 `draftOk`는 이름만 본다. 월을 바꾸면 일은 `Math.min`으로 맞춘다(2월 29일은 28일로). `@react-native-picker/picker` 2.11.4는 `node_modules/expo/bundledNativeModules.json`(SDK 58)과 같은 버전이다. `A4_PRICE_FALLBACK`은 `store/pro.ts`에 있고 `export.tsx`와 `Intro.tsx`가 같이 쓴다. 작은 화면(667pt)은 조각 창 높이 `winH`가 207pt로 떨어지고 페이지는 ScrollView라 넘쳐도 잘리지 않는다(기기 확인 23-1).

REV-010 닫음 (12/26 Gilbert 결정): 연도만 든 옛 제목("2026 달력")은 연도를 바꾸면 비우는 지금 동작 유지. 옛 연도가 박힌 제목이 남는 쪽이 더 이상하다.

## 리뷰 (2026-12-28, 빌드 19 표지 연도 없음, 미커밋, reviewer)

P0: 없음. P1: 1건 직접 수정 (`src/app/export.tsx` 인쇄 사양 첫 줄의 "{연도} 달력" 기본값을 "달력"으로, Swift `docTitle`과 맞춤).

검사한 것: `swiftc -parse` Renderer.swift 종료 0 (의미 검사는 MediaIntelligence 없는 Xcode라 불가, EAS 빌드 로그로 확인). `npm run typecheck`, `npx eslint .` 종료 0. 제목 맞춤 루프는 start에서 minSize까지만 내려가 음수나 무한 반복이 없다. 미리보기와 PDF는 같은 `drawCover` 경로를 타고, 글자 재기(`titleFits`)와 그리기(`GlyphText`)가 같은 `CTFontCreateWithName(fontName)`을 쓴다. 재단 안전 영역은 A4 미니멀 아래 287mm, B5 아래 247mm, 좌우 13mm 이상이라 모두 안에 든다. 이행은 `titleVersion` 2를 저장한 뒤 한 번만 돈다.

| ID | 우선순위 | 상태 | 내용 |
|---|---|---|---|
| REV-013 | P2 | 열림 | `docs/design/templates.md` 41, 161, 162, 166행이 표지 연도와 뒷표지 연도를 아직 적고 있다. `docs/design/mockups/minimal.html`, `fullbleed.html`, `fonts.html`도 표지 연도 표기가 남아 있다. 정본 스펙이라 hanhae-designer가 고친다. |
| REV-014 | P2 | 열림 | `src/app/index.tsx` 31행 홈 예시 카드 "우리 아이의 2027"에 연도가 고정돼 있다. 예시 문구라 PDF와 무관하지만 "연도 고정하지 마" 지시와 맞지 않는다. Gilbert 확인 뒤 바꾼다. |
| REV-015 | P2 | 열림 | `baseline` 앵커(B5)는 제목 칸 아래 끝을 기준선 값 그대로 쓰고 글자 아래 여백(descender)을 빼지 않는다. 예전 연도 기준선보다 글자가 조금 아래로 내려갈 수 있다. 기기 미리보기에서 예전 빌드와 나란히 보고 판단한다. |
| REV-016 | P2 | 열림 | `migrate`는 저장하기 전까지 옛 저장본마다 다시 돈다. 판 번호 2는 다음 저장 때 디스크에 들어간다. 결과는 같아서 동작 문제는 없고, 기기 절차 24-7에서 저장 뒤 재실행으로 확인한다. |

Gilbert 결정 필요 (코드 변경 없음): 이름이 있는 옛 저장본은 제목이 비었을 때 이행 뒤 제목이 "{이름}의"가 된다. 그래서 표지에 "보리의"만 남는다(연도 없음). 이름 없는 저장본은 사진만 나온다. 이 동작이 의도인지 확인한다.

## 리뷰 (2026-12-28, 빌드 20 뒷표지 없앰, 미커밋, reviewer)

P0: 없음. P1: 없음 (14쪽 전제가 코드에 남은 곳 없음, 아래 grep 확인). 직접 수정: `Renderer.swift` 주석 `MARK: 표지, 뒷표지`를 `표지, 월`로 (동작 변화 없음). 나머지는 문서와 기기 절차를 13쪽으로 고침.

검사한 것: `npm run typecheck` 종료 0, `npx eslint .` 종료 0, `xcrun swiftc -parse` `modules/calendar-core/ios/*.swift` 전 파일 0. 전 레포 grep으로 14쪽, 뒷표지, backCover, pageCount, PAGE_COUNT를 확인했다. 코드는 `Renderer.pageCount`와 `PAGE_COUNT` 둘 다 13이고, 원본 받기 루프와 진행률(`pageCount`)과 `photo(at:)` 범위(0~12)가 맞다. Intro와 export의 쪽수 문구는 `PAGE_COUNT`를 써서 자동으로 13쪽이 된다. 미리보기 캐시는 메모리 키(`version|index`)뿐이고 디스크 캐시 키는 없다(미리보기 PNG는 UUID 이름으로 저장 후 정리). 옛 빌드 JS가 13번을 요청해도 Swift가 12로 고쳐 그려 죽지 않는다(REV-017 참고). 온보딩 Intro와 docs/store 심사 문구에는 14쪽 서술이 없었다.

처리한 문서 (13쪽 기준으로 고침): `docs/design/templates.md` (뒷표지 사양 A-3, B-3, 14-4는 폐기 표시, 페이지 수 검수 기준, Swift 변경 목록 1번, JS 참고 항목, 14-8 표, 15절 쪽수 문구), `docs/design/fonts.md`, `docs/design/mockups/minimal.html`과 `fullbleed.html` (뒷표지 블록 제거), `docs/qa/scenarios.md` M-01, M-10, M-14, `docs/qa/device-test.md` (D-08, 검사 스크립트 `--pages 13`, 21-5 쪽수, 24-4 폐기 표시, 25절 추가), `docs/tasks.md` F-41 (표지, 1월, 12월).

| ID | 우선순위 | 상태 | 내용 |
|---|---|---|---|
| REV-017 | P2 | 열림 | `CalendarCoreModule.swift` `renderPreview`가 `min(max(0, pageIndex), Renderer.pageCount - 1)`로 인덱스를 자른다. 13을 요청하면 에러 없이 12월을 다시 그린다. 죽지는 않지만 범위 밖 요청을 조용히 삼킨다. 범위 밖이면 에러를 던지는 쪽이 낫다(기기에서 재현할 일은 없음, 코드 판단). |
| REV-018 | P2 | 열림 | `Renderer.swift` `RenderProject.photo(at:)`가 `index > 12`를 상수로 박아 둔다. `pageCount` 13과 따로 바뀔 수 있다. `Renderer.pageCount - 2` 같은 식으로 한 곳에 묶는다. |
| REV-019 | P3 | 열림 (기록만) | 역사 기록에 남은 14쪽 서술은 고치지 않았다: `docs/design/review-frontend-design.md` P2-14, `docs/qa-issues.md` 37, 897행, `docs/qa/device-test.md` 24절 본문 (24-4는 폐기 표시만). |
| REV-020 | P3 | 열림 (기록만) | `.claude/agents/hanhae-designer.md` 설명 "(표지, 12개월, 뒷표지)"가 남아 있다. 에이전트 정의 파일이라 이번 작업에서 고치지 않았다. Gilbert 또는 설정 담당이 고친다. |

REV-013 (표지 연도 문서와 목업): 일부 처리. 뒷표지 블록은 목업 두 개에서 빠졌고 `templates.md` 뒷표지 연도 항목은 폐기 표시됐다. 표지 연도 서술과 `mockups/fonts.html`은 아직 남아 있다.

기기 확인: `docs/qa/device-test.md` 25절 (13쪽, 미리보기 마지막 12월, 인쇄 파일 화면 문구). 빌드 20 Swift 컴파일 오류 0은 EAS 로그에서 확인한다.


## 리뷰 (2026-12-28, 따뜻한 가족 앨범 디자인, 미커밋, reviewer)

P0: 없음. 키와 토큰 노출 없음(diff 검색 0건), 사진 원본 경로 변화 없음. Swift 형식 검사 통과, typecheck와 eslint 종료 0.

P1 직접 수정 (3건):
- `Renderer.swift` `renderPDF`: 명조 파일이 없을 때 고딕으로 조용히 찍던 것을 경고 문구로 알리게 했다(`Fonts.serifAvailable`). 템플릿 문서의 "조용히 바꾸지 않는다" 원칙과 맞춘다.
- `design.tsx`: 글꼴 칩(고딕, 명조) 행을 없앴다. Swift가 `project.font`를 무시하므로 칩이 무의미했다. `SERIF_ENABLED` import도 뺐다. `flags.ts` 주석을 새 기준으로 고쳤다.
- `preview.tsx`: 안전선 점선 색 하드코딩 `#1c7ed6`을 `colors.accent`로 바꿨다.

검사한 것: Swift 형식 검사 (`xcrun swiftc -parse` 전 파일 0, iOS 시뮬레이터 SDK 타입 검사를 ExpoModulesCore 스텁으로 Renderer, PrintOutput, PhotoLoader, CalendarRules 4개 파일에 적용해 종료 0), 전 레포에서 `GradientRect`, `gradient`, `drawScrim`, `serifBold`, `Fonts(serif:`, `verify(serif:` 잔여 참조 0건, 명조 TTF의 PostScript 이름 `GowunBatang-Regular` 확인, 앱 소스의 비ASCII 글자 613종 중 명조 서브셋에 없는 것은 `✓`와 `÷` 2자뿐(표시는 고딕 또는 시스템 대체), 흰 글자 대비는 surface on accent 약 7:1, quiet on bg 약 5:1로 통과.

| ID | 우선순위 | 상태 | 내용 |
|---|---|---|---|
| REV-021 | P2 | 열림 | `PrintOutput.swift` `PrintInk` 주석이 "검정 글자는 K100만 쓴다"인데 `Palette.ink`는 K85다. 주석을 새 기준(K85)으로 고친다. |
| REV-022 | P2 | 열림 | `Renderer.swift` `drawPolaroid`에 `setShadow`(투명 효과)가 남아 있다. `polaroidEnabled`가 꺼져 있어 PDF에는 안 나오지만, 켜기 전에 평탄화하거나 그림자를 없애야 한다. |
| REV-023 | P2 | 열림 | `Renderer.swift` `FontMissingException` 주석의 "시스템 글꼴로 조용히 바꾸지 않는다(templates.md 13절 6항)"는 명조 대체 규칙과 어긋난다. 명조 대체 쪽 규칙을 주석에 옮긴다. |
| REV-024 | P2 | 열림 | `Flow.tsx` 화면 제목은 명조 26pt, `ui.tsx` `Screen` 제목은 명조 30pt다. 같은 역할 제목 크기가 두 가지다. 하나로 맞춘다. |
| REV-025 | P3 | 열림 (기록만) | `✓`(체크 표시)와 `÷`가 명조 서브셋에 없다. 시스템 대체로 보이지만 기기에서 모양을 본다. `subject.tsx`, `Intro.tsx`의 체크 글자. |
| REV-026 | P3 | 열림 (기록만) | `templates.md`와 `fonts.md` 본문의 옛 그라데이션, Bold, `project.font` 서술은 맨 위 새 방향 블록으로 대체만 했다. 본문은 역사 기록으로 남겼다. |
| REV-027 | P3 | 열림 (기록만) | `templates.md` 107행의 가운데점은 기존 문서 문장이라 고치지 않았다. |

기기 확인: `docs/qa/device-test.md` 26절.
