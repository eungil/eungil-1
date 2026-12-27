import type { AssetId, Crop, ISODate, PageSpec, SubjectKind, SubjectMode } from '@/modules/calendar-core';

export type MonthSlot = {
  /** 1~12, photoRange.from이 속한 달부터 센 순서 */
  month: number;
  assetId: AssetId | null;
  crop: Crop;
  /**
   * 사용자가 직접 사진을 고르거나 자른 달은 true. 다시 추천할 때 그대로 둔다.
   * 화면에는 드러내지 않는다(추천 사진으로 되돌리기 버튼만 있다).
   */
  locked: boolean;
  memo: string;
};

/** 매년 반복하는 기념일. 연도는 달력 연도에 붙여 Swift로 넘긴다 */
export type Anniversary = { name: string; month: number; day: number };

/** Swift 렌더러가 읽는 날짜별 라벨. renderPayload가 기념일 목록에서 만든다 */
export type CalendarEvent = { date: ISODate; label: string };

/** 고른 주인공의 표시 정보. 월별 칩에서 쓴다 */
export type SubjectInfo = { kind: SubjectKind; thumbUri: string };

export type TemplateId = 'minimal' | 'fullbleed' | 'polaroid';

export type FontId = 'sans' | 'serif';

/** 달력 하나 = 이 JSON 하나. 사진은 ID로만 참조한다. */
export type CalendarProject = {
  id: string;
  title: string;
  subject: {
    mode: SubjectMode;
    ids: string[];
    /** 주인공을 고른 기간("2026-01~2026-12"). 기간이 바뀌면 고른 주인공을 되살리지 않는다. 예전 저장본은 없다 */
    period?: string;
    /** 표지 제목에 쓰는 이름 */
    name: string;
    /** 예전 저장본 호환용. 값은 비워 두고 생일은 anniversaries로 옮긴다 */
    birthday: ISODate | null;
    info: Record<string, SubjectInfo>;
    /** 저장본을 5명으로 줄이며 뺀 주인공 수. 주인공 화면이 한 번 알리고 다음에 고르면 0이 된다 */
    trimmed?: number;
  };
  photoRange: { from: ISODate; to: ISODate };
  calendarYear: number;
  weekStart: 'sun' | 'mon';
  template: TemplateId;
  font: FontId;
  page: PageSpec;
  cover: { assetId: AssetId | null; crop: Crop };
  months: MonthSlot[];
  anniversaries: Anniversary[];
  updatedAt: string;
  /** 표지 제목 이행 판(빌드 19). 2면 옛 기본 제목 정리를 마친 저장본이다. 예전 저장본은 없다 */
  titleVersion?: number;
};
