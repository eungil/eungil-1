# 또 한 살

작년 사진에서 달마다 한 장씩 골라 인쇄용 달력 PDF를 만드는 아이폰 앱. Gilbert 개인 사이드 프로젝트.

- 기획서(정본): https://claude.ai/artifact/G4Zq1mwC6798S8XddgUkDu (개요 탭, 세부 기획 탭: Swift API 명세, 데이터 모델, 추천 알고리즘, 일정, 출시 체크리스트)
- 일정: 12/7 착수, 12/10 얼굴 묶기 정확도 판단, **12/18 앱스토어 제출**, 12/21 출시
- 상태 정본: `.claude/harness/status.md` (작업 전 읽고 끝나면 고친다)
- 할 일: `docs/tasks.md` (hanhae-pm이 관리)
- 레포 규칙과 Expo 주의: `AGENTS.md`, `README.md`

## 기술 스택
Expo + Expo Router + TypeScript + Zustand, 네이티브는 `modules/calendar-core` Swift 모듈 하나(PhotoKit, Vision, UIGraphicsPDFRenderer). 결제 expo-iap(StoreKit 2, Pro 평생 1회 비소모성, 서버 없음), 빌드 EAS. 최소 iOS 16.4 (app.json deploymentTarget, Gilbert 결정 12/8).

## 지켜야 할 것
- **사진 원본은 Swift 모듈 밖으로 나가지 않는다.** JS에는 `localIdentifier`, 점수, 썸네일 경로만
- 서버 없음, 사진과 얼굴 데이터 수집 없음(앱스토어 개인정보 라벨 "수집 없음")
- `ios/`, `android/`는 손으로 만들거나 커밋하지 않는다. 네이티브 설정은 `app.json`과 config plugin
- 이 맥에는 Xcode가 없다(12/5 확인). 빌드와 기기 설치는 EAS(`npx eas-cli@latest build --profile development --platform ios`)
- 끝내기 전 `npm run typecheck`, `npx eslint .`
- 키, 토큰 값은 코드와 커밋에 넣지 않는다. 이 레포는 공개 레포다

## 에이전트
| 에이전트 | 맡는 일 |
|---|---|
| `hanhae-pm` | 범위, 컷라인, 우선순위, `docs/tasks.md`, 출시 체크리스트, 심사 자료 |
| `hanhae-designer` | 인쇄 달력 템플릿 디자인 스펙, 실제 비율 목업, 렌더 결과 검수 |
| `hanhae-swift` | `modules/calendar-core` Swift 모듈 전부, JS와의 계약(`CalendarCore.types.ts`) |
| `hanhae-app` | `src/` 화면, 상태, 저장, 결제 연결 |
| `reviewer`(공통) | 코드 리뷰. 프로젝트 기준은 `.claude/harness/roles/reviewer.md` |
| `hanhae-qa` | 시나리오, 정적 점검, 기기 테스트 절차. 실제 흐름 확인은 Gilbert가 기기에서 |

코드 변경 순서: 구현(`hanhae-swift`, `hanhae-app`) → `reviewer` → `hanhae-qa` → push.
