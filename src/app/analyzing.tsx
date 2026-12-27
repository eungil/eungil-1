import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import CalendarCore, { errorCode } from '@/modules/calendar-core';
import { Button, colors, Note, ProgressBar, Screen, font } from '@/src/components/ui';
import { koreanError } from '@/src/lib/errors';
import { photoMonthOf } from '@/src/lib/render';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

type Phase = 'scan' | 'rank' | 'done';

/** 4단계: 사진 찾기. 스캔 → 주인공 사진 찾기 → 점수 계산 */
export default function AnalyzingScreen() {
  const project = useProject((s) => s.project);
  const setScan = useProject((s) => s.setScan);
  const applyPicks = useProject((s) => s.applyPicks);
  const setSubject = useProject((s) => s.setSubject);
  // 화면이 열리면 _layout이 session route를 '/analyzing'으로 기록한다 (QA-044). 강제 종료 뒤 이어서 만들기는 이 화면부터 다시 분석한다
  const [phase, setPhase] = useState<Phase>('scan');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const redirected = useRef(false);
  const { photoRange, subject } = project;

  // 백그라운드로 나가면 멈추고, 돌아오면 다시 시작한다. 분석 결과는 캐시돼 이어서 빨리 끝난다.
  // 실제 백그라운드를 다녀온 경우에만 다시 시작한다 (알림 센터 등 inactive 왕복은 무시)
  useEffect(() => {
    let wentBackground = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') wentBackground = true;
      else if (state === 'active' && wentBackground) {
        wentBackground = false;
        setRun((r) => r + 1);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (redirected.current) return;
    const { candidates, loaded, skipped } = useSubjects.getState();
    // 주인공이 없으면 분석하지 않고 주인공 찾기(1단계)로 보낸다. 흐름을 거치지 않고 들어온 경우다
    if (subject.ids.length === 0) {
      redirected.current = true;
      router.replace('/subject-search');
      return;
    }
    // QA-050: 강제 종료 뒤 이어 열면 후보 목록이 메모리에 없다. 찾는 중에서 저장된 선택을 되살린다. ids는 지우지 않는다
    if (!loaded) {
      redirected.current = true;
      router.replace('/subject-search');
      return;
    }
    // QA-035: 주인공 id가 지금 후보 목록에 없으면(기간이 바뀌었거나 저장본이 오래됨) 분석하지 않고 주인공 찾기로 보낸다
    // 건너뛴 경우에는 후보를 확인하지 못했다. 고른 주인공은 그대로 두고 분석한다
    const known = new Set(candidates.map((c) => c.id));
    if (!skipped && subject.ids.some((id) => !known.has(id))) {
      redirected.current = true;
      setSubject(subject.mode, []);
      router.replace('/subject-search');
      return;
    }

    let alive = true;
    const jobId = `analyze-${Date.now()}`;
    const onProgress = (e: { jobId: string; done: number; total: number }) => {
      if (e.jobId === jobId && alive) setProgress({ done: e.done, total: e.total });
    };
    const subs = [
      CalendarCore.addListener('onScanProgress', onProgress),
      CalendarCore.addListener('onAnalyzeProgress', onProgress),
    ];
    const bg = AppState.addEventListener('change', (state) => {
      if (state === 'background') CalendarCore.cancel(jobId);
    });

    (async () => {
      setError(null);
      setPhase('scan');
      const summary = await CalendarCore.scanLibrary(photoRange, jobId);
      if (!alive) return;
      setScan(summary);
      setPhase('rank');
      const result = await CalendarCore.rankMonths(
        { ...photoRange, subjectIds: subject.ids, mode: subject.mode },
        jobId,
      );
      if (!alive) return;
      applyPicks(result);
      setPhase('done');
    })().catch((e) => {
      if (alive && errorCode(e) !== 'CANCELLED') setError(koreanError(e));
    });

    return () => {
      alive = false;
      subs.forEach((s) => s.remove());
      bg.remove();
      CalendarCore.cancel(jobId);
    };
  }, [run, photoRange, subject.ids, subject.mode, setScan, setSubject, applyPicks]);

  // 썸네일이 다 채워지면 잠깐 보여 주고 그리드로
  useEffect(() => {
    if (phase !== 'done') return;
    const t = setTimeout(() => router.replace('/grid'), 12 * 120 + 900);
    return () => clearTimeout(t);
  }, [phase]);

  /**
   * 추천 없이 12달로 간다. 잠기지 않은 달은 비운다. 안 비우면 기간을 바꾼 뒤 실패했을 때
   * 옛 기간의 사진이 새 기간 이름표 아래에 남는다. 잠긴 달은 그대로 둔다.
   */
  function skipToManual() {
    applyPicks([]);
    router.replace('/grid');
  }

  const ratio = progress.total ? progress.done / progress.total : 0;
  const lead =
    phase === 'scan'
      ? '사진 목록을 읽고 있어요'
      : phase === 'rank'
        ? `${progress.done.toLocaleString()} / ${progress.total.toLocaleString()}장 살펴보는 중`
        : '다 골랐어요';

  return (
    <Screen title="사진을 고르고 있어요" lead={lead}>
      <ProgressBar value={phase === 'done' ? 1 : phase === 'scan' ? ratio * 0.1 : 0.1 + ratio * 0.9} />
      <View style={styles.grid}>
        {project.months.map((m, i) => (
          <View key={m.month} style={styles.cell}>
            {phase === 'done' && m.assetId ? (
              <Animated.View entering={ZoomIn.delay(i * 120)} style={StyleSheet.absoluteFill}>
                <Image source={{ uri: `ph://${m.assetId}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
              </Animated.View>
            ) : null}
            <Text style={styles.label}>{photoMonthOf(photoRange.from, m.month).month}월</Text>
          </View>
        ))}
      </View>
      {error ? (
        <>
          <Note tone="error">사진을 고르지 못했어요. {error}</Note>
          <Button label="다시 시도" onPress={() => setRun((r) => r + 1)} />
          <Button label="추천 없이 직접 고르기" kind="secondary" onPress={skipToManual} />
        </>
      ) : (
        <Note>사진은 휴대폰 안에서만 분석해요. 다른 앱으로 나갔다 와도 이어서 해요.</Note>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    width: '23.5%',
    aspectRatio: 3 / 4,
    borderRadius: 8,
    backgroundColor: colors.soft,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 6,
  },
  label: { fontSize: 12, fontFamily: font.semi, color: colors.ink },
});
