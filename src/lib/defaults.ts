import type { PageSpec } from '@/modules/calendar-core';
import { seoulYmd } from '@/src/lib/dates';
import type { CalendarProject, MonthSlot } from '@/src/types/project';

/** 인쇄소별 프리셋은 제휴 인쇄소가 정해지면 확정한다. */
export const PAGE_PRESETS: Record<PageSpec['preset'], PageSpec> = {
  'wall-a4': {
    preset: 'wall-a4',
    widthMm: 210,
    heightMm: 297,
    bleedMm: 3,
    safeMm: 5,
    photoWidthMm: 210,
    photoHeightMm: 135,
  },
  'wall-a3': {
    preset: 'wall-a3',
    widthMm: 297,
    heightMm: 420,
    bleedMm: 3,
    safeMm: 5,
    photoWidthMm: 297,
    photoHeightMm: 226,
  },
  desk: {
    preset: 'desk',
    widthMm: 200,
    heightMm: 150,
    bleedMm: 3,
    safeMm: 5,
    photoWidthMm: 100,
    photoHeightMm: 130,
  },
};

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
    subject: { mode: 'me', ids: [], name: '', birthday: null },
    photoRange: { from: `${photoYear}-01-01`, to: `${photoYear}-12-31` },
    calendarYear: photoYear + 1,
    weekStart: 'sun',
    template: 'minimal',
    font: 'sans',
    page: PAGE_PRESETS['wall-a4'],
    cover: { assetId: null, crop: [0, 0, 1, 1] },
    months,
    events: [],
    updatedAt: now.toISOString(),
  };
}
