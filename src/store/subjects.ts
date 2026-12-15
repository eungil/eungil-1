import { create } from 'zustand';

import type { Subject } from '@/modules/calendar-core';

/** 주인공은 사람과 반려동물을 합쳐 최대 이 수까지 고른다 */
export const MAX_SUBJECTS = 5;

/** 주인공 선택 화면과 '직접 추가' 화면이 함께 쓰는 후보 목록 */
type SubjectsState = {
  candidates: Subject[];
  selected: string[];
  loaded: boolean;
  setCandidates: (list: Subject[]) => void;
  /** 새로 찾기를 시작한다. 고른 것은 given으로 되살린다 */
  beginSearch: (given: string[]) => void;
  /** 직접 등록한 주인공은 맨 앞에 두고, 자리가 있으면 바로 선택한다 */
  addRegistered: (s: Subject) => void;
  /** 상한(MAX_SUBJECTS)에 찼으면 아무 일도 하지 않는다. 화면이 먼저 안내한다 */
  toggle: (id: string) => void;
};

export const useSubjects = create<SubjectsState>((set) => ({
  candidates: [],
  selected: [],
  loaded: false,
  // 후보가 오면 고른 목록을 후보 안에서만 남기고 상한으로 자른다. 후보에 없는 id는 셈에서 뺀다
  setCandidates: (list) =>
    set((st) => ({
      candidates: list,
      loaded: true,
      selected: st.selected.filter((id) => list.some((c) => c.id === id)).slice(0, MAX_SUBJECTS),
    })),
  beginSearch: (given) => set({ candidates: [], selected: given.slice(0, MAX_SUBJECTS), loaded: false }),
  addRegistered: (s) =>
    set((st) => {
      const others = st.selected.filter((id) => id !== s.id);
      const selected = others.length < MAX_SUBJECTS ? [...others, s.id] : others;
      return { candidates: [s, ...st.candidates.filter((c) => c.id !== s.id)], selected };
    }),
  toggle: (id) =>
    set((st) => {
      if (st.selected.includes(id)) return { selected: st.selected.filter((x) => x !== id) };
      if (st.selected.length >= MAX_SUBJECTS) return st;
      return { selected: [...st.selected, id] };
    }),
}));
