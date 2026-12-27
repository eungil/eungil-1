import type { PageSpec } from '@/modules/calendar-core';
import { OTHER_PRESETS_ENABLED } from '@/src/lib/flags';
import { seoulYmd } from '@/src/lib/dates';
import { MINIMAL_MONTH_FRAME_MM } from '@/src/lib/render';
import type { CalendarProject, MonthSlot } from '@/src/types/project';

/** 인쇄소별 프리셋은 제휴 인쇄소가 정해지면 확정한다. */
export const PAGE_PRESETS: Record<PageSpec['preset'], PageSpec> = {
  'wall-a4': {
    preset: 'wall-a4',
    widthMm: 210,
    heightMm: 297,
    bleedMm: 2,
    safeMm: 5,
    photoWidthMm: MINIMAL_MONTH_FRAME_MM.w,
    photoHeightMm: MINIMAL_MONTH_FRAME_MM.h,
  },
  /** 무료 B5(182x257). 미니멀 월 사진 칸 156x117 (Swift MonthSpec.minimalB5) */
  b5: {
    preset: 'b5',
    widthMm: 182,
    heightMm: 257,
    bleedMm: 2,
    safeMm: 5,
    photoWidthMm: 156,
    photoHeightMm: 117,
  },
  'wall-a3': {
    preset: 'wall-a3',
    widthMm: 297,
    heightMm: 420,
    bleedMm: 2,
    safeMm: 5,
    photoWidthMm: 297,
    photoHeightMm: 226,
  },
  desk: {
    preset: 'desk',
    widthMm: 200,
    heightMm: 150,
    bleedMm: 2,
    safeMm: 5,
    photoWidthMm: 100,
    photoHeightMm: 130,
  },
};

/**
 * 화면이 고를 수 있고 저장본에 남길 수 있는 판형. 플래그가 꺼져 있으면 A4 벽걸이로 바꾼다.
 * 저장본(migrate)과 판형 선택(setPreset)이 모두 이 함수를 거친다.
 */
export function usablePreset(id: PageSpec['preset'] | undefined): PageSpec['preset'] {
  if (id && (OTHER_PRESETS_ENABLED || id === 'wall-a4' || id === 'b5') && PAGE_PRESETS[id]) return id;
  return 'b5';
}

/**
 * 이 사용자가 받을 판형. 무료는 B5, Pro는 벽걸이 A4.
 * 미리보기, 해상도 검사, 크롭 칸, 내보내기가 모두 이 값을 쓴다. 프로젝트의 page 필드는 더 이상 고르는 값이 아니다.
 */
export function printTarget(isPro: boolean): PageSpec {
  return PAGE_PRESETS[isPro ? 'wall-a4' : 'b5'];
}

export function newProject(now = new Date()): CalendarProject {
  // 연말(10~12월)에는 올해 사진으로 내년 달력을, 그 외에는 작년 사진으로 올해 달력을 만든다.
  const { year, month } = seoulYmd(now);
  const photoYear = month >= 10 ? year : year - 1;
  const months: MonthSlot[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    assetId: null,
    crop: [0, 0, 1, 1],
    locked: false,
    memo: '',
  }));
  return {
    id: `${now.getTime()}`,
    title: '',
    subject: { mode: 'me', ids: [], name: '', birthday: null, info: {} },
    photoRange: { from: `${photoYear}-01-01`, to: `${photoYear}-12-31` },
    calendarYear: photoYear + 1,
    titleVersion: 2,
    weekStart: 'sun',
    template: 'minimal',
    font: 'sans',
    page: PAGE_PRESETS.b5,
    cover: { assetId: null, crop: [0, 0, 1, 1] },
    months,
    anniversaries: [],
    updatedAt: now.toISOString(),
  };
}
