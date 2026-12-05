import { create } from 'zustand';

import type { Subject } from '@/modules/calendar-core';

/** 주인공 선택 화면과 '직접 고르기' 화면이 함께 쓰는 후보 목록 */
type SubjectsState = {
  candidates: Subject[];
  selected: string[];
  loaded: boolean;
  setCandidates: (list: Subject[]) => void;
  /** 직접 등록한 주인공은 맨 앞에 두고 바로 선택한다 */
  addRegistered: (s: Subject) => void;
  toggle: (id: string) => void;
  clear: () => void;
};

export const useSubjects = create<SubjectsState>((set) => ({
  candidates: [],
  selected: [],
  loaded: false,
  setCandidates: (list) => set({ candidates: list, loaded: true }),
  addRegistered: (s) =>
    set((st) => ({
      candidates: [s, ...st.candidates.filter((c) => c.id !== s.id)],
      selected: [...st.selected.filter((id) => id !== s.id), s.id],
    })),
  toggle: (id) =>
    set((st) => ({
      selected: st.selected.includes(id) ? st.selected.filter((x) => x !== id) : [...st.selected, id],
    })),
  clear: () => set({ candidates: [], selected: [], loaded: false }),
}));
