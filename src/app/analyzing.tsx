import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import CalendarCore from '@/modules/calendar-core';
import { Button, colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 4단계: 스캔 → (주인공 인식 → 점수 계산) */
export default function AnalyzingScreen() {
  const photoRange = useProject((s) => s.project.photoRange);
  const setScan = useProject((s) => s.setScan);
  const [jobId] = useState(() => `scan-${Date.now()}`);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [perMonth, setPerMonth] = useState<number[] | null>(null);

  useEffect(() => {
    const sub = CalendarCore.addListener('onScanProgress', (e) => {
      if (e.jobId === jobId) setProgress({ done: e.done, total: e.total });
    });
    CalendarCore.scanLibrary(photoRange, jobId)
      .then((summary) => {
        setScan(summary);
        setPerMonth(summary.perMonth);
        // TODO: rankMonths() 결과를 months[].assetId에 채운 뒤 바로 /grid로 이동
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      sub.remove();
      CalendarCore.cancel(jobId);
    };
  }, [jobId, photoRange, setScan]);

  return (
    <Screen title="사진을 고르고 있어요" lead={`${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}장 확인`}>
      {error ? <Text style={{ color: colors.accent }}>{error}</Text> : null}
      {perMonth ? (
        <Text style={{ color: colors.ink, fontSize: 15, lineHeight: 22 }}>
          {perMonth.map((n, i) => `${i + 1}월 ${n}장`).join(' · ')}
        </Text>
      ) : null}
      <Todo>월별 썸네일이 채워지는 애니메이션</Todo>
      <Button label="12개월 보기" onPress={() => router.replace('/grid')} disabled={!perMonth} />
    </Screen>
  );
}
