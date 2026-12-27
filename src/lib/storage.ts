import { Directory, File, Paths } from 'expo-file-system';

import CalendarCore, { type Pick } from '@/modules/calendar-core';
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

/**
 * 저장된 달력 하나를 지운다. 달력 파일 두 개를 지우고, 지운 달력이 고른 주인공 중
 * 다른 저장 달력이 쓰지 않는 것만 native releaseSubjects로 넘긴다 (썸네일과 기간 캐시 정리).
 * native 정리가 실패해도 삭제는 성공으로 둔다. 주인공 기록이 조금 남을 뿐 사진과 달력에는 영향이 없다.
 */
export async function deleteCalendar(projectId: string): Promise<void> {
  const d = dir();
  // 지울 달력이 고른 주인공. 파일을 못 읽으면 놓을 주인공을 모를 뿐이라 빈 목록으로 둔다
  let removed: string[] = [];
  // 다른 저장 달력이 쓰는 주인공. 읽지 못한 저장본이 있으면 null로 두고 주인공 정리를 건너뛴다(안전 쪽)
  let inUse: Set<string> | null = new Set<string>();
  try {
    const target = new File(d, `${projectId}.json`);
    if (target.exists) removed = (JSON.parse(await target.text()) as CalendarProject).subject?.ids ?? [];
    if (d.exists) {
      for (const f of d.list()) {
        if (!(f instanceof File) || !f.name.endsWith('.json') || f.name.endsWith('.picks.json')) continue;
        if (f.name === `${projectId}.json`) continue;
        try {
          for (const id of (JSON.parse(await f.text()) as CalendarProject).subject?.ids ?? []) inUse?.add(id);
        } catch {
          inUse = null;
        }
      }
    }
  } catch {
    inUse = null;
  }
  removeFile(new File(d, `${projectId}.json`));
  removeFile(new File(d, `${projectId}.picks.json`));
  // 지운 달력을 가리키는 이어서 만들기 기록은 버린다
  try {
    const session = new File(Paths.document, 'session.json');
    if (session.exists && (JSON.parse(await session.text()) as { projectId?: string }).projectId === projectId) clearSession();
  } catch {
    clearSession();
  }
  const shared = inUse;
  if (shared === null) return;
  await releaseSubjectsSafely(removed.filter((id) => !shared.has(id)));
}

/** 파일 하나를 지운다. 못 지워도 던지지 않는다. 남은 파일은 다음 정리 때 다시 시도된다 (QA-064) */
function removeFile(f: File) {
  try {
    if (f.exists) f.delete();
  } catch {
    // 실패는 호출한 쪽의 흐름을 막지 않는다
  }
}

/** 주인공 기록과 썸네일을 native에서 놓는다. 실패해도 던지지 않는다 (사진과 달력에는 영향이 없다) */
async function releaseSubjectsSafely(ids: string[]) {
  if (ids.length === 0) return;
  try {
    await CalendarCore.releaseSubjects(ids);
  } catch {
    // 실패는 삭제 결과를 바꾸지 않는다
  }
}

let pruned: Promise<void> | null = null;

/**
 * 앱을 켜고 처음 한 번만 돈다 (QA-065, 단일 달력 전제). 이어서 만들기(session.json)가 가리키지 않는
 * 저장 달력 파일을 모두 지우고, 지운 달력이 고른 주인공 중 세션 달력이 쓰지 않는 것을 놓는다.
 * 여러 번 불러도 한 번만 돌고, 결과는 항상 resolve된다. 홈 저장본을 읽기 전에 기다린다.
 */
export function pruneOnceOnLaunch(): Promise<void> {
  pruned ??= pruneOrphanCalendars().catch(() => {});
  return pruned;
}

/** 파일이 기준 시각(ms)보다 먼저 쓰였는지. 시각을 못 읽으면 false (안전 쪽으로 지우지 않는다) */
function isOlderThan(f: File, cutoff: number): boolean {
  try {
    const at = f.info().modificationTime;
    return typeof at === 'number' && at < cutoff;
  } catch {
    return false;
  }
}

/**
 * 안전 규칙: session.json이 없거나 깨졌거나 가리키는 달력 파일을 읽지 못하면 아무것도 지우지 않는다.
 * 기준은 session.json의 projectId 하나다. 현재 메모리의 달력은 파일이 있을 때 세션과 id가 같아야 살아남는다.
 * 세션 달력의 파일 두 개와 그 달력의 주인공은 건드리지 않는다.
 */
