import type { AssetId, Crop, ISODate, PageSpec, SubjectMode } from '@/modules/calendar-core';

export type MonthSlot = {
  /** 1~12, photoRange.from이 속한 달부터 센 순서 */
  month: number;
  assetId: AssetId | null;
  crop: Crop;
  /** 사용자가 직접 고른 달은 잠겨서 '다시 추천'에도 바뀌지 않는다 */
  locked: boolean;
  memo: string;
};

/** auto: 주인공 생일처럼 앱이 넣은 기념일. 생일을 바꾸면 다시 만든다 */
export type CalendarEvent = { date: ISODate; label: string; auto?: boolean };

export type TemplateId = 'minimal' | 'fullbleed' | 'polaroid';

export type FontId = 'sans' | 'serif';

/** 달력 하나 = 이 JSON 하나. 사진은 ID로만 참조한다. */
export type CalendarProject = {
  id: string;
  title: string;
  subject: {
    mode: SubjectMode;
    ids: string[];
    name: string;
    birthday: ISODate | null;
  };
  photoRange: { from: ISODate; to: ISODate };
  calendarYear: number;
  weekStart: 'sun' | 'mon';
  template: TemplateId;
  font: FontId;
  page: PageSpec;
  cover: { assetId: AssetId | null; crop: Crop };
  months: MonthSlot[];
  events: CalendarEvent[];
  updatedAt: string;
};
