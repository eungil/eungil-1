import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import CalendarCore, { errorCode, type SubjectMode } from '@/modules/calendar-core';
import { Thumb } from '@/src/components/Thumb';
import { Button, Chip, colors, Label, Note, ProgressBar, Row, Screen } from '@/src/components/ui';
import { isValidIsoDate } from '@/src/lib/dates';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

/** 자주 나오는 얼굴과 반려동물 후보 최대 수 (Swift 상한과 맞춤) */
const DETECT_LIMIT = 8;

const MODES: { mode: SubjectMode; label: string }[] = [
  { mode: 'child', label: '아이' },
  { mode: 'family', label: '가족 전체' },
  { mode: 'couple', label: '연인' },
  { mode: 'pet', label: '반려동물' },
  { mode: 'me', label: '나' },
];

/** 3단계: 누구의 달력인지 정하기. 후보는 range에서 정한 기간으로 찾는다 */
export default function SubjectScreen() {
  const photoRange = useProject((s) => s.project.photoRange);
  const savedSubject = useProject((s) => s.project.subject);
  const setSubject = useProject((s) => s.setSubject);
  const { candidates, selected, loaded, setCandidates, toggle, clear } = useSubjects();
  const [mode, setMode] = useState<SubjectMode | null>(null);
  // 꾸미기 시트와 같은 store 값에서 시작한다. 여기서 빈칸으로 덮어쓰지 않게
  const [name, setName] = useState(savedSubject.name);
  const [birthday, setBirthday] = useState(savedSubject.birthday ?? '');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);

  // 화면에 들어오면 바로 자주 나오는 얼굴과 반려동물을 찾기 시작한다
  useEffect(() => {
    clear();
    const jobId = `detect-${Date.now()}`;
    const sub = CalendarCore.addListener('onAnalyzeProgress', (e) => {
      if (e.jobId === jobId) setProgress({ done: e.done, total: e.total });
    });
    CalendarCore.detectSubjects(photoRange, DETECT_LIMIT, jobId)
      .then(setCandidates)
      .catch((e) => {
        if (errorCode(e) !== 'CANCELLED') setFailed(true);
        setCandidates([]);
      });
    return () => {
      sub.remove();
      CalendarCore.cancel(jobId);
    };
  }, [photoRange, setCandidates, clear]);

  const shown = useMemo(() => {
    if (!mode) return candidates;
    const kind = mode === 'pet' ? 'pet' : 'person';
    return candidates.filter((c) => c.kind === kind || selected.includes(c.id));
  }, [candidates, mode, selected]);

  // 빈칸이거나 실제 있는 날짜여야 한다(2월 31일 같은 값이 기념일로 들어가지 않게)
  const birthdayOk = birthday === '' || isValidIsoDate(birthday);

  function next() {
    if (!mode || !birthdayOk) return;
    const ids = selected.filter((id) => candidates.some((c) => c.id === id));
    setSubject(mode, ids, name.trim(), birthday || null);
    router.replace('/analyzing');
  }

  return (
    <Screen title="누구의 달력인가요?" lead="고른 주인공이 나온 사진 위주로 달마다 골라 드려요.">
      <Row>
        {MODES.map((m) => (
          <Chip key={m.mode} label={m.label} on={mode === m.mode} onPress={() => setMode(m.mode)} />
        ))}
      </Row>

      <Label>{mode === 'pet' ? '자주 나오는 반려동물' : '자주 나오는 얼굴'}</Label>
      {!loaded ? (
        <View style={{ gap: 8 }}>
          <Row>
            <ActivityIndicator />
            <Note>사진첩에서 찾는 중{progress ? `, ${progress.done}/${progress.total}` : ''}</Note>
          </Row>
          {progress && progress.total > 0 ? <ProgressBar value={progress.done / progress.total} /> : null}
        </View>
      ) : shown.length === 0 ? (
        <Note>{failed ? '자동으로 찾지 못했어요. 주인공 사진을 직접 골라 주세요.' : '후보가 없어요. 주인공 사진을 직접 골라 주세요.'}</Note>
      ) : (
        <>
          <View style={styles.cards}>
            {shown.map((c) => {
              const on = selected.includes(c.id);
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`후보, 사진 ${c.count}장`}
                  onPress={() => toggle(c.id)}
                  style={[styles.card, on && styles.cardOn]}
                >
                  <Thumb uri={c.thumbUri} style={styles.face} round />
                  <Text style={styles.count}>{c.count}장</Text>
                </Pressable>
              );
            })}
          </View>
          <Note>같은 사람이 두 카드로 나뉘었으면 둘 다 고르세요. 합쳐서 찾아요.</Note>
        </>
      )}
      <Button
        label="사진 3~5장으로 직접 고르기"
        kind="secondary"
        onPress={() => router.push({ pathname: '/pick-subject', params: { kind: mode === 'pet' ? 'pet' : 'person' } })}
      />

      <Label>이름과 생일 (선택)</Label>
      <TextInput value={name} onChangeText={setName} placeholder="이름 (표지 제목에 써요)" style={styles.input} />
      <TextInput
        value={birthday}
        onChangeText={setBirthday}
        placeholder="생일 YYYY-MM-DD (달력에 표시해요)"
        keyboardType="numbers-and-punctuation"
        style={[styles.input, !birthdayOk && { borderColor: colors.bad }]}
      />
      <Button label="다음" onPress={next} disabled={!mode || !birthdayOk} />
      {mode && selected.length === 0 ? <Note>주인공을 고르지 않으면 잘 나온 사진 위주로 골라요.</Note> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  card: { width: '25%', alignItems: 'center', borderRadius: 12, borderWidth: 2, borderColor: 'transparent', paddingVertical: 3 },
  cardOn: { borderColor: colors.accent },
  face: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.soft },
  count: { fontSize: 12, color: colors.quiet, marginTop: 4 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 16 },
});
