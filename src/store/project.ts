import { create } from 'zustand';

import type { MonthPick, Pick, PrintCheck, ScanSummary, SubjectMode } from '@/modules/calendar-core';
import { newProject } from '@/src/lib/defaults';
import { saveProject } from '@/src/lib/storage';
import type { CalendarEvent, CalendarProject, FontId, MonthSlot, TemplateId } from '@/src/types/project';

/** 해상도 검사 결과. 키는 '1'~'12' 또는 'cover' */
export type PrintChecks = Record<string, PrintCheck>;

type ProjectState = {
  project: CalendarProject;
  scan: ScanSummary | null;
  /** 달별 추천 후보(점수순). 0번이 대표 */
  picks: Record<number, Pick[]>;
  warnings: Record<number, MonthPick['warning']>;
  prints: PrintChecks;
  reset: () => void;
  load: (project: CalendarProject, picks: Record<number, Pick[]>) => void;
  setSubject: (mode: SubjectMode, ids: string[], name: string, birthday: string | null) => void;
  /** 생일만 바꾼다. 꾸미기와 주인공 화면이 같은 값을 쓴다 */
  setBirthday: (birthday: string | null) => void;
  setPhotoRange: (from: string, to: string, calendarYear: number) => void;
  setScan: (scan: ScanSummary) => void;
  /** 추천 결과를 반영한다. 잠긴 달은 그대로 둔다 */
  applyPicks: (result: MonthPick[]) => void;
  updateMonth: (month: number, patch: Partial<MonthSlot>) => void;
  setCover: (patch: Partial<CalendarProject['cover']>) => void;
  setDesign: (patch: { template?: TemplateId; font?: FontId; weekStart?: 'sun' | 'mon'; title?: string }) => void;
  addEvent: (e: CalendarEvent) => void;
  removeEvent: (index: number) => void;
  setPrint: (key: string, check: PrintCheck | null) => void;
};

export const useProject = create<ProjectState>((set) => ({
  project: newProject(),
  scan: null,
  picks: {},
  warnings: {},
  prints: {},
  reset: () => set({ project: newProject(), scan: null, picks: {}, warnings: {}, prints: {} }),
  load: (project, picks) => set({ project, picks, scan: null, warnings: {}, prints: {} }),
  setSubject: (mode, ids, name, birthday) =>
    set((s) => {
      const p = { ...s.project, subject: { mode, ids, name, birthday } };
      return { project: touch({ ...p, title: p.title || defaultTitle(p), events: withBirthday(p) }) };
    }),
  setBirthday: (birthday) =>
    set((s) => {
      const p = { ...s.project, subject: { ...s.project.subject, birthday } };
      return { project: touch({ ...p, events: withBirthday(p) }) };
    }),
  setPhotoRange: (from, to, calendarYear) =>
    set((s) => {
      const p = { ...s.project, photoRange: { from, to }, calendarYear };
      return { project: touch({ ...p, events: withBirthday(p) }) };
    }),
  setScan: (scan) => set({ scan }),
  applyPicks: (result) =>
    set((s) => {
      const picks: Record<number, Pick[]> = {};
      const warnings: Record<number, MonthPick['warning']> = {};
      for (const r of result) {
        picks[r.month] = r.picks;
        warnings[r.month] = r.warning;
      }
      const months = s.project.months.map((m) => {
        if (m.locked) return m;
        const top = picks[m.month]?.[0];
        return top
          ? { ...m, assetId: top.assetId, crop: [0, 0, 1, 1] as MonthSlot['crop'] }
          : { ...m, assetId: null };
      });
      // 표지: 사용자가 정하지 않았으면 열두 달 대표 중 점수가 가장 높은 사진
      let cover = s.project.cover;
      if (!cover.assetId) {
        const best = result
          .map((r) => r.picks[0])
          .filter(Boolean)
          .sort((a, b) => b.score - a.score)[0];
        if (best) cover = { assetId: best.assetId, crop: [0, 0, 1, 1] };
      }
      return { picks, warnings, prints: {}, project: touch({ ...s.project, months, cover }) };
    }),
  updateMonth: (month, patch) =>
    set((s) => ({
      project: touch({
        ...s.project,
        months: s.project.months.map((m) => (m.month === month ? { ...m, ...patch } : m)),
      }),
    })),
  setCover: (patch) => set((s) => ({ project: touch({ ...s.project, cover: { ...s.project.cover, ...patch } }) })),
  setDesign: (patch) => set((s) => ({ project: touch({ ...s.project, ...patch }) })),
  addEvent: (e) =>
    set((s) => ({
      project: touch({
        ...s.project,
        events: [...s.project.events, e].sort((a, b) => a.date.localeCompare(b.date)),
      }),
    })),
  removeEvent: (index) =>
    set((s) => ({ project: touch({ ...s.project, events: s.project.events.filter((_, i) => i !== index) }) })),
  setPrint: (key, check) =>
    set((s) => {
      const prints = { ...s.prints };
      if (check) prints[key] = check;
      else delete prints[key];
      return { prints };
    }),
}));

function touch(p: CalendarProject): CalendarProject {
  return { ...p, updatedAt: new Date().toISOString() };
}

function defaultTitle(p: CalendarProject): string {
  return p.subject.name ? `${p.subject.name}의 ${p.calendarYear}` : '';
}

/** 주인공 생일을 달력 연도의 기념일로 넣는다. 예전에 자동으로 넣은 생일은 바꾼다 */
function withBirthday(p: CalendarProject): CalendarEvent[] {
  const others = p.events.filter((e) => !e.auto);
  const b = p.subject.birthday;
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return others;
  const label = `${p.subject.name || '주인공'} 생일`;
  const event: CalendarEvent = { date: `${p.calendarYear}${b.slice(4)}`, label, auto: true };
  return [...others, event].sort((a, b2) => a.date.localeCompare(b2.date));
}

// 편집할 때마다 앱 문서 폴더에 자동 저장 (0.5초 모아서)
let timer: ReturnType<typeof setTimeout> | null = null;
useProject.subscribe((s, prev) => {
  if (s.project === prev.project && s.picks === prev.picks) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    saveProject(s.project, s.picks).catch(() => {});
  }, 500);
});
