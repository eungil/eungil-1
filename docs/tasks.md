# 한해달력 할 일 (2026-12-05 기준)

## 요약
- 오늘(12/5)은 master 스캐폴드 상태. 전체 흐름 구현은 `claude/affectionate-cannon-vvhkxg`(41파일, +4,188줄)에 있고 reviewer 병합 판단 대기 중이다.
- 12/7 착수 전 두 가지가 막힌다: 브랜치 병합 결과, Apple 개발자 계정과 번들 ID 확정(Gilbert).
- 일정은 12/18 제출까지 13일. Swift는 이 맥에서 컴파일할 수 없어 매번 EAS 빌드 왕복이 든다. 기기 실험은 Gilbert가 한다.

## 컷라인
기획서 세부 기획 탭의 순서를 그대로 쓴다: 주인공 자동 후보 → 템플릿 수 → 크롭. 판단 시점은 12/10(얼굴 묶기 정확도) 과 12/13(PDF 진행률).

| 컷 | 시점 | 조건 | 줄이는 것 | 일정 영향 |
|---|---|---|---|---|
| C1 | 12/10 | 얼굴 묶기 자동 후보가 실사진 3개에서 쓸 만하지 않을 때 | 자동 후보는 보조로 내리고 "사진 3~5장 직접 고르기"를 기본으로 | 없음 (기획서에 이미 명시) |
| C2 | 12/13 | PDF 렌더링이 예정보다 늦을 때 | 템플릿 3종 → 1종(미니멀) | 템플릿은 `renderPdf` 한 곳이라 파일 수가 줄어든다 |
| C3 | 12/14 | 여전히 늦을 때 | 드래그 크롭 제거, 자동 중앙 크롭과 판형 맞춤만 | 2일 |
| 빼지 않음 | - | - | 300dpi 검사, 재단·안전 여백, 사진 기기 밖 전송 없음, 결제 후 재생성, 권한 거부·limited 흐름 | - |

## 할 일

