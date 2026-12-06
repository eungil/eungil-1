/**
 * 출시 범위 기능 플래그. 숨긴 기능은 화면에서 안 보이고, 렌더 요청에도 실리지 않는다.
 * 다시 켤 때는 이 파일만 고친다(Swift TemplateFlags.polaroidEnabled와 같은 기준, templates.md 10절).
 */

/** 폴라로이드 템플릿 (v1.1 재검토 전까지 숨김) */
export const POLAROID_ENABLED = false;

/** 명조 글꼴 (고운바탕 번들은 Gilbert 결정 전까지 넣지 않는다) */
export const SERIF_ENABLED = false;
