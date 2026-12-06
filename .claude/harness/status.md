# 한해달력 현재 상태

어느 Claude 계정에서 작업하든 이 파일이 상태의 정본이다. 작업 전 읽고, 끝나면 고쳐서 커밋한다.

마지막 갱신: 2026-12-06 (디자인 스펙 반영, Renderer 재작성, reviewer와 qa 통과 후 push)

## 지금
- master: 스캐폴드 + 에이전트 팀 + 브랜치 병합(74d7cb1, reviewer "고친 뒤 병합") + 1차 수정
  - 앱(374e6a0, 5ef98ad): npm install 충돌 해결, eas.json과 expo-dev-client, 공유 실패 분리, 분석 재시작, 한국어 오류 문구, 페이징, Asia/Seoul 날짜, 썸네일 대체 표시
  - Swift(ecb8948, c340c99): IMAGE_DECODE_FAILED, 300장 청크와 autoreleasepool, 얼굴 데이터 백업 제외와 썸네일 캐시 이동, lock, Asia/Seoul 통일, 연사 필터, 임포트 누락 보완
  - 검사: typecheck, eslint, expo-doctor 통과. **Swift는 문법(swiftc -parse)만 확인, 컴파일 미확인**
- 이슈: `docs/qa-issues.md` (P0 0, P1 3: 결제 상태 메모리, Swift 미컴파일, 기기 복원 시 주인공)
- 디자인(12/6): 목업 확정안 = 7열 같은 폭, 칸 안 왼쪽 정렬(가운데는 비교 토글로만, Gilbert 최종 확인 대기), 좌우 여백 15mm, 격자 상자 고정
- 12/6 반영: Renderer 재작성(09768f0, 14쪽, 템플릿 2종, 폴라로이드와 명조 숨김), Pretendard 번들(698630a), 공휴일 노동절과 제헌절 추가(4388030), 사진 칸 계산 통일과 비A4 결제 전 차단(29d3dca, c422f23)
- 이번 회차 검사: reviewer 통과(P0 1건 수정), qa 1차 실패(QA-012 P0) → 수정 후 재검 통과. 기기 확인 D-10, S-18 남음
- Gilbert 결정(12/6): 템플릿 v1은 미니멀, 꽉 찬 사진 2종 / 월 메모 입력 숨김(a74047a) / 2027 노동절 대체 5/3은 미확정이라 넣지 않음
- Gilbert 결정 대기: 명조(추천: v1 고딕만, 넣으면 자주 쓰는 2,350자만 잘라 1~2MB), Xcode 설치(무료 Apple ID로 폰 설치 빌드 가능), 개발자 계정(제출엔 필수)
- 이 맥에 Xcode 없음. Gilbert가 설치 검토 중(시뮬레이터 제외 권장)
- **Gilbert 할 일**: Apple 개발자 계정, `npx eas-cli@latest init`, 결정 목록(`docs/tasks.md` 맨 아래)
- 일정: 12/7 착수, 12/10 얼굴 묶기 판단, 12/18 제출, 12/21 출시

## 다음 할 일
1. 완료: 브랜치 병합 판단(T-01), QA 시나리오(T-03)
2. Gilbert: Apple 개발자 계정, 번들 ID 확정, 12/7까지 (T-04). 나머지 결정 목록은 `docs/tasks.md` 맨 아래
3. hanhae-designer: 템플릿 스펙과 목업 → 템플릿 수와 컷라인 결정(Gilbert)
4. 12/7 착수: 병합됨 → EAS 개발 빌드(T-05)로 Swift 첫 컴파일
