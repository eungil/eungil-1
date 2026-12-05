import type { Holiday } from '@/modules/calendar-core';

/**
 * 앱에 내장하는 한국 공휴일. 대체공휴일 포함.
 * 출시 전 체크리스트의 '2027년 공휴일·대체공휴일 데이터 검수'에서 관보와 대조한다.
 * 이후 연도는 원격 JSON으로 갱신할 예정(MVP 밖).
 */
const HOLIDAYS: Record<number, Holiday[]> = {
  2026: [
    { date: '2026-01-01', label: '신정' },
    { date: '2026-02-16', label: '설날 연휴' },
    { date: '2026-02-17', label: '설날' },
    { date: '2026-02-18', label: '설날 연휴' },
    { date: '2026-03-01', label: '삼일절' },
    { date: '2026-03-02', label: '대체공휴일' },
    { date: '2026-05-05', label: '어린이날' },
    { date: '2026-05-24', label: '부처님오신날' },
    { date: '2026-05-25', label: '대체공휴일' },
    { date: '2026-06-03', label: '지방선거' },
    { date: '2026-06-06', label: '현충일' },
    { date: '2026-08-15', label: '광복절' },
    { date: '2026-08-17', label: '대체공휴일' },
    { date: '2026-09-24', label: '추석 연휴' },
    { date: '2026-09-25', label: '추석' },
    { date: '2026-09-26', label: '추석 연휴' },
    { date: '2026-10-03', label: '개천절' },
    { date: '2026-10-05', label: '대체공휴일' },
    { date: '2026-10-09', label: '한글날' },
    { date: '2026-12-25', label: '성탄절' },
  ],
  2027: [
    { date: '2027-01-01', label: '신정' },
    { date: '2027-02-06', label: '설날 연휴' },
    { date: '2027-02-07', label: '설날' },
    { date: '2027-02-08', label: '설날 연휴' },
    { date: '2027-02-09', label: '대체공휴일' },
    { date: '2027-03-01', label: '삼일절' },
    { date: '2027-05-05', label: '어린이날' },
    { date: '2027-05-13', label: '부처님오신날' },
    { date: '2027-06-06', label: '현충일' },
    { date: '2027-08-15', label: '광복절' },
    { date: '2027-08-16', label: '대체공휴일' },
    { date: '2027-09-14', label: '추석 연휴' },
    { date: '2027-09-15', label: '추석' },
    { date: '2027-09-16', label: '추석 연휴' },
    { date: '2027-10-03', label: '개천절' },
    { date: '2027-10-04', label: '대체공휴일' },
    { date: '2027-10-09', label: '한글날' },
    { date: '2027-10-11', label: '대체공휴일' },
    { date: '2027-12-25', label: '성탄절' },
    { date: '2027-12-27', label: '대체공휴일' },
  ],
};

export function holidaysFor(year: number): Holiday[] {
  return HOLIDAYS[year] ?? [];
}

export function hasHolidayData(year: number): boolean {
  return year in HOLIDAYS;
}
