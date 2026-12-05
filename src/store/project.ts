import { create } from 'zustand';

import type { ScanSummary, SubjectMode } from '@/modules/calendar-core';
import { newProject } from '@/src/lib/defaults';
import type { CalendarProject, MonthSlot } from '@/src/types/project';

type ProjectState = {
  project: CalendarProject;
  scan: ScanSummary | null;
  reset: () => void;
  setSubject: (mode: SubjectMode, ids: string[], name: string, birthday: string | null) => void;
  setPhotoRange: (from: string, to: string, calendarYear: number) => void;
  setScan: (scan: ScanSummary) => void;
  updateMonth: (month: number, patch: Partial<MonthSlot>) => void;
};

// TODO: 편집할 때마다 앱 문서 폴더에 프로젝트 JSON 자동 저장 (expo-file-system, SDK 58 문서 확인 후)
export const useProject = create<ProjectState>((set) => ({
  project: newProject(),
  scan: null,
  reset: () => set({ project: newProject(), scan: null }),
  setSubject: (mode, ids, name, birthday) =>
    set((s) => ({ project: touch({ ...s.project, subject: { mode, ids, name, birthday } }) })),
  setPhotoRange: (from, to, calendarYear) =>
    set((s) => ({ project: touch({ ...s.project, photoRange: { from, to }, calendarYear }) })),
  setScan: (scan) => set({ scan }),
  updateMonth: (month, patch) =>
    set((s) => ({
      project: touch({
        ...s.project,
        months: s.project.months.map((m) => (m.month === month ? { ...m, ...patch } : m)),
      }),
    })),
}));

function touch(p: CalendarProject): CalendarProject {
  return { ...p, updatedAt: new Date().toISOString() };
}
