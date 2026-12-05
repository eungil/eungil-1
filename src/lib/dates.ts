import type { ISODate } from '@/modules/calendar-core';

/**
 * 날짜 기준은 모두 한국 시간(Asia/Seoul, UTC+9, 서머타임 없음)이다.
 * Swift CalendarRules와 같은 기준이어야 달력 격자, 사진 날짜, 기념일이 맞는다.
 * 기기 시간대를 쓰면 해외에서 만든 달력의 날짜가 하루씩 밀린다.
 * 그래서 Date의 로컬 getter 대신 UTC getter에 +9시간을 더해 쓴다.
 */
const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** 지금(또는 주어진 시각)의 한국 날짜 연·월·일 */
export function seoulYmd(at: Date = new Date()): { year: number; month: number; day: number } {
  const d = new Date(at.getTime() + SEOUL_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** 연·월·일을 'YYYY-MM-DD' ISODate로 만든다 (month 1~12) */
export function isoDate(year: number, month: number, day: number): ISODate {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** 그 달의 날짜 수. Date.UTC의 day 0은 전 달 마지막 날이라 month를 그대로 넘긴다 */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 실제로 있는 날짜인지(윤년 포함). 기기 시간대와 무관 */
export function isRealDate(year: number, month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** 'YYYY-MM-DD' 형식이고 실제 있는 날짜인지 */
export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return !!m && isRealDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

/** 시작 연·월부터 12개월 범위의 from, to (to는 열두 번째 달의 마지막 날) */
export function twelveMonthRange(year: number, month: number): { from: ISODate; to: ISODate } {
  const endIdx = year * 12 + (month - 1) + 11;
  const ey = Math.floor(endIdx / 12);
  const em = (endIdx % 12) + 1;
  return { from: isoDate(year, month, 1), to: isoDate(ey, em, daysInMonth(ey, em)) };
}
