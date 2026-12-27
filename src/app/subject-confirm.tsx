import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { SubjectKind } from '@/modules/calendar-core';
import { FlowFrame } from '@/src/components/Flow';
import { Thumb } from '@/src/components/Thumb';
import { Button, colors, Note, Row, font } from '@/src/components/ui';
import { modeFor } from '@/src/lib/subjectMode';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

/**
 * 3단계 (확인): 고른 얼굴을 크게 보여 주고, 이대로 사진을 고를지 다시 고를지 정한다.
 * 다시 고르기는 고르기 화면으로 돌아가 선택을 유지한 채 고친다.
 */
export default function SubjectConfirmScreen() {
  const candidates = useSubjects((s) => s.candidates);
  const selected = useSubjects((s) => s.selected);
  const loaded = useSubjects((s) => s.loaded);
  const setSubject = useProject((s) => s.setSubject);
  const setSubjectInfo = useProject((s) => s.setSubjectInfo);
  const savedSubject = useProject((s) => s.project.subject);
  const photoRange = useProject((s) => s.project.photoRange);
  const ready = loaded && selected.length > 0;

  // 이어서 만들기로 들어오면 고른 목록이 없다. 찾는 중으로 보내 저장된 선택을 되살린다
  useEffect(() => {
    if (!loaded) router.replace('/subject-search');
    else if (selected.length === 0) router.replace('/subject');
  }, [loaded, selected.length]);

  // 후보 목록에 없으면 저장본의 종류와 썸네일을 쓴다 (월별 칩과 같은 규칙)
  const kindOf = (id: string): SubjectKind =>
    candidates.find((c) => c.id === id)?.kind ?? savedSubject.info[id]?.kind ?? 'person';
  const thumbOf = (id: string) => candidates.find((c) => c.id === id)?.thumbUri ?? savedSubject.info[id]?.thumbUri ?? '';

  function start() {
    setSubject(modeFor(selected.map(kindOf)), selected, `${photoRange.from}~${photoRange.to}`);
    setSubjectInfo(Object.fromEntries(selected.map((id) => [id, { kind: kindOf(id), thumbUri: thumbOf(id) }])));
    router.replace('/analyzing');
  }

  if (!ready) {
    return (
      <FlowFrame step={3} title="확인하고 있어요">
        <Row>
          <ActivityIndicator />
        </Row>
      </FlowFrame>
    );
  }

  const n = selected.length;
  return (
    <FlowFrame
      step={3}
      title={`이 ${n}명이 나온 사진으로 달마다 골라 드릴게요`}
      lead="맞으면 시작하고, 아니면 다시 고르세요."
      footer={
        <>
          <Button label="사진 고르기 시작" onPress={start} />
          <Button label="다시 고르기" kind="secondary" onPress={() => router.back()} />
        </>
      }
    >
      <View style={styles.faces}>
        {selected.map((id) => (
          <View key={id} style={styles.face}>
            <Thumb uri={thumbOf(id)} style={styles.photo} round />
            <Text style={styles.label}>{kindOf(id) === 'pet' ? '반려동물' : '사람'}</Text>
          </View>
        ))}
      </View>
      <Note>원하는 사람이 안 나온 것 같으면 다시 고르세요. 고른 사람은 그대로 남아요.</Note>
    </FlowFrame>
  );
}

const styles = StyleSheet.create({
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'center', paddingVertical: 8 },
  face: { alignItems: 'center', width: 130 },
  photo: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.soft },
  label: { marginTop: 6, fontFamily: font.regular, fontSize: 14, color: colors.quiet },
});
