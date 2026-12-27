/**
 * 출시 범위 기능 플래그. 숨긴 기능은 화면에서 안 보이고, 렌더 요청에도 실리지 않는다.
 * 다시 켤 때는 이 파일만 고친다(Swift TemplateFlags.polaroidEnabled와 같은 기준, templates.md 10절).
 */

/** 폴라로이드 템플릿 (v1.1 재검토 전까지 숨김) */
export const POLAROID_ENABLED = false;

/**
 * 월 메모 입력 칸과 "폴라로이드 템플릿에 들어가요" 문구 (QA-011, Gilbert 결정 12/6).
 * 메모는 폴라로이드에서만 그려진다(Renderer.drawPolaroid). 그래서 폴라로이드 플래그와 같이 켠다.
 * 저장 구조(project.months[].memo)는 그대로 둔다.
 */
export const MEMO_ENABLED = POLAROID_ENABLED;

/**
 * 벽걸이 A3, 탁상형 판형 (MVP는 A4 벽걸이만, templates.md 13절 15항).
 * 꺼져 있으면 판형 칩이 안 보이고, 저장본의 A3·탁상형 값도 A4로 바꾼다.
 * 켜기 전에 Swift Renderer.requireMvpPage를 풀어야 한다. 지금은 JS만 켜면 결제 뒤 렌더가 실패한다.
 */
export const OTHER_PRESETS_ENABLED = false;

/** 명조 글꼴 선택지는 없앴다. 명조(고운바탕)는 제목과 월 숫자에 고정으로 쓰고 Swift가 project.font를 무시한다. 이 값은 저장본 호환용 render.ts effectiveFont에만 남는다 */
export const SERIF_ENABLED = false;
