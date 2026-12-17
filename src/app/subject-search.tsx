import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import CalendarCore, { errorCode, type Subject } from '@/modules/calendar-core';
import { FlowFrame } from '@/src/components/Flow';
import { Button, Note, ProgressBar, Row } from '@/src/components/ui';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

/** 자주 나오는 얼굴과 반려동물 후보 최대 수 (Swift 상한과 맞춤) */
const DETECT_LIMIT = 8;
/** 이 시간 동안 답이 없으면 건너뛰기를 보여 준다 */
const SLOW_MS = 20000;

/** "2026-01" 같은 달 두 개를 "2026년 1월부터 12월까지" 문장으로 */
function periodText(from: string, to: string): string {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return fy === ty ? `${fy}년 ${fm}월부터 ${tm}월까지` : `${fy}년 ${fm}월부터 ${ty}년 ${tm}월까지`;
}

/**
 * 1단계 (찾는 중): 정한 기간의 사진에서 자주 나온 얼굴과 반려동물을 찾는다.
 * 끝나면 고르기(/subject)로 바로 넘어간다. 후보가 없거나 실패하면 직접 알려 주기(/pick-subject)로 간다.
 * 이 화면만 얼굴을 찾는다. 고르기와 확인 화면은 여기서 채운 후보를 그대로 쓴다.
 */
export default function SubjectSearchScreen() {
  const photoRange = useProject((s) => s.project.photoRange);
  const setCandidates = useSubjects((s) => s.setCandidates);
  const beginSearch = useSubjects((s) => s.beginSearch);
  const reuseSearch = useSubjects((s) => s.reuseSearch);
  const skipSearch = useSubjects((s) => s.skipSearch);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    const given = useProject.getState().project.subject.ids;
    const key = `${photoRange.from}~${photoRange.to}`;
    // 같은 기간에서 방금 찾았으면 다시 찾지 않는다. 다시 찾으면 얼굴 id가 새로 생겨 고른 사람이 모두 빠진다
    if (useSubjects.getState().searchKey === key) {
      reuseSearch(given);
      router.replace('/subject');
      return;
    }
    // 전에 고른 주인공은 그대로 두고 다시 찾는다 (같은 기간이 아니면 후보에 없는 id는 고르기에서 뺀다)
    beginSearch(given);
    const jobId = `detect-${Date.now()}`;
    // 한 번 끝나거나 멈추면 true. 늦게 온 결과와 취소 오류는 무시한다 (QA-051)
    let running = true;
    const sub = CalendarCore.addListener('onAnalyzeProgress', (e) => {
      if (running && e.jobId === jobId) setProgress({ done: e.done, total: e.total });
    });
    const slowTimer = setTimeout(() => {
      if (running) setSlow(true);
    }, SLOW_MS);
    // cancelJob이 true면 아직 도는 찾기를 멈춘다. 끝난 뒤에는 아무 일도 하지 않는다
    const end = (cancelJob: boolean) => {
      if (!running) return false;
      running = false;
      clearTimeout(slowTimer);
      sub.remove();
      if (cancelJob) CalendarCore.cancel(jobId);
      return true;
    };
    stopRef.current = () => end(true);

    CalendarCore.detectSubjects(photoRange, DETECT_LIMIT, jobId)
      .then((list: Subject[]) => {
        if (!end(false)) return;
        setCandidates(list, key);
        if (list.length > 0) router.replace('/subject');
        else router.replace({ pathname: '/pick-subject', params: { from: 'search' } });
      })
      .catch((e) => {
        if (errorCode(e) === 'CANCELLED' || !end(false)) return;
        // 실패는 건너뛰기와 같다. 고른 주인공을 지우지 않고 후보를 확인하지 못했다고 표시한다
        skipSearch();
        router.replace({ pathname: '/pick-subject', params: { from: 'search' } });
      });

    return () => {
      end(true);
    };
  }, [photoRange, setCandidates, beginSearch, reuseSearch, skipSearch]);

  // 건너뛰면 자동 찾기 결과 없이 직접 알려 주기로 간다. 고른 주인공은 남는다 (QA-051, QA-054)
  function skip() {
    stopRef.current();
    skipSearch();
    router.replace({ pathname: '/pick-subject', params: { from: 'search' } });
  }

  const ratio = progress && progress.total > 0 ? progress.done / progress.total : 0;

  return (
    <FlowFrame
      step={1}
      title="사진첩에서 자주 나온 얼굴을 찾고 있어요"
      lead={`${periodText(photoRange.from, photoRange.to)} 사진을 보고 있어요`}
      footer={slow ? <Button label="건너뛰고 직접 알려 주기" kind="secondary" onPress={skip} /> : undefined}
    >
      <Row>
        <ActivityIndicator />
        <Note>30초쯤 걸려요</Note>
      </Row>
      <ProgressBar value={ratio} />
      {progress && progress.total > 0 ? (
        <Note>
          {progress.done.toLocaleString()} / {progress.total.toLocaleString()}장
        </Note>
      ) : null}
      {slow ? <Note>오래 걸리고 있어요. 건너뛰면 주인공 사진을 직접 골라요.</Note> : null}
    </FlowFrame>
  );
}
