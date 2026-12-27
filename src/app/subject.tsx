import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import CalendarCore, { type Subject } from '@/modules/calendar-core';
import { Thumb } from '@/src/components/Thumb';
import { FlowFrame } from '@/src/components/Flow';
import { Button, colors, Note, Row, font } from '@/src/components/ui';
import { useProject } from '@/src/store/project';
import { MAX_SUBJECTS, useSubjects } from '@/src/store/subjects';

/**
 * 2단계 (고르기): 찾은 얼굴을 눌러 달력에 나올 사람을 고른다. 사람과 반려동물을 한 격자에 두고 최대 5명.
 * 후보는 찾는 중 화면이 채운다. 아직 없으면(앱을 다시 켠 뒤 이어서 만들기) 찾는 중으로 보낸다.
 */
export default function SubjectScreen() {
  const savedSubject = useProject((s) => s.project.subject);
  const candidates = useSubjects((s) => s.candidates);
  const selected = useSubjects((s) => s.selected);
  const loaded = useSubjects((s) => s.loaded);
  const lost = useSubjects((s) => s.lost);
  const toggle = useSubjects((s) => s.toggle);

  useEffect(() => {
    if (!loaded) router.replace('/subject-search');
  }, [loaded]);

  // 사진이 많은 순서. 사람과 반려동물을 섞어 보여 준다
  const sorted = useMemo(() => [...candidates].sort((a, b) => b.count - a.count), [candidates]);
  // 건너뛰었거나 찾기가 실패해 후보에 없는 고른 사람은 저장본의 얼굴로 보여 준다. 안 보이면 고른 수만 세고 뺄 수도 없다
  const known = new Set(candidates.map((c) => c.id));
  const hidden: Subject[] = selected
    .filter((id) => !known.has(id))
    .map((id) => ({
      id,
      kind: savedSubject.info[id]?.kind ?? 'person',
      count: 0,
      thumbUri: savedSubject.info[id]?.thumbUri ?? '',
    }));
  const shown = [...sorted, ...hidden];

  function onTap(id: string, on: boolean) {
    if (!on && selected.length >= MAX_SUBJECTS) {
      Alert.alert(`최대 ${MAX_SUBJECTS}명까지 고를 수 있어요`, '고른 사람을 빼고 다시 골라 주세요.');
      return;
    }
    toggle(id);
  }

  const count = selected.length;

  return (
    <FlowFrame
      step={2}
      title="달력에 나올 사람을 눌러 주세요"
      lead="반려동물도 돼요. 5명까지 고를 수 있어요."
      footer={
        <>
          <Button
            label={count === 0 ? '한 명 이상 눌러 주세요' : `${count}명으로 계속`}
            disabled={count === 0 || !loaded}
            onPress={() => {
              // 고른 주인공을 고정해 두면 앱을 껐다 켜도 다음 찾기에서 빠지지 않는다 (QA-056). 실패해도 다음 단계는 그대로 간다
              CalendarCore.pinSubjects(selected).catch(() => undefined);
              router.push('/subject-confirm');
            }}
          />
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/pick-subject' })} hitSlop={10} style={styles.link}>
            <Text style={styles.linkText}>찾는 얼굴이 없어요</Text>
          </Pressable>
        </>
      }
    >
      {(savedSubject.trimmed ?? 0) > 0 ? (
        <Note>예전 저장본에서 주인공이 {MAX_SUBJECTS}명을 넘어 앞의 {MAX_SUBJECTS}명만 남겼어요. 다시 골라도 돼요.</Note>
      ) : null}
      {lost > 0 ? <Note>앞서 고른 {lost}명은 새로 찾은 목록에 없어서 뺐어요. 다시 골라 주세요.</Note> : null}
      <Row>
        <Text style={styles.counter}>
          {count}/{MAX_SUBJECTS}명 골랐어요
        </Text>
      </Row>

      {!loaded ? (
        <Row>
          <ActivityIndicator />
          <Note>얼굴을 불러오는 중이에요</Note>
        </Row>
      ) : shown.length === 0 ? (
        <Note>자동으로 찾지 못했어요. 아래 “찾는 얼굴이 없어요”로 직접 골라 주세요.</Note>
      ) : (
        <View style={styles.grid}>
          {shown.map((c) => {
            const on = selected.includes(c.id);
            const kindText = c.kind === 'pet' ? '반려동물' : '사람';
            const caption = c.count > 0 ? `${kindText}, 사진 ${c.count}장` : `이전에 고른 ${kindText}`;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={caption}
                onPress={() => onTap(c.id, on)}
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
                <Text style={styles.count}>{caption}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </FlowFrame>
  );
}

const styles = StyleSheet.create({
  counter: { fontSize: 14, fontFamily: font.semi, color: colors.quiet },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, columnGap: 12 },
  card: { width: '48%', alignItems: 'center', borderRadius: 6, borderWidth: 3, borderColor: 'transparent', paddingVertical: 10 },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.soft },
  face: { width: 116, height: 116, borderRadius: 58, backgroundColor: colors.soft },
  check: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: colors.surface, fontSize: 15, fontFamily: font.bold },
  count: { fontFamily: font.regular, fontSize: 13, color: colors.quiet, marginTop: 6 },
  link: { alignSelf: 'center', paddingVertical: 6 },
  linkText: { fontFamily: font.regular, fontSize: 14, color: colors.quiet, textDecorationLine: 'underline' },
});
