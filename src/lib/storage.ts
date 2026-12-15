import { Directory, File, Paths } from 'expo-file-system';

import type { Pick } from '@/modules/calendar-core';
import { anniversariesFromLegacy } from '@/src/lib/anniversaries';
import { PAGE_PRESETS, usablePreset } from '@/src/lib/defaults';
import { effectiveFont, effectiveTemplate } from '@/src/lib/render';
import { modeFor } from '@/src/lib/subjectMode';
import { MAX_SUBJECTS } from '@/src/store/subjects';
import type { CalendarProject } from '@/src/types/project';

/**
 * 앱 문서 폴더에 프로젝트 JSON을 저장한다. 사진은 ID로만 들어 있어 수십 KB에 그친다.
 *   projects/<id>.json        CalendarProject
 *   projects/<id>.picks.json  월별 추천 후보 (분석 캐시에서 다시 만들 수 있음)
 *   session.json              마지막으로 연 프로젝트와 화면
 */
export type Saved = {
  project: CalendarProject;
  picks: Record<number, Pick[]>;
  route: string | null;
};

const dir = () => new Directory(Paths.document, 'projects');

function ensureDir() {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export async function saveProject(project: CalendarProject, picks: Record<number, Pick[]>) {
  const d = ensureDir();
  await new File(d, `${project.id}.json`).write(JSON.stringify(project));
  await new File(d, `${project.id}.picks.json`).write(JSON.stringify(picks));
}

export async function saveSession(projectId: string, route: string) {
  await new File(Paths.document, 'session.json').write(JSON.stringify({ projectId, route }));
}

export async function loadLastProject(): Promise<Saved | null> {
  try {
    const session = new File(Paths.document, 'session.json');
    if (!session.exists) return null;
    const { projectId, route } = JSON.parse(await session.text()) as { projectId: string; route: string };
    const pf = new File(dir(), `${projectId}.json`);
    if (!pf.exists) return null;
    const project = JSON.parse(await pf.text()) as CalendarProject;
    const kf = new File(dir(), `${projectId}.picks.json`);
    const picks = kf.exists ? (JSON.parse(await kf.text()) as Record<number, Pick[]>) : {};
    return { project: migrate(project), picks, route };
  } catch {
    return null;
  }
}

/** 앱 설정 파일 (첫 실행 소개를 봤는지 같은 한 번짜리 기록) */
const PREFS = 'prefs.json';

type Prefs = { introSeen?: boolean };

async function readPrefs(): Promise<Prefs> {
  try {
    const f = new File(Paths.document, PREFS);
    if (!f.exists) return {};
    return JSON.parse(await f.text()) as Prefs;
  } catch {
    return {};
  }
}

/** 첫 실행 소개를 이미 봤는지. 읽지 못하면 봤다고 본다(소개가 반복해서 뜨지 않게) */
export async function hasSeenIntro(): Promise<boolean> {
  return (await readPrefs()).introSeen === true;
}

export async function markIntroSeen() {
  const prefs = await readPrefs();
  await new File(Paths.document, PREFS).write(JSON.stringify({ ...prefs, introSeen: true }));
}

export function clearSession() {
  const session = new File(Paths.document, 'session.json');
  if (session.exists) session.delete();
}

/**
 * 저장본의 주인공은 상한(MAX_SUBJECTS)을 넘지 않게 자른다. 예전 빌드는 여러 명을 상한 없이 고를 수 있었다.
 * 이어서 만들기는 주인공 화면을 거치지 않고 바로 그리드로 갈 수 있어서 여기서 막는다.
 */
function capSubject(subject: CalendarProject['subject'] | undefined): CalendarProject['subject'] {
  const all = subject?.ids ?? [];
  const ids = all.slice(0, MAX_SUBJECTS);
  const info = Object.fromEntries(Object.entries(subject?.info ?? {}).filter(([id]) => ids.includes(id)));
  if (all.length <= MAX_SUBJECTS) return { ...subject, ids, info } as CalendarProject['subject'];
  // 뺀 만큼은 알려야 한다(주인공 화면이 한 번 알린다). 남은 사람으로 모드를 다시 계산한다
  const kinds = ids.map((id) => subject?.info?.[id]?.kind ?? 'person');
  return { ...subject, ids, info, mode: modeFor(kinds), trimmed: all.length - ids.length } as CalendarProject['subject'];
}

/**
 * 예전 버전에서 저장한 JSON에 없는 필드를 채운다. 사진 칸 치수가 바뀐 판형 값도 다시 맞춘다.
 * A3, 탁상형 값은 출시 범위 밖이라 A4 벽걸이로 바꾼다(QA-012). 이 단계에서 막아 두면 결제 뒤 렌더가 실패하지 않는다.
 */
function migrate(p: CalendarProject): CalendarProject {
  const base = {
    ...p,
    page: PAGE_PRESETS[usablePreset(p.page?.preset)],
    template: effectiveTemplate(p.template),
    font: effectiveFont(p.font ?? 'sans'),
    subject: capSubject(p.subject),
  };
  if (Array.isArray(p.anniversaries)) return base;
  // 예전 저장본: events와 birthday를 기념일 목록으로 옮기고 birthday는 비운다 (REV-1212-02 구조)
  const legacyEvents = (p as unknown as { events?: { date: string; label: string; auto?: boolean }[] }).events ?? [];
  const out = {
    ...base,
    anniversaries: anniversariesFromLegacy(legacyEvents, p.subject?.birthday ?? null, p.subject?.name ?? ''),
    subject: { ...base.subject, birthday: null },
  };
  delete (out as { events?: unknown }).events;
  return out;
}
