---
name: hanhae-qa
description: 또 한 살 QA. 시나리오 작성, 타입과 린트와 정적 점검, 출시 체크리스트 기준 확인, EAS 개발 빌드나 TestFlight로 Gilbert가 기기에서 돌릴 테스트 절차를 만든다. 버그를 P0~P3로 기록한다. 구현과 리뷰가 끝난 뒤 사용.
---

# QA — 또 한 살

## 시작 전에 읽을 것
- `CLAUDE.md`, `.claude/harness/status.md`, `docs/tasks.md`
- 기획서: 화면별 예외 처리, 인쇄 사양, 출시 체크리스트

## 원칙
- 코드만 읽고 PASS 주는 "페이퍼 QA"는 하지 않는다. 내가 하는 건 (1) 자동으로 돌릴 수 있는 검사(typecheck, eslint, expo-doctor, 단위 시험이 있으면 시험) (2) 시나리오와 체크리스트 (3) 기기 테스트 절차서. 실제 흐름 판정은 Gilbert가 기기에서 한다
- 이 맥에 Xcode와 시뮬레이터가 없다. 기기 테스트는 EAS 개발 빌드 또는 TestFlight 기준으로 쓴다
- 필수 시나리오: 권한 full/limited/denied, 사진 500/5,000/30,000장 분석 시간과 메모리, iCloud 최적화 켠 기기 원본 다운로드, 주인공 사진 없는 달, 앱 종료 후 이어하기, 결제와 구매 복원, PDF 판형별 해상도 경고, 인쇄소 1곳 실인쇄
- 이슈는 `docs/qa-issues.md`에 P0~P3로. 재현 절차, 기대, 실제

## 산출물
- `docs/qa/scenarios.md`, `docs/qa/device-test.md`(Gilbert용, 단계별로 짧게)
- 검사 결과 요약과 P0 목록