| ID | 할 일 | 담당 | P | 크기 | 의존 | 마감 | 상태 |
|---|---|---|---|---|---|---|---|
| T-01 | `claude/affectionate-cannon-vvhkxg` 병합 판단과 충돌 정리. 브랜치는 `.claude/agents`, `.claude/harness`, `CLAUDE.md`를 삭제하므로 master 쪽 파일을 유지하고 코드만 가져온다 | reviewer | P0 | L | - | 12/6 | 진행 중 |
| T-02 | 이 문서, `docs/store/draft.md`, `status.md` 다음 할 일 갱신 | hanhae-pm | P0 | S | - | 12/5 | 완료 (커밋 대기) |
| T-03 | 시나리오와 기기 테스트 절차 작성 (`docs/qa/`) | hanhae-qa | P0 | M | T-01 | 12/7 | 진행 중 (다른 세션) |
| T-04 | Apple 개발자 계정 가입, 번들 ID(`com.eungil.hanhae`) 확정, EAS 로그인 | Gilbert | P0 | S | - | 12/7 | 대기 |
| T-05 | EAS 개발 빌드 1회 성공, Gilbert 기기 설치 | hanhae-swift + Gilbert | P0 | S | T-01, T-04 | 12/8 | 대기 |
| T-06 | 실기기 확인: `scanLibrary`, `listAssets`, `checkPrint`, 권한 흐름 | Gilbert (hanhae-qa 절차) | P0 | S | T-05 | 12/8 | 대기 |
| T-07 | `detectSubjects` (얼굴·반려동물 후보 검출, 진행률 이벤트) | hanhae-swift | P0 | M | T-05 | 12/9 | 대기 |
| T-08 | `registerSubject`와 얼굴 특징 벡터 묶기, SQLite 캐시 | hanhae-swift | P0 | M | T-07 | 12/10 | 대기 |
| T-09 | 온보딩, 권한, 범위, 주인공 선택 화면을 Swift 함수에 연결 (`src/app/index`, `range`, `subject`, `pick-subject`) | hanhae-app | P0 | M | T-05 | 12/9 | 대기 |
| T-10 | 얼굴 묶기 정확도 판단: 실사진 3개로 테스트 | Gilbert + hanhae-qa | P0 | S | T-08 | 12/10 | 대기 |
| T-11 | 12/10 판단 결과로 C1 적용 여부 결정 | hanhae-pm | P0 | S | T-10 | 12/10 | 대기 |
| T-12 | `rankMonths` 점수식 (S = 0.30Q + 0.30P + 0.20U + 0.20E), 월별 후보 5장, 다양성 | hanhae-swift | P0 | M | T-08 | 12/12 | 대기 |
| T-13 | `analyzing` 진행률과 월별 썸네일 채움, 백그라운드 일시정지 | hanhae-app + hanhae-swift | P1 | M | T-12 | 12/11 | 대기 |
| T-14 | 12개월 그리드, 월 상세, 후보 교체, 크롭 (`grid`, `month/[month]`) | hanhae-app | P1 | M | T-12 | 12/12 | 대기 |
| T-15 | `renderPdf`, `renderPreview`: UIGraphicsPDFRenderer, 300dpi, 재단 3mm, 안전 5mm | hanhae-swift | P0 | M | T-12 | 12/13 | 대기 |
| T-16 | 2027 공휴일 데이터 검수, 템플릿 3종 값 확인 (`src/lib/holidays.ts`) | hanhae-app (초안), Gilbert (검수) | P1 | S | - | 12/10 | 대기 |
| T-17 | `design`, `preview`, `export` 화면과 프리플라이트 결과 연결 | hanhae-app | P1 | M | T-15 | 12/14 | 대기 |
| T-18 | RevenueCat 연결: 구매, 복원, 결제 후 PDF 실패 시 재생성 | hanhae-app | P0 | M | T-16 (가격), T-19 | 12/14 | 대기 |
| T-19 | RevenueCat 계정, 상품 등록 | Gilbert | P0 | S | T-04 | 12/9 | 대기 |
| T-20 | `prepareOriginal`: iCloud 원본 다운로드, 최종 선택 사진만 | hanhae-swift | P1 | S | T-15 | 12/14 | 대기 |
| T-21 | 구현 묶음마다 리뷰 (P0 먼저) | reviewer | P0 | S (반복) | 각 구현 | 상시 | 대기 |
| T-22 | 실인쇄 시료 발주 (A4 벽걸이, 제휴 또는 후보 인쇄소 1곳 이상) | Gilbert | P0 | S | T-15 (PDF 1차본) | 12/11 발주, 12/15 도착 | 대기 |
| T-23 | 사진 수 측정: 500장, 5,000장, 30,000장 분석 시간과 메모리 | Gilbert + hanhae-qa | P0 | M | T-12 | 12/15 | 대기 |
| T-24 | 심사 자료: 권한 문구(이미 `app.json`에 있음, 검토), 개인정보 라벨 "수집 없음", 설명문, 스크린샷 문구 | hanhae-pm | P1 | S | - | 12/14 | 초안 (`docs/store/draft.md`) |
| T-25 | 개인정보 처리방침 페이지 URL 준비 | Gilbert | P1 | S | - | 12/14 | 대기 |
| T-26 | EAS 프로덕션 빌드, EAS Submit, TestFlight 업로드 | hanhae-swift + Gilbert | P0 | S | T-18, T-17 | 12/16 | 대기 |
| T-27 | 스크린샷 5장 촬영 (기기 실화면) | Gilbert | P1 | S | T-26 | 12/16 | 대기 |
| T-28 | 예외 흐름 확인: limited, 권한 거부, 주인공 사진 없는 달, iCloud 전용 사진 | hanhae-qa + Gilbert | P0 | M | T-26 | 12/16 | 대기 |
| T-29 | App Store Connect 제출 | Gilbert | P0 | S | T-23, T-26, T-28 | 12/18 | 대기 |
| T-30 | 출시 (12/21) | Gilbert | P0 | S | T-29 | 12/21 | 대기 |

