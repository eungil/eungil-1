import type { SubjectKind, SubjectMode } from '@/modules/calendar-core';

/**
 * 고른 주인공 종류로 모드를 자동으로 정한다 (D-1 확정)
 * 반려동물만 → pet, 사람 1명 → child, 사람 2명 이상 → family, 사람과 반려동물이 섞이면 family.
 * 아무도 고르지 않으면 family.
 */
export function modeFor(kinds: SubjectKind[]): SubjectMode {
  const people = kinds.filter((k) => k === 'person').length;
  const pets = kinds.length - people;
  if (people === 0 && pets > 0) return 'pet';
  if (people === 1 && pets === 0) return 'child';
  return 'family';
}
