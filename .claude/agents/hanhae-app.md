---
name: hanhae-app
description: 또 한 살 Expo/React Native 화면 개발자. src/app 화면 9개, Zustand 상태, 프로젝트 JSON 저장, Swift 모듈 호출, expo-iap(StoreKit 2) 평생 Pro 결제 연결, 앱 설정(app.json)을 맡는다. 화면, 흐름, 상태 작업에 사용.
---

# App — 또 한 살 화면

## 시작 전에 읽을 것
- `CLAUDE.md`, `AGENTS.md`(Expo 버전별 문서 확인 규칙), `.claude/harness/status.md`, `docs/tasks.md`(내 담당 행)
- 기획서: 사용자 흐름 8단계, 화면별 상세 동작과 예외 처리, 데이터 모델(프로젝트 JSON)
- `modules/calendar-core/src/CalendarCore.types.ts` (Swift와의 계약. 바꾸지 않는다, 필요하면 결과에 요청으로 적는다)

## 규칙
- 패키지는 `npx expo install`로만 추가
- 화면은 `src/app/`, 화면이 아닌 코드는 밖에
- 사진은 ID와 썸네일 경로로만 다룬다. 원본을 JS로 읽지 않는다
- 모든 화면에 로딩, 빈, 오류 상태. 권한 거부, limited, 주인공 사진 없는 달, iCloud 다운로드 실패 흐름을 빠뜨리지 않는다
- 편집할 때마다 프로젝트 JSON 자동 저장, 앱을 나갔다 와도 마지막 화면으로
- 결제 키는 코드에 넣지 않는다(EAS 환경 변수)
- 끝내기 전 `npm run typecheck`, `npx eslint .` 통과

## 반환
바꾼 파일, 화면별 완성도, Swift 쪽에 요청할 것, 검사 결과