### 병합되면 / 안 되면 (12/7~12/8)
- **병합되면** (T-01 12/6 완료): 12/7 아침 hanhae-qa가 `typecheck`, `eslint`를 돌리고, hanhae-swift가 EAS 개발 빌드를 건다(T-05). 12/7~8은 Gilbert의 계정 작업(T-04)과 빌드 대기를 맞춘다. 12/8 기기에서 T-06을 실행하고, 같은 날 T-07 검출 결과를 본다.
- **안 되면** (T-01 12/6 실패): 12/7은 master 스캐폴드에서 시작한다. hanhae-swift가 `scanLibrary`부터 다시 쓰고, hanhae-app이 화면 스텁을 채운다. 기존 구현이 날아가므로 T-07~T-15 일정이 약 3~4일 밀린다. 이 경우 12/10 판단 전에 C2를 미리 적용하는 것을 검토한다.

## Gilbert 결정 대기
긴 순서 없이 막는 순서대로 적는다.

1. **Apple 개발자 계정** 가입과 결제 (T-04, 12/7). 빌드와 기기 설치가 여기에 막힌다.
2. **번들 ID**: 현재 `com.eungil.hanhae` (app.json). 이 값으로 등록할지 확정.
3. **앱 이름 '한해달력'** 상표와 앱스토어 중복 확인 (기획서 열린 질문).
4. **가격**: 내보내기 1회 구매가 (T-19, 12/9). 무료 워터마크 JPG 범위도 함께.
5. **RevenueCat 계정**과 상품 ID (T-19). Sentry를 쓸지, DSN을 어디서 받을지 포함.
6. **공개 레포 유지 여부**: `CLAUDE.md`에 공개 레포라고 적혀 있다. 키가 노출될 위험과 `eungil/ddongski` 같은 다른 레포 방식을 비교해서 정한다.
7. **인쇄소**: 출시 프리셋에 넣을 인쇄소 선택, 제휴 여부, 시료 발주 (T-22, 12/11).
8. **CMYK 여부 충돌**: 기획서 개요 탭은 "CMYK 기본"이고, 세부 기획 탭은 "이번 출시는 RGB, CMYK는 v1.1"이다. 어느 쪽으로 출시할지 결정. 이 결정으로 인쇄소 확인 항목이 달라진다.
9. **개발 인력 가정**: 기획서 열린 질문은 "풀타임 2명(RN 1, Swift 1)" 기준이다. 실제는 Claude 에이전트와 Gilbert뿐이다. 일정을 그대로 둘지, 범위를 줄일지 정해야 한다.
10. **TestFlight 베타 10~20명**: 체크리스트는 제출 전 필수다. 12/10~18 안에 끝내기 어렵다. 제출 후 병행으로 바꿀지 결정 (PM 제안: 병행).
11. **12/10 판단 기준**: "쓸 만하지 않음"의 숫자 기준을 정한다 (PM 제안: 실사진 3개에서 주인공 자동 후보 중 실제 같은 사람 묶기 80% 이상이면 유지, 아래면 C1 적용).
12. **개인정보 처리방침 호스팅 위치** (T-25). GitHub Pages를 쓸지.

## 일정 리스크
- Swift는 이 맥에서 컴파일하지 못해서 Swift 수정 한 번마다 EAS 빌드 왕복이 든다. 빌드 대기가 길어지면 T-07~T-15 일정이 같이 밀린다.
- 실인쇄 시료는 12/11 발주해도 12/15 도착이 빠듯하다. 발주가 늦으면 색과 여백 확인이 제출 뒤로 밀린다.
