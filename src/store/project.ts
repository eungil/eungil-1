import { create } from 'zustand';

import type { MonthPick, Pick, PrintCheck, ScanSummary, SubjectMode } from '@/modules/calendar-core';
import { ANNIVERSARY_NAME_MAX, MAX_ANNIVERSARIES } from '@/src/lib/anniversaries';
import { newProject } from '@/src/lib/defaults';
import { saveProject } from '@/src/lib/storage';
import { MAX_SUBJECTS } from '@/src/store/subjects';
import type { Anniversary, CalendarProject, FontId, MonthSlot, SubjectInfo, TemplateId } from '@/src/types/project';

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
  /** 주인공 화면: 모드와 고른 id만 받는다. 이름과 기념일은 건드리지 않는다 */
  setSubject: (mode: SubjectMode, ids: string[], period?: string) => void;
  /** 고른 주인공의 종류와 썸네일 경로(월별 칩에 쓴다) */
  setSubjectInfo: (info: Record<string, SubjectInfo>) => void;
  /** 꾸미기: 표지 제목에 쓰는 이름. 제목이 기본값이면 같이 바꾼다 */
  setSubjectName: (name: string) => void;
  setPhotoRange: (from: string, to: string, calendarYear: number) => void;
  setScan: (scan: ScanSummary) => void;
  /** 추천 결과를 반영한다. 잠긴 달은 그대로 둔다 */
  applyPicks: (result: MonthPick[]) => void;
  updateMonth: (month: number, patch: Partial<MonthSlot>) => void;
  setCover: (patch: Partial<CalendarProject['cover']>) => void;
  setDesign: (patch: { template?: TemplateId; font?: FontId; weekStart?: 'sun' | 'mon'; title?: string }) => void;
  addAnniversary: (a: Anniversary) => void;
  updateAnniversary: (index: number, a: Anniversary) => void;
  removeAnniversary: (index: number) => void;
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
  setSubject: (mode, ids, period) =>
    set((s) => {
      // 예전 저장본은 상한 없이 여러 명을 골랐을 수 있다. 여기서도 자른다
      const p = {
        ...s.project,
        subject: { ...s.project.subject, mode, ids: ids.slice(0, MAX_SUBJECTS), trimmed: 0, period: period ?? s.project.subject.period },
      };
      return { project: touch({ ...p, title: p.title || defaultTitle(p) }) };
    }),
  setSubjectInfo: (info) =>
    set((s) => ({ project: touch({ ...s.project, subject: { ...s.project.subject, info } }) })),
  setSubjectName: (name) =>
    set((s) => {
      const old = s.project.subject.name;
      const title = s.project.title === '' || s.project.title === defaultTitle({ ...s.project, subject: { ...s.project.subject, name: old } })
        ? defaultTitle({ ...s.project, subject: { ...s.project.subject, name } })
        : s.project.title;
      return { project: touch({ ...s.project, title, subject: { ...s.project.subject, name } }) };
    }),
  setPhotoRange: (from, to, calendarYear) =>
    set((s) => {
      // 기본 제목("2026 달력" 등)을 그대로 쓰고 있었다면 새 연도의 기본 제목으로 바꾼다. 직접 쓴 제목은 건드리지 않는다
      const next = { ...s.project, photoRange: { from, to }, calendarYear };
      const title = s.project.title === defaultTitle(s.project) ? defaultTitle(next) : s.project.title;
      return { project: touch({ ...next, title }) };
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
  addAnniversary: (a) =>
    set((s) => {
      if (s.project.anniversaries.length >= MAX_ANNIVERSARIES) return s;
      return { project: touch({ ...s.project, anniversaries: [...s.project.anniversaries, clampAnniversary(a)] }) };
    }),
  updateAnniversary: (index, a) =>
    set((s) => ({
      project: touch({
        ...s.project,
        anniversaries: s.project.anniversaries.map((x, i) => (i === index ? clampAnniversary(a) : x)),
      }),
    })),
  removeAnniversary: (index) =>
    set((s) => ({
      project: touch({ ...s.project, anniversaries: s.project.anniversaries.filter((_, i) => i !== index) }),
    })),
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

/** 표지 제목 기본값: 이름이 있으면 "이름의 2027", 없으면 "2027 달력" */
function defaultTitle(p: CalendarProject): string {
  const n = p.subject.name.trim();
  return n ? `${n}의 ${p.calendarYear}` : `${p.calendarYear} 달력`;
}

function clampAnniversary(a: Anniversary): Anniversary {
  return { name: a.name.trim().slice(0, ANNIVERSARY_NAME_MAX), month: a.month, day: a.day };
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
