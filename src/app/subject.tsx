import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import CalendarCore, { errorCode, type Subject } from '@/modules/calendar-core';
import { Thumb } from '@/src/components/Thumb';
import { Button, colors, Label, Note, ProgressBar, Row, Screen } from '@/src/components/ui';
import { modeFor } from '@/src/lib/subjectMode';
import { useProject } from '@/src/store/project';
import { MAX_SUBJECTS, useSubjects } from '@/src/store/subjects';

/** 자주 나오는 얼굴과 반려동물 후보 최대 수 (Swift 상한과 맞춤) */
const DETECT_LIMIT = 8;

/**
 * 3단계: 누구의 달력인지 정하기. 종류 칩 없이 사람과 반려동물을 한 격자에 보여 주고 여러 명 고른다.
 * 모드(아이, 가족, 반려동물)는 고른 종류로 자동 계산한다. 이름과 생일은 꾸미기에서 정한다.
 */
export default function SubjectScreen() {
  const photoRange = useProject((s) => s.project.photoRange);
  const setSubject = useProject((s) => s.setSubject);
  const setSubjectInfo = useProject((s) => s.setSubjectInfo);
  const { candidates, selected, loaded, setCandidates, toggle, beginSearch } = useSubjects();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);

  // 화면에 들어오면 자주 나오는 얼굴과 반려동물을 찾기 시작한다. 전에 고른 주인공은 그대로 둔다
  useEffect(() => {
    beginSearch(useProject.getState().project.subject.ids);
    // 화면을 떠나거나 기간이 바뀌면 이 찾기는 끝난 것으로 치고, 늦게 온 결과와 취소 오류는 무시한다.
    // 그러지 않으면 옛 찾기의 취소 오류가 새 찾기 중에 '찾는 중'을 풀고 고른 주인공을 지운다 (QA-051 재발 경로)
    let alive = true;
    const jobId = `detect-${Date.now()}`;
    const sub = CalendarCore.addListener('onAnalyzeProgress', (e) => {
      if (alive && e.jobId === jobId) setProgress({ done: e.done, total: e.total });
    });
    CalendarCore.detectSubjects(photoRange, DETECT_LIMIT, jobId)
      .then((list) => {
        if (alive) setCandidates(list);
      })
      .catch((e) => {
        if (!alive || errorCode(e) === 'CANCELLED') return;
        setFailed(true);
        setCandidates([]);
      });
    return () => {
      alive = false;
      sub.remove();
      CalendarCore.cancel(jobId);
    };
  }, [photoRange, setCandidates, beginSearch]);

  // 사진이 많은 순서. 사람과 반려동물을 섞어 보여 준다
  const sorted = useMemo(() => [...candidates].sort((a, b) => b.count - a.count), [candidates]);
  const chosen = useMemo(() => candidates.filter((c) => selected.includes(c.id)), [candidates, selected]);

  function onTap(c: Subject) {
    if (!selected.includes(c.id) && selected.length >= MAX_SUBJECTS) {
      Alert.alert(`최대 ${MAX_SUBJECTS}명까지 고를 수 있어요`, '고른 사람을 빼고 다시 골라 주세요.');
      return;
    }
    toggle(c.id);
  }

  function next() {
    setSubject(
      modeFor(chosen.map((c) => c.kind)),
      chosen.map((c) => c.id),
    );
    setSubjectInfo(Object.fromEntries(chosen.map((c) => [c.id, { kind: c.kind, thumbUri: c.thumbUri }])));
    router.replace('/analyzing');
  }

  return (
    <Screen title="누가 나오는 달력인가요?" lead="사진에서 자주 나온 얼굴과 반려동물이에요. 여러 명 고를 수 있어요.">
      <Row>
        <Label>자주 나온 사람과 반려동물</Label>
        <Text style={styles.counter}>
          {selected.length}/{MAX_SUBJECTS}
        </Text>
      </Row>

      {!loaded ? (
        <View style={{ gap: 8 }}>
          <Row>
            <ActivityIndicator />
            <Note>사진첩에서 찾는 중{progress ? `, ${progress.done}/${progress.total}` : ''}</Note>
          </Row>
          {progress && progress.total > 0 ? <ProgressBar value={progress.done / progress.total} /> : null}
        </View>
      ) : sorted.length === 0 ? (
        <Note>
          {failed ? '자동으로 찾지 못했어요.' : '후보가 없어요.'} 아래 버튼으로 주인공 사진을 직접 골라 주세요.
        </Note>
      ) : (
        <View style={styles.cards}>
          {sorted.map((c) => {
            const on = selected.includes(c.id);
            return (
              <Pressable
                key={c.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${c.kind === 'pet' ? '반려동물' : '사람'}, 사진 ${c.count}장`}
                onPress={() => onTap(c)}
                style={[styles.card, on && styles.cardOn]}
              >
                <View>
                  <Thumb uri={c.thumbUri} style={styles.face} round />
                  {on ? (
                    <View style={styles.check}>
                      <Text style={styles.checkMark}>✓</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.count}>{c.count}장</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Button
        label="직접 추가"
        kind="secondary"
        onPress={() => router.push({ pathname: '/pick-subject', params: { kind: 'person' } })}
      />
      <Note>
        {selected.length === 0
          ? '아무도 고르지 않으면 잘 나온 사진 위주로 골라요.'
          : '같은 사람이 두 카드로 나뉘었으면 둘 다 고르세요. 합쳐서 찾아요.'}
      </Note>
      <Button label={loaded ? '다음' : '찾는 중…'} onPress={next} disabled={!loaded} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  counter: { fontSize: 14, fontWeight: '600', color: colors.quiet },
  cards: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  card: { width: '25%', alignItems: 'center', borderRadius: 12, borderWidth: 2, borderColor: 'transparent', paddingVertical: 3 },
  cardOn: { borderColor: colors.accent },
  face: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.soft },
  check: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: '#fff', fontSize: 13, fontWeight: '700' },
  count: { fontSize: 12, color: colors.quiet, marginTop: 4 },
});
