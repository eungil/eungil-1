import type { Crop, PageSpec } from '@/modules/calendar-core';
import { toEvents } from '@/src/lib/anniversaries';
import { POLAROID_ENABLED, SERIF_ENABLED } from '@/src/lib/flags';
import { holidaysFor } from '@/src/lib/holidays';
import type { CalendarProject, FontId, TemplateId } from '@/src/types/project';

/** 표지 1장 + 12개월 + 뒷표지 1장 (templates.md 13절 1항) */
export const PAGE_COUNT = 14;

const ALL_TEMPLATES: { id: TemplateId; label: string; desc: string }[] = [
  { id: 'minimal', label: '미니멀', desc: '위에 사진, 아래에 날짜' },
  { id: 'fullbleed', label: '꽉 찬 사진', desc: '사진이 종이 전체를 채워요' },
  { id: 'polaroid', label: '폴라로이드', desc: '흰 테두리와 메모 한 줄' },
];

/** 화면에 보여 줄 템플릿 목록. 폴라로이드는 플래그가 켜질 때만 나온다 */
export const TEMPLATES = ALL_TEMPLATES.filter((t) => t.id !== 'polaroid' || POLAROID_ENABLED);

/** 숨긴 옵션은 렌더 요청에 실리지 않는다(Swift도 폴라로이드 요청을 미니멀로 그린다) */
export function effectiveTemplate(t: TemplateId): TemplateId {
  return t === 'polaroid' && !POLAROID_ENABLED ? 'minimal' : t;
}

export function effectiveFont(f: FontId): FontId {
  return f === 'serif' && !SERIF_ENABLED ? 'sans' : f;
}

/** 미니멀 월 사진 칸 (재단선 기준 x 15, y 15, 180 x 135). Swift MonthSpec.minimal과 같다 */
export const MINIMAL_MONTH_FRAME_MM = { w: 180, h: 135 } as const;

/** 미니멀 표지 사진 칸 (재단선 기준 x 15, y 15, 180 x 240, 3:4). Swift Layout.photoFrame(cover:)과 같다 */
export const MINIMAL_COVER_FRAME_MM = { w: 180, h: 240 } as const;

/**
 * 템플릿과 페이지(표지/월)마다 사진이 차지하는 칸(mm, 재단선 기준). 크롭 화면과 해상도 검사가 모두 이 값을 쓴다.
 * 표지·월 값은 Swift Layout.photoFrame과 같아야 한다. 풀블리드는 재단 전면(표지와 월 같음).
 */
export function photoFrameMm(page: PageSpec, template: TemplateId, cover = false): { w: number; h: number } {
  const t = effectiveTemplate(template);
  if (t === 'fullbleed') return { w: page.widthMm, h: page.heightMm };
  if (t === 'polaroid') {
    // 숨김 중인 옛 계산. POLAROID_ENABLED를 켜기 전까지는 effectiveTemplate이 여기로 보내지 않는다
    const inset = page.safeMm + 7;
    const w = page.photoWidthMm - inset * 2;
    return { w, h: (w * page.photoHeightMm) / page.photoWidthMm };
  }
  // 미니멀: A4와 B5의 칸이 다르다 (Swift Layout.photoFrame, B5는 templates.md 14-8절)
  if (page.preset === 'b5') return cover ? { w: 156, h: 208 } : { w: 156, h: 117 };
  return cover ? { ...MINIMAL_COVER_FRAME_MM } : { ...MINIMAL_MONTH_FRAME_MM };
}

/**
 * 인쇄할 수 있는 판형인지. Swift Renderer.requireMvpPage와 같은 조건이다(A4 세로 유료, B5 세로 무료).
 * 결제 전에 이 값으로 막아야 결제 뒤 렌더 실패가 남지 않는다(QA-012).
 */
export function isMvpPage(page: PageSpec): boolean {
  const a4 = page.preset === 'wall-a4' && page.widthMm === 210 && page.heightMm === 297;
  const b5 = page.preset === 'b5' && page.widthMm === 182 && page.heightMm === 257;
  return a4 || b5;
}

/** checkPrint에 넘길 사양: 사진 칸을 템플릿 기준으로 바꾼다 */
export function printSpecFor(page: PageSpec, template: TemplateId, cover = false): PageSpec {
  const f = photoFrameMm(page, template, cover);
  return { ...page, photoWidthMm: f.w, photoHeightMm: f.h };
}

/** 원본 비율(w/h)인 사진에서 칸 비율(frameW/frameH)에 맞는 가운데 크롭 */
export function centerCrop(photoAspect: number, frameAspect: number): Crop {
  if (!photoAspect || !frameAspect) return [0, 0, 1, 1];
  if (photoAspect > frameAspect) {
    const w = frameAspect / photoAspect;
    return [round((1 - w) / 2), 0, round(w), 1];
  }
  const h = photoAspect / frameAspect;
  return [0, round((1 - h) / 2), 1, round(h)];
}

function round(n: number) {
  return Math.round(n * 10000) / 10000;
}

/** Swift renderPdf/renderPreview에 넘기는 JSON: 프로젝트 + 내장 공휴일 */
export function renderPayload(project: CalendarProject): string {
  return JSON.stringify({
    ...project,
    template: effectiveTemplate(project.template),
    font: effectiveFont(project.font),
    events: toEvents(project.calendarYear, project.anniversaries),
    holidays: holidaysFor(project.calendarYear),
  });
}

/** 슬롯 month(1~12)의 사진을 고를 실제 연·월 */
export function photoMonthOf(photoFrom: string, slot: number): { year: number; month: number } {
  const [y, m] = photoFrom.split('-').map(Number);
  const idx = y * 12 + (m - 1) + (slot - 1);
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function pageLabel(index: number): string {
  if (index === 0) return '표지';
  if (index >= PAGE_COUNT - 1) return '뒷표지';
  return `${index}월`;
}