async function pruneOrphanCalendars(): Promise<void> {
  const d = dir();
  if (!d.exists) return;
  let sessionId: string;
  let keep: Set<string>;
  // session.json을 마지막으로 쓴 시각. 이보다 나중에 쓰인 파일은 세션이 기록하지 못한 최신 달력일 수 있다
  let cutoff: number;
  try {
    const session = new File(Paths.document, 'session.json');
    if (!session.exists) return;
    const at = session.info().modificationTime;
    if (typeof at !== 'number') return;
    cutoff = at;
    const parsed = JSON.parse(await session.text()) as { projectId?: unknown } | null;
    if (typeof parsed?.projectId !== 'string' || parsed.projectId === '') return;
    sessionId = parsed.projectId;
    const sessionFile = new File(d, `${sessionId}.json`);
    if (!sessionFile.exists) return;
    const project = JSON.parse(await sessionFile.text()) as CalendarProject;
    // 세션 달력이 쓰는 주인공. info의 키도 보호한다 (ids와 어긋나도 지우지 않게)
    keep = new Set([...(project.subject?.ids ?? []), ...Object.keys(project.subject?.info ?? {})]);
  } catch {
    return;
  }

  const sessionNames = new Set([`${sessionId}.json`, `${sessionId}.picks.json`]);
  // 지울 달력의 주인공. 읽지 못한 저장본은 주인공을 모른 채 파일만 지운다(놓을 id가 없을 뿐이다)
  const released = new Set<string>();
  const orphans: File[] = [];
  for (const f of d.list()) {
    if (!(f instanceof File) || !f.name.endsWith('.json') || sessionNames.has(f.name)) continue;
    orphans.push(f);
  }
  for (const f of orphans) {
    // 수정 시각을 못 읽거나 세션 기록보다 나중이면 지우지 않는다 (P1-1: saveSession 실패 뒤 새 달력 보호)
    if (!isOlderThan(f, cutoff)) continue;
    if (f.name.endsWith('.picks.json')) {
      removeFile(f);
      continue;
    }
    try {
      for (const id of (JSON.parse(await f.text()) as CalendarProject).subject?.ids ?? []) released.add(id);
    } catch {
      // 못 읽는 저장본도 세션이 가리키지 않으면 지운다. 놓을 주인공은 모른다
    }
    removeFile(f);
  }
  // 세션 달력의 주인공은 keep에 있으므로 놓지 않는다
  await releaseSubjectsSafely([...released].filter((id) => !keep.has(id)));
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

type Prefs = { introSeen?: boolean; gridHintSeen?: boolean };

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

/** 12달 화면 첫 진입 안내 띠를 이미 닫았는지. 읽지 못하면 닫았다고 본다(띠가 반복해서 뜨지 않게) */
export async function hasSeenGridHint(): Promise<boolean> {
  return (await readPrefs()).gridHintSeen === true;
}

export async function markGridHintSeen() {
  const prefs = await readPrefs();
  await new File(Paths.document, PREFS).write(JSON.stringify({ ...prefs, gridHintSeen: true }));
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
 * 예전 저장본의 표지 제목은 이름과 붙어 있었다. 제목이 비었거나 옛 기본값("{이름}의 {연도}", "{연도} 달력")이고
 * 이름이 있으면 "{이름}의"로 옮겨 표지가 바뀌지 않게 한다. 이름이 없으면 그대로 둔다(렌더러가 제목 줄을 생략한다).
 * 이름 칸은 없어졌고 subject.name은 이 값만 쓰므로, 이 한 번으로 표지가 이름과 떨어진다.
 */
function migrateTitle(title: string, name: string, year: number): string {
  const n = name.trim();
  const t = title.trim();
  if (n === '') {
    // 앱이 채우던 옛 기본값("2027 달력")은 비운다. 표지는 이제 연도를 자동으로 넣지 않는다
    return t === `${year} 달력` ? '' : title;
  }
  if (t === '' || t === `${n}의 ${year}` || t === `${year} 달력`) return `${n}의`;
  return title;
}

/**
 * 예전 버전에서 저장한 JSON에 없는 필드를 채운다. 사진 칸 치수가 바뀐 판형 값도 다시 맞춘다.
 * A3, 탁상형 값은 출시 범위 밖이라 A4 벽걸이로 바꾼다(QA-012). 이 단계에서 막아 두면 결제 뒤 렌더가 실패하지 않는다.
 */
function migrate(p: CalendarProject): CalendarProject {
  const base = {
    ...p,
    // 이행은 한 번만 한다. 사용자가 나중에 직접 쓴 "2027 달력"을 다음 실행 때 지우지 않게 판 번호로 막는다
    title: p.titleVersion === 2 ? (p.title ?? '') : migrateTitle(p.title ?? '', p.subject?.name ?? '', p.calendarYear),
    titleVersion: 2,
    page: PAGE_PRESETS[usablePreset(p.page?.preset)],
    template: effectiveTemplate(p.template),
    font: effectiveFont(p.font ?? 'sans'),
    // 이름은 제목으로 한 번 옮겼으니 비운다. 남겨 두면 다음 실행 때 비운 제목이 "{이름}의"로 되살아난다(QA-105)
    subject: { ...capSubject(p.subject), name: '' },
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
