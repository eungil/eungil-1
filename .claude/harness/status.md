# 한해달력 현재 상태

어느 Claude 계정에서 작업하든 이 파일이 상태의 정본이다. 작업 전 읽고, 끝나면 고쳐서 커밋한다.

마지막 갱신: 2026-12-22 사람 묶기 FaceGroupAnalyzer 미커밋 변경 점검 (typecheck, eslint 종료 0, swiftc -parse 전 파일 0, P1 두 건 직접 고침: QA-067 캐시 토큰 v2, QA-068 작업 폴더 지우기 시점, P2 목록 QA-069 ~ 077 기록, 기기 절차 19절 추가, 커밋 안 함). 이전: 2026-12-21 빌드 12 TestFlight 업로드 완료 기록, QA-065 (a) 정리 코드 점검(P0, P1 없음, 커밋 a71a57f, 85eedc0, e9fa9fa 검토, push 안 함), 빌드 13 준비 상태 기록. 이전: 2026-12-19 빌드 12 점검 뒤 QA-065 (a) 처리 (커밋 전, push 안 함, QA-063 직접 수정, QA-064 처리, QA-066 기록, 빌드 11 업로드 완료 기록). 이전: 2026-12-19 (홈 '새 달력 만들기'에 확인 창과 저장본 삭제 연결(index.tsx start, deleteCalendar), device-test 18-19 흐름 기준으로 고침. 네이티브 리뷰 처리: QA-055, 056 처리됨, QA-060, 061 수정, QA-062 기록. 이전: 2026-12-18 (정적 점검 뒤 QA-055 수정 18feda7, 주인공 흐름 새 순서 기준 기기 절차 18절 재작성, QA-056 ~ 059 기록. 이전: 주인공 단계 개편 A안 F-33 구현: 찾는 중, 고르기, 확인 3화면과 직접 알려 주기 분기, 단계 막대. 기기 확인 대기. 이전: 2026-12-16 (2차 정적 점검: QA-050 ~ 052, REV-1216-07 ~ 09, 11 수정 커밋 반영, 건너뛰기 뒤 '다음'이 주인공을 지우던 QA-054 직접 수정, 기기 18-9 추가. 이전: 정적 점검 뒤 QA-047, QA-048 수정, 기기 절차 18절 추가. 이전: 빌드 10 기기 피드백 세 건 구현: 주인공 화면 단순화 F-22, 기념일 목록과 이름 꾸미기 F-25, REV-1212-02, 잠금 개념 숨김). 이전: 2026-12-11 (흐름 재설계 미커밋 변경 QA와 정적 점검, QA-043 ~ QA-045 추가). 이전: 2026-12-08 (첫 EAS production 빌드 성공과 TestFlight 업로드, 앱 이름 또 한 살, 제목 확정 T-37, 문서 표시 이름, 번들 ID 확정. 디자인 스펙 반영, Renderer 재작성, reviewer와 qa 통과 후 push. 이후 가격 결정과 PM 문서 갱신)

## 지금
- 12/22 사람 묶기 FaceGroupAnalyzer (빌드 14 후보, 커밋 전, push 안 함, iOS 27 전용): 미커밋 변경은 `FaceGroups.swift`(새 파일), `Subjects.swift`, `AnalysisStore.swift`, `CalendarCoreModule.swift`, `CalendarCore.types.ts`, `eas.json`(이미지 Xcode 27.1). 검사: typecheck, eslint 종료 0, `swiftc -parse` 전 파일 0. 로컬 SDK는 26.2라 `MediaIntelligence` 쪽은 컴파일을 못 했다. **EAS 빌드 14 로그에서 Swift 컴파일 오류 0 확인 전에는 기기 시험을 시작하지 않는다.**
  - 직접 고침 P1: QA-067 (캐시 토큰 `v1`이라 업데이트 기기가 옛 찾기 결과를 받음, `v2`로 올림), QA-068 (작업 폴더를 분석기 호출 전에 지워 파일이 늦게 읽힐 수 있었음, 분석기 뒤로 옮김). 리뷰 P2 목록(Jaccard, deleteAssets, try? 삼킴, 재읽기, RC 이미지, 시간 추정치)은 QA-069, 070, 071, 072, 073, 074에 적었다. RC 이미지는 뜻을 레포에서 못 찾아 Gilbert 확인 대기.
  - 이번에 새로 본 P2: QA-075 (iOS 27 미만에서도 얼굴 배열을 메모리에 담음), QA-076 (묶는 단계 진행률이 멈춤). P3 QA-077.
  - 기기 확인: `docs/qa/device-test.md` 19절 (빌드 12와 14를 번갈아 같은 기간으로 비교, 할아버지와 엄마 분리, 아이 묶음, 찾기 시간, 재시작 뒤 주인공). 18-20은 빌드 13 또는 14 첫 실행에서.
  - 정적 추적: `docs/qa/scenarios.md` 13절.
- 12/21 빌드 12 TestFlight 업로드 완료. 빌드 12 범위는 b6f6a48까지로 본다 (QA-065 정리 커밋 a71a57f 이후는 빌드 13). **Gilbert 기기 확인 대기**: `docs/qa/device-test.md` 18-5, 18-6, 18-14, 18-15, 18-17, 18-19.
- 12/21 빌드 13 준비 상태 (QA-065 (a) 정리, 로컬 커밋 a71a57f, 85eedc0, e9fa9fa, push 안 함): 바뀐 것은 JS뿐 (`src/lib/storage.ts`, `src/app/index.tsx`). Swift 변경은 빌드 12에 이미 있다. typecheck, eslint 종료 0. P0, P1 없음 (코드 추적 여섯 시나리오, 기기 미확인). 기기 확인: `docs/qa/device-test.md` 18-20 (옛 빌드가 남긴 숨은 달력의 주인공). 열린 P2: 정리 중 놓기 순서 (리뷰 P2-1, `docs/qa-issues.md` 12/21 절). 빌드 13 올리기 전 Gilbert 판단 필요: 놓기를 파일 삭제 앞으로 바꿀지.
- 12/19 빌드 11 업로드 완료: EAS 빌드 11 (커밋 431b24d), TestFlight Delivery c82f1e65. **Gilbert 기기 확인 대기**: `docs/qa/device-test.md` 18-5, 18-6, 18-14, 18-15, 18-17.
- 12/19 빌드 12 준비 (hanhae-qa 점검, 커밋 1d31296 ~ dcd386e 범위와 이번 수정, push 안 함): typecheck, eslint 종료 0, `swiftc -parse` 전 파일 통과. P0 없음. 직접 고친 P1 QA-063 (홈 저장본 상태가 옛 값이라 삭제가 건너뛰어지고 '이어서 만들기'가 사라짐, 홈 포커스 때 다시 읽고 삭제 대상도 디스크에서 읽음, `src/app/index.tsx`). 열린 P2 QA-064 (삭제 파일 실패 때 조용히 남음), QA-065 처리됨 (12/19 Gilbert 결정 (a): 앱을 켤 때 세션이 가리키지 않는 저장 달력 파일을 지우고 고정 주인공을 놓는다, 기기 18-20). P3 QA-066. 기기 확인: `docs/qa/device-test.md` 18-19 (1 ~ 8번 재작성), Swift 컴파일은 빌드 12 EAS 로그에서 확인(REV-1219-01 포함). 이슈: `docs/qa-issues.md` 12/19 빌드 12 점검 절.
- 12/19 네이티브 리뷰 처리 (hanhae-qa, 빌드 11 대상, 커밋 전, push 안 함): typecheck, eslint 종료 0, `swiftc -parse` 전 파일 통과. Swift 실제 컴파일은 이 맥에서 rsync 권한 문제로 못 해서 **빌드 11 EAS 로그에서 확인 필요** (REV-1218-03 포함). 처리: QA-055, QA-056 처리됨(기기 확인 대기). QA-060 (기간 바꾼 뒤 옛 고른 사람이 남던 회귀, 확인 화면이 고른 기간을 저장해 다른 기간이면 keep을 비움), QA-061 (업데이트 뒤 주인공 얼굴이 칩에서 실루엣, Thumb 주소 이전 + OnCreate로 이전 먼저 실행). REV-1218-01, 02(Gilbert 결정 반영), 06 처리됨. 새 P2 QA-062 (다른 기간 갔다 돌아오면 캐시를 못 써서 전체 분석, 성능만, 판단 필요). 기기 확인: `docs/qa/device-test.md` 18절 빌드 11 항목 18-14 ~ 18-18 (업데이트 뒤 얼굴, 뒤로 갔다 재진입, 실루엣, 기간 바꿈 시간, 건너뛰기 기록).
  - Gilbert 결정 (12/19) 반영: (1) QA-054 연장: 유지, 닫힘. 기간을 바꾸고 건너뛰어도 고른 주인공은 비우지 않는다 (코드 없음). (2) 고정 주인공 정리: 달력을 지우면 그 달력이 고른 주인공을 지운다. 다른 저장 달력이 같은 id를 쓰면 남긴다. 구현은 `deleteCalendar`(storage.ts)와 native `releaseSubjects`. 호출처는 홈 '새 달력 만들기'로 정했다 (Gilbert 결정 12/19, 삭제 화면은 만들지 않음). 저장본이 있으면 확인 창 "새 달력을 만들까요?"를 띄우고, 새로 만들기 때 삭제 뒤 reset. 기기 18-19 대기. (3) QA-062: 기기 18-17 시간을 보고 정한다. 지금은 손대지 않는다.
- 12/18 정적 점검 (hanhae-qa, 0a99d84, 91d7c73, 136353d, 18feda7, push 안 함): typecheck, eslint 종료 0. P0 없음. P1 QA-055 직접 고침 (같은 기간 다시 찾을 때 고른 주인공이 전부 빠짐, 얼굴 id가 매번 새로 생기는 native 특성, 같은 기간이면 목록 재사용 + 빠진 수 안내). 열린 P2: QA-056 (앱 종료 뒤 이어하기에서 선택 복원 안 됨, 안내만, Swift 변경 필요, hanhae-swift 확인), QA-054 연장 (기간 바꾼 뒤 건너뛰기 옛 id, Gilbert 결정 필요), QA-057 (찾는 중 백그라운드). P3 QA-058, QA-059. 기기 확인: `docs/qa/device-test.md` 18절 (새 흐름 기준 18-1 ~ 18-13). 시나리오: `docs/qa/scenarios.md` 12절 W-01 ~ W-16. 이슈: `docs/qa-issues.md` 12/18 정적 점검 절.
- 12/18 주인공 단계 개편 A안 (F-33, 구현 완료, push 안 함, 기기 확인 대기): 한 화면을 셋으로 나눔. 흐름은 기간, 찾는 중 (`subject-search.tsx`, 30초, 20초 뒤 건너뛰고 직접 알려 주기), 고르기 (`subject.tsx`, 2열, 최소 1명, "N명으로 계속"), 확인 (`subject-confirm.tsx`, "사진 고르기 시작", "다시 고르기"), 사진 찾기. 직접 알려 주기는 `pick-subject.tsx` (`from=search`면 고르기로 replace). 단계 막대와 아래 고정 버튼은 `src/components/Flow.tsx`. 이어서 만들기는 찾는 중을 거쳐 선택을 되살림. 분석 리다이렉트(QA-035, 050)는 찾는 중으로. 기기 확인 항목은 docs/tasks.md F-33 행. 검사: typecheck, eslint 통과.
- 12/16 2차 정적 점검 (hanhae-qa, 로컬 커밋 8dc6ea9, fc0f200, b2886df 뒤 QA-054 수정 커밋, push 안 함): typecheck, eslint 통과. P0 없음. 새 P1 QA-054 (찾기 건너뛰고 '다음'을 누르면 고른 주인공이 지워짐)를 직접 고침. 열린 P3는 REV-1216-12(저장본 축소 안내가 '다음' 전까지 뜸), REV-1216-13(건너뛰기 뒤 문구). 기기 확인: `docs/qa/device-test.md` 18-9 (무응답 버튼, 건너뛰기 뒤 선택 유지), 18-3 4번, 18-4 5번 문구. `docs/qa-issues.md` 2차 정적 점검 절.
- 12/16 정적 점검 (hanhae-qa, 커밋 4개 대상): typecheck, eslint 통과. P0 없음. P1 두 건 직접 고침: QA-047 (직접 등록한 주인공이 자동 찾기 뒤나 화면 재진입 때 사라짐, 등록분을 따로 보관), QA-048 (저장본 주인공이 5명을 넘을 수 있음, 이어서 만들기 때 자름). P2 4건, P3 1건은 `docs/qa-issues.md` 12/16 정적 점검 절. 기기 확인: `docs/qa/device-test.md` 18절 (주인공 5명, 직접 등록 유지, 기념일 목록, 잠금 숨김과 되돌리기, 이름과 표지 제목). push 안 함.
- 12/16 빌드 10 기기 피드백 구현 (커밋 전, hanhae-app 작업, push 안 함). typecheck, eslint 통과. Gilbert 기기 확인 포인트:
  - 주인공: 이름과 생일 칸 없음, 모드 칩 없음. 사람과 반려동물을 한 격자에 사진 많은 순으로 보임. 여러 명 고르기, 6명째 누르면 안내, "2/5" 표시, "직접 추가", 아무도 안 고르면 Note, '다음'은 항상 켜짐. 모드는 자동(반려동물만 pet, 1명 child, 2명 이상과 섞임 family)
  - 꾸미기: "이름"(표지 제목 기본값에 씀), "표지 제목", 기념일 목록 추가, 고치기, 삭제, 월과 일 고르기(2월 29일은 윤년 아니면 28일), 30개 상한. 생일을 쓰던 옛 프로젝트는 "{이름} 생일" 한 줄로 바뀌어 있어야 한다
  - 같은 날 기념일 두 개는 달력에 한 줄(", "로 합침)
  - 월 상세: 🔒과 잠그기 칩 없음. 직접 고른 사진이 있으면 "추천 사진으로 되돌리기" 버튼
  - 월별 칩: 앱을 껐다 켜도 주인공 얼굴이 보임(썸네일 경로를 프로젝트에 저장, 캐시가 지워지면 실루엣)
  - 판단: 되돌리기 버튼은 넣었다(잠금을 숨기면 직접 고른 사진을 되돌릴 길이 없어진다). 표지 제목 기본값은 이름이 있으면 "이름의 2027", 없으면 "2027 달력"(F-25의 "2027 달력"과 다름, 이름을 쓰던 기존 동작 유지)
- 12/11 흐름 재설계 2차 미커밋 변경 QA (hanhae-qa): typecheck, eslint, swiftc -parse 전부 통과, P0 없음. 결제 경로(무료 B5는 결제 없음, Pro A4는 `buy()`가 paid일 때만 PDF), 흐름 이동, 주인공 칩 정적 점검 통과. QA-043(12달 스와이프 뒤로)과 QA-044(이어서 만들기)는 코드에 막힌 상태라 "처리됨, 기기 확인 대기". Gilbert 기기 확인: `docs/qa/device-test.md` 17절 (빌드 10 온보딩, B5, Pro A4 샌드박스, 꾸미기, 주인공 칩). 신규 QA-046 (P3, 소개 가격 문구 하드코딩)
- 12/11 흐름 재설계 미커밋 변경 QA: 순서 홈, 기간, 주인공, 사진 찾기 (F-20), 주인공 층화 표본과 주인공별 목록 (F-10, F-11), 워터마크 제거 Swift와 JS (F-13, F-27), QA-035 가드 (F-24 a), REV-1211-01 혼합 선택 P 점수 적용. typecheck, eslint, swiftc -parse 통과. Swift 컴파일은 EAS에서 확인 (F-60). 신규 이슈 QA-043 (12달에서 뒤로 가기), QA-044 (이어서 만들기 저장본 불일치), 둘 다 P2. Gilbert 기기 확인 대기: `docs/qa/device-test.md` 16절 (빌드 10 흐름 변경). F-24 (b) 실패 화면 이름은 REV-1211-03으로 남음
- 12/9 빌드 9 TestFlight 업로드와 처리 완료(EAS 0423d5b9, 커밋 5d74104, altool 업로드). 담긴 것: 헤더 겹침 수정, 직접 고르기 '전체', 주인공 후보 묶기 수정(스키마 2, 주인공 다시 고르기 필요). Gilbert 기기 확인 대기: `docs/qa/device-test.md` 14절. 이어서 받을 것: Gilbert가 불러 줄 수정 목록, 앱 아이콘(Gilbert가 직접 그려 옴, 1024 PNG 투명 없음), 키프리스 상표(T-36, 12/10), 인앱 상품 등록, QA-035 제출 전 처리
- 12/9 문의 창구 추가(커밋 d521400, cd7586b, 5235673): 홈 "문의하기" 메일(tfather1988@gmail.com, 기기 정보 자동 기입), PDF 두 번째 공유 뒤 리뷰 요청 1회, 화면 문구 가운데점 제거. 지원 URL https://eungil.github.io/eungil-1/ , 처리방침 https://eungil.github.io/eungil-1/privacy.html (gh-pages 브랜치). 다음 빌드(10)에 포함, 확인 절차 `docs/qa/device-test.md` 15절. P3 처리 완료(처리방침 gh-pages fbf7500, 패키지 정리)
- 12/8 TestFlight 빌드 8 실기기 피드백 두 건 (로컬 커밋, push 안 함): (1) 헤더 겹침: iOS 26 Liquid Glass에서 `headerTransparent`가 기본 true라 내용이 헤더 밑으로 깔렸다. `_layout.tsx`에서 끄고 `Screen`에 `contentInsetAdjustmentBehavior="automatic"`. (2) 직접 고르기 사진 부족: `listAssets`가 달 하나만 받아서 한 달치만 나왔다. '전체' 칸을 추가해 12개월을 이어서 읽고, 빈 달은 건너뛴다. 주인공 후보는 상위 8명(`DETECT_LIMIT`)으로 4열 그리드. 기기 확인 대기.
- 12/8 주인공 후보 수정(TestFlight 8 피드백: 아이 953장, 할아버지 11장만 나옴): 원인은 특징 벡터 여유 영역 25%(배경과 옷 포함)와 한 묶음이 덩어리로 커지며 다른 사람을 삼키는 현상. 여유 영역 12%, 얼굴 6명까지 벡터, 품질 높은 얼굴부터 묶기, 전체 40% 넘는 묶음은 0.8배 임계값으로 재묶기, 사람 후보 최대 8명, 썸네일 후보 3장 대체. 분석 캐시와 주인공은 스키마 버전 2로 한 번 비워짐(주인공 다시 고르기 필요). 컴파일: 스텁 타입체크 오류 0 (전체 빌드 미확인, EAS 로그에서 확인). 기기 확인 대기: 주인공 후보에 엄마, 아빠가 나오는지, 한 카드에 두 사람이 섞이는지
- 12/8 첫 EAS 빌드 성공: production 334ffbf0, FINISHED, 빌드 번호 8 (인증서 재시도로 번호가 먼저 올라감), 커밋 fd35948. Xcode 27.1 (27A9275), Node.js 22.23.4, eas-cli 28.2.0. 전체 아카이브와 내보내기 에러 0. patch-package 적용 확인 (QA-023, QA-024 해결), Node 확인 (QA-032 해결), Swift 컴파일 확인 (QA-002 해결). 경고는 남음 (QA-022)
- 12/8 인증: Apple ID 로그인은 옛 eas-cli 18.8.1에서 "iTunes service key is empty" 뒤 Apple 500으로 실패. eas-cli 28.2.0과 App Store Connect API 키(관리자, 파일은 `~/.config/hanhae`, 환경 변수로 주입)로 해결. 팀 유형 개인. App Store Connect 앱 생성 (Apple ID 6844538072, 이름 "또 한 살", SKU `ttohansal`), `eas.json` ascAppId 커밋 3c5a482
- 12/8 업로드: `eas submit`은 non-interactive에서 API 키를 못 써서 실패. IPA를 받아 `xcrun altool --upload-app`으로 올렸다. 절차는 `docs/qa/device-test.md` 13절 (키 값은 적지 않음). TestFlight 처리 대기, 기기 확인 TF-01 ~ TF-04 남음 (12절). 이 빌드는 기기 판정이 아니다
- 12/8: QA-030(커밋 이메일 noreply, 이력은 그대로), QA-031(최소 iOS 16.4 확정, 문서 맞춤) 해결. 이력 재작성 안 함
- 12/6 결제 구조 교체(f95f10d, 리뷰어 P0 수정 4efde30, qa 통과 9ab9e2c, push): RevenueCat 계획 → expo-iap(StoreKit 2). Pro 평생 1회 비소모성, 상품 ID `PRO_LIFETIME_ID`(`src/lib/purchase.ts`). 판정은 StoreKit 거래 내역, 로컬 `pro.json`은 캐시. 복원 버튼 있음. 무료는 미리보기만(워터마크 + 저해상도, Swift `renderPreview(..., watermark)`), PDF는 Pro만. QA-001 코드 수정. 기기 확인 대기: 구매, 재시작 뒤 유지, 복원, StoreKit 설정 파일 시험(`storekit/Hanhae.storekit`, Xcode 설치 후)
- master: 스캐폴드 + 에이전트 팀 + 브랜치 병합(74d7cb1, reviewer "고친 뒤 병합") + 1차 수정
  - 앱(374e6a0, 5ef98ad): npm install 충돌 해결, eas.json과 expo-dev-client, 공유 실패 분리, 분석 재시작, 한국어 오류 문구, 페이징, Asia/Seoul 날짜, 썸네일 대체 표시
  - Swift(ecb8948, c340c99): IMAGE_DECODE_FAILED, 300장 청크와 autoreleasepool, 얼굴 데이터 백업 제외와 썸네일 캐시 이동, lock, Asia/Seoul 통일, 연사 필터, 임포트 누락 보완
  - 검사: typecheck, eslint, expo-doctor 통과. **Swift는 문법(swiftc -parse)만 확인, 컴파일 미확인**
- 이슈: `docs/qa-issues.md` (P0 0, P1 3: 결제 상태 메모리, Swift 미컴파일, 기기 복원 시 주인공)
- 디자인(12/6): 목업 확정안 = 7열 같은 폭, 칸 안 왼쪽 정렬(가운데는 비교 토글로만, Gilbert 최종 확인 대기), 좌우 여백 15mm, 격자 상자 고정
- 12/6 반영: Renderer 재작성(09768f0, 14쪽, 템플릿 2종, 폴라로이드와 명조 숨김), Pretendard 번들(698630a), 공휴일 노동절과 제헌절 추가(4388030), 사진 칸 계산 통일과 비A4 결제 전 차단(29d3dca, c422f23)
- 이번 회차 검사: reviewer 통과(P0 1건 수정), qa 1차 실패(QA-012 P0) → 수정 후 재검 통과. 기기 확인 D-10, S-18 남음
- Gilbert 결정(12/6): 템플릿 v1은 미니멀, 꽉 찬 사진 2종 / 월 메모 입력 숨김(a74047a) / 2027 노동절 대체 5/3은 미확정이라 넣지 않음
- Gilbert 결정(12/6) 가격: 무료는 사진 고르기, 템플릿, 기념일 전부 (미리보기 저해상도 + 워터마크, 내보내기 없음). Pro는 비소모성 평생 1회 ₩9,900, 워터마크 없는 300dpi PDF를 공유 시트로 내보냄 (서버 메일 없음). 출시 할인 없음. 상세는 `docs/tasks.md` 확정된 결정
- 12/6 PM 문서: `docs/tasks.md` T-18, T-19 갱신, T-31~T-34 추가 (시장조사 P1 4개), `docs/store/draft.md` 과금, 라벨, 설명문, 인앱 구매 항목 반영 (코드 미변경)
- Gilbert 결정 대기: 명조(추천: v1 고딕만, 넣으면 자주 쓰는 2,350자만 잘라 1~2MB), Xcode 설치(12/7, 무료 Apple ID로 폰 설치 빌드 가능), 개발자 계정(제출엔 필수), 12/16 제출 앞당김 여부(메모)
- 이 맥에 Xcode 없음. Gilbert가 설치 검토 중(시뮬레이터 제외 권장)
- **Gilbert 할 일**: Apple 개발자 계정, `npx eas-cli@latest init`, 결정 목록(`docs/tasks.md` 맨 아래)
- 일정: 12/7 착수, 12/10 얼굴 묶기 판단, 12/18 제출, 12/21 출시

- 12/8: 개발자 계정 승인 완료. 앱 이름 "또 한 살"(띄어 씀) 확정, 앱스토어 제목 "또 한 살: 아이 사진 달력 만들기", 부제 "우리 아이 한 해, 벽에 거는 달력". 번들 ID `com.eungil.calendar`와 인앱 상품 ID `com.eungil.calendar.pro.lifetime` 확정 (커밋 850337f 반영). 이름 코드 반영은 e30293f (app.json 이름, 화면 제목, 워터마크, PDF 메타데이터). 제목은 12/8 확정 (T-37 완료), 문서와 에이전트 표시 이름 반영 (T-35). 남음: 상표 키프리스 검색 (T-36). 타깃은 `docs/store/draft.md`
- 12/7: Xcode 26.3 설치. 회사 맥(Jamf)이라 아이폰 USB 연결과 앱 전체 로컬 빌드(React.framework rsync)는 차단 → TestFlight(EAS)로 간다, 유료 개발자 계정 필요. CalendarCore Swift 첫 실제 컴파일 성공(오류 0, 경고 11 QA-022). expo-modules-jsi Xcode 26.2+ 오류(expo #52754)는 patch-package 패치(2c31ddc), EAS 첫 빌드 로그에서 적용 확인할 것

## 다음 할 일
1. 완료: 브랜치 병합 판단(T-01), QA 시나리오(T-03)
2. Gilbert: EAS 로그인 완료 (T-04, 12/8). TestFlight 처리 뒤 TF-01 ~ TF-04 확인. 상표 키프리스 검색 "또 한 살" 9류, 16류 (T-36, 12/10). 나머지 결정 목록은 `docs/tasks.md` 맨 아래. 최우선은 T-36 (상표 결과에 따라 이름이 바뀌면 T-35 전체가 다시 열린다)
3. hanhae-app, hanhae-pm: 무료 미리보기 문구 일치 (T-32, 12/9)와 App Store Connect에 비소모성 상품 1종 ₩9,900 등록 (T-19, 유료 계정 뒤). QA-020(P1) 구매 뒤 캐시 저장 실패 시 문구 오류 수정 → 코드 수정 완료(12/6, 복원 경로 포함), 기기 B-12 확인 대기
4. hanhae-designer: 템플릿 스펙과 목업, 최소 글자 크기 (T-33) → 템플릿 수와 컷라인 결정(Gilbert)
5. 12/8 완료: EAS 첫 빌드와 업로드 (T-05, T-26 진행 중). 다음은 TestFlight 처리 끝나면 기기에서 TF-01 ~ TF-04 (`docs/qa/device-test.md` 12절), 그다음 T-06. 다음 빌드 업로드는 13절
