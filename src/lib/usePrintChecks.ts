import { useEffect } from 'react';

import CalendarCore from '@/modules/calendar-core';
import { printTarget } from '@/src/lib/defaults';
import { printSpecFor } from '@/src/lib/render';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

/**
 * 표지와 12개월 사진의 인쇄 해상도를 검사해 store.prints에 넣는다.
 * 검사 기준은 이 사용자가 받을 판형이다(무료 B5, Pro A4). A4 칸이 더 엄격해서 Pro는 A4로 검사한다.
 * 사진이 지워져 ID가 사라졌으면 그 달을 빈 칸으로 돌린다.
 */
export function usePrintChecks() {
  const project = useProject((s) => s.project);
  const setPrint = useProject((s) => s.setPrint);
  const updateMonth = useProject((s) => s.updateMonth);
  const setCover = useProject((s) => s.setCover);
  const isPro = usePro((s) => s.status) === 'pro';
  const page = printTarget(isPro);
  const { template, months, cover } = project;

  useEffect(() => {
    let alive = true;
    const jobs: Promise<void>[] = months.map(async (m) => {
      if (!m.assetId) return setPrint(String(m.month), null);
      try {
        const r = await CalendarCore.checkPrint(m.assetId, m.crop, printSpecFor(page, template));
        if (alive) setPrint(String(m.month), r);
      } catch (e) {
        if (alive && /not found/i.test(String((e as Error)?.message))) {
          updateMonth(m.month, { assetId: null, locked: false });
        }
      }
    });
    jobs.push(
      (async () => {
        if (!cover.assetId) return setPrint('cover', null);
        try {
          const r = await CalendarCore.checkPrint(cover.assetId, cover.crop, printSpecFor(page, template, true));
          if (alive) setPrint('cover', r);
        } catch (e) {
          if (alive && /not found/i.test(String((e as Error)?.message))) setCover({ assetId: null });
        }
      })(),
    );
    Promise.all(jobs).catch(() => {});
    return () => {
      alive = false;
    };
  }, [months, cover, page, template, setPrint, updateMonth, setCover]);
}
