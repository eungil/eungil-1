import { create } from 'zustand';

import type { Subject } from '@/modules/calendar-core';

/** 주인공은 사람과 반려동물을 합쳐 최대 이 수까지 고른다 */
export const MAX_SUBJECTS = 5;

/** 주인공 선택 화면과 '직접 추가' 화면이 함께 쓰는 후보 목록 */
type SubjectsState = {
  candidates: Subject[];
  selected: string[];
  loaded: boolean;
  /** 자동 찾기를 건너뛰었다. 후보를 확인하지 못했으니 고른 주인공을 후보 대조로 지우지 않는다 (REV-1216-08) */
  skipped: boolean;
  /** 직접 등록한 주인공. 자동 찾기 결과가 늦게 와도, 다시 들어와도 사라지지 않게 따로 든다 */
  registered: Subject[];
  /** 마지막으로 찾아 한 명 이상 나온 기간. 같은 기간이면 다시 찾지 않고 목록을 그대로 쓴다. 새로 찾기를 시작하면 비운다 */
  searchKey: string | null;
  /** 앞서 고른 주인공 중 새 목록에 없어 뺀 수. 주인공 화면이 한 번 알린다 */
  lost: number;
  setCandidates: (list: Subject[], key: string) => void;
  /** 같은 기간의 목록을 그대로 쓰고, 고른 것만 given에서 되살린다 */
  reuseSearch: (given: string[]) => void;
  /** 새로 찾기를 시작한다. 고른 것은 given으로 되살린다 */
  beginSearch: (given: string[]) => void;
  /** 찾기가 오래 걸릴 때 건너뛴다. 후보 없이 고른 주인공은 그대로 둔다 */
  skipSearch: () => void;
  /** 직접 등록한 주인공은 맨 앞에 두고, 자리가 있으면 바로 선택한다 */
  addRegistered: (s: Subject) => void;
  /** 상한(MAX_SUBJECTS)에 찼으면 아무 일도 하지 않는다. 화면이 먼저 안내한다 */
  toggle: (id: string) => void;
};

/** 등록한 주인공을 앞에 붙인 후보 목록. 자동 찾기 결과에 같은 id가 있으면 자동 결과 쪽을 쓴다 */
function withRegistered(registered: Subject[], list: Subject[]): Subject[] {
  return [...registered.filter((r) => !list.some((c) => c.id === r.id)), ...list];
}

export const useSubjects = create<SubjectsState>((set) => ({
  candidates: [],
  selected: [],
  loaded: false,
  skipped: false,
  registered: [],
  searchKey: null,
  lost: 0,
  // 후보가 오면 등록분을 합치고, 고른 목록을 그 안에서만 남기고 상한으로 자른다. 후보에 없는 id는 셈에서 뺀다
  setCandidates: (list, key) =>
    set((st) => {
      const all = withRegistered(st.registered, list);
      const selected = st.selected.filter((id) => all.some((c) => c.id === id)).slice(0, MAX_SUBJECTS);
      return {
        candidates: all,
        loaded: true,
        skipped: false,
        selected,
        lost: st.selected.length - selected.length,
        searchKey: list.length > 0 ? key : null,
      };
    }),
  reuseSearch: (given) =>
    set((st) => {
      const selected = given.filter((id) => st.candidates.some((c) => c.id === id)).slice(0, MAX_SUBJECTS);
      return { selected, loaded: true, skipped: false, lost: given.length - selected.length };
    }),
  beginSearch: (given) =>
    set((st) => ({
      candidates: st.registered,
      selected: given.slice(0, MAX_SUBJECTS),
      loaded: false,
      skipped: false,
      // 새로 찾기는 자동 후보를 지운다(native deleteUnpinnedSubjects). 그러니 예전 목록은 더 쓸 수 없다
      searchKey: null,
      lost: 0,
    })),
  skipSearch: () => set({ loaded: true, skipped: true }),
  addRegistered: (s) =>
    set((st) => {
      const others = st.selected.filter((id) => id !== s.id);
      const selected = others.length < MAX_SUBJECTS ? [...others, s.id] : others;
      const registered = [s, ...st.registered.filter((r) => r.id !== s.id)];
      return { registered, candidates: [s, ...st.candidates.filter((c) => c.id !== s.id)], selected };
    }),
  toggle: (id) =>
    set((st) => {
      if (st.selected.includes(id)) return { selected: st.selected.filter((x) => x !== id) };
      if (st.selected.length >= MAX_SUBJECTS) return st;
      return { selected: [...st.selected, id] };
    }),
}));
