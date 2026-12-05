# 한해달력 현재 상태

어느 Claude 계정에서 작업하든 이 파일이 상태의 정본이다. 작업 전 읽고, 끝나면 고쳐서 커밋한다.

마지막 갱신: 2026-12-05 (hanhae-pm: docs/tasks.md 작성)

## 지금
- master: 스캐폴드(3a2900b) + 에이전트 세팅(a32de22)
- `claude/affectionate-cannon-vvhkxg`: 한 세션에서 만든 전체 흐름과 Swift 함수 구현(3572211, 41파일 +4,188줄). 리뷰 전, 미병합. 이 브랜치는 `.claude/agents`, `.claude/harness`, `CLAUDE.md`를 지우므로 병합 시 master 쪽을 유지한다
- 이 맥에 Xcode 없음 → 빌드와 기기 설치는 EAS
- 앱(hanhae-app, 12/5): 깨끗한 `npm install` 통과(react-dom 19.3.0 추가, `expo-dev-client` 추가). `eas.json` 신설(development 내부 배포 개발 클라이언트, preview, production). 공유 실패를 PDF 실패와 분리, 분석 재시작은 실제 백그라운드 복귀에만, 오류 코드별 한국어 문구(`src/lib/errors.ts`), 주인공 후보 목록 200장씩 페이징. typecheck, eslint, expo-doctor 통과. 미완: 결제 스텁은 가격 결정 전이라 그대로
- **Gilbert 할 일**: `npx eas-cli@latest init`으로 EAS 프로젝트 생성(프로젝트 ID가 생겨야 `eas build`가 된다). 계정 필요해서 에이전트가 만들지 않음
- 할 일과 컷라인: `docs/tasks.md`. 심사 자료 초안: `docs/store/draft.md`
- 일정: 12/7 착수, 12/10 얼굴 묶기 판단, 12/18 제출, 12/21 출시

## 다음 할 일
1. reviewer: 브랜치 병합 판단, 12/6까지 (T-01)
2. Gilbert: Apple 개발자 계정, 번들 ID 확정, 12/7까지 (T-04). 나머지 결정 목록은 `docs/tasks.md` 맨 아래
3. hanhae-qa: 시나리오와 기기 테스트 절차 (`docs/qa/`, T-03)
4. 12/7 착수: 병합되면 EAS 개발 빌드(T-05), 안 되면 `scanLibrary`부터 다시 (`docs/tasks.md` 병합 분기 참고)
