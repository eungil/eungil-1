import type { ISODate } from '@/modules/calendar-core';
import { daysInMonth, isRealDate, isoDate } from '@/src/lib/dates';
import type { Anniversary, CalendarEvent } from '@/src/types/project';

/** 기념일 개수 상한(현실적인 선) */
export const MAX_ANNIVERSARIES = 30;
/** 기념일 이름 글자 수 상한 */
export const ANNIVERSARY_NAME_MAX = 12;

/** 월별 최대 일수. 2월은 윤년을 위해 29일까지 받는다 */
export const DAYS_IN_MONTH_PICK = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/**
 * 달력 연도에 붙인 날짜. 2월 29일은 윤년이 아니면 2월 28일이 된다.
 */
export function eventDate(year: number, a: Pick<Anniversary, 'month' | 'day'>): ISODate {
  const day = isRealDate(year, a.month, a.day) ? a.day : daysInMonth(year, a.month);
  return isoDate(year, a.month, day);
}

/**
 * Swift로 넘길 events. 같은 날짜에 기념일이 둘 이상이면 라벨을 ", "로 합쳐 한 줄로 만든다.
 */
export function toEvents(year: number, list: Anniversary[]): CalendarEvent[] {
  const byDate = new Map<ISODate, string[]>();
  for (const a of list) {
    const date = eventDate(year, a);
    byDate.set(date, [...(byDate.get(date) ?? []), a.name]);
  }
  return [...byDate.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([date, names]) => ({ date, label: names.join(', ') }));
}

/** 예전 저장본의 events와 birthday를 기념일 목록으로 바꾼다 */
export function anniversariesFromLegacy(
  events: { date: string; label: string; auto?: boolean }[],
  birthday: string | null,
  name: string,
): Anniversary[] {
  const out: Anniversary[] = [];
  // 생일을 맨 앞에 넣는다. 기념일이 30개를 넘어 잘릴 때 생일이 사라지지 않게 한다
  const bm = birthday && /^\d{4}-(\d{2})-(\d{2})$/.exec(birthday);
  if (bm) out.push({ name: `${name || '주인공'} 생일`, month: Number(bm[1]), day: Number(bm[2]) });
  // 생일은 위에서 넣었으므로 예전에 자동으로 넣은 생일 줄은 건너뛴다(중복 방지)
  for (const e of events) {
    if (e.auto && birthday) continue;
    const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(e.date);
    if (!m) continue;
    out.push({ name: e.label, month: Number(m[1]), day: Number(m[2]) });
  }
  // QA-052: 예전 저장본은 자르지 않는다(말없이 지우지 않게). 30개를 넘으면 꾸미기에서 새로 추가만 막힌다
  return out;
}
