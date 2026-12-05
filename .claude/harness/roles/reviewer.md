# reviewer 노트 — 한해달력

공통 체크리스트에 더해 아래를 본다.

## P0
- 사진 원본이나 얼굴 벡터가 Swift 모듈 밖(JS, 파일 공유, 로그)으로 나가는지
- 키, 토큰(RevenueCat, Sentry DSN 제외한 비밀값)이 코드나 커밋에 있는지. 공개 레포다
- PhotoKit 권한 거부, limited에서 크래시
- 대량 사진(30,000장)에서 메모리 폭주: 원본을 배치 밖에서 붙잡는 코드, autoreleasepool 없음
- 결제 후 PDF 생성 실패 시 재생성 불가

## 정확성
- `CalendarCore.types.ts`와 Swift 반환 형태가 일치하는지
- 날짜: 촬영일 기준, 시간대(KST) 일관, 달력 연도와 사진 연도 혼동
- 인쇄 사양: 300dpi, 재단 3mm, 안전 5mm, 판형 크기(mm)와 포인트 변환
- 공휴일 2027년 데이터와 대체공휴일

## 구조
- Expo 규칙: `ios/` 커밋 금지, 패키지는 expo install, 화면 아닌 코드는 `src/app` 밖
