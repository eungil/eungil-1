import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SubjectMode } from '@/modules/calendar-core';
import { Button, colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

const MODES: { mode: SubjectMode; label: string }[] = [
  { mode: 'child', label: '아이' },
  { mode: 'family', label: '가족 전체' },
  { mode: 'couple', label: '연인' },
  { mode: 'pet', label: '반려동물' },
  { mode: 'me', label: '나' },
];

/** 2단계: 누구의 달력인지 정하기 */
export default function SubjectScreen() {
  const setSubject = useProject((s) => s.setSubject);
  const [mode, setMode] = useState<SubjectMode | null>(null);
  const [name, setName] = useState('');

  function next() {
    if (!mode) return;
    // TODO: detectSubjects() 후보 카드에서 고른 주인공 ID를 넘긴다
    setSubject(mode, [], name.trim(), null);
    router.push('/range');
  }

  return (
    <Screen title="누구의 달력인가요?" lead="고른 사람이 나온 사진 위주로 달마다 골라 드려요.">
      <View style={styles.chips}>
        {MODES.map((m) => (
          <Pressable
            key={m.mode}
            onPress={() => setMode(m.mode)}
            style={[styles.chip, mode === m.mode && styles.chipOn]}
          >
            <Text style={[styles.chipLabel, mode === m.mode && { color: '#fff' }]}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
      <Todo>자주 나오는 얼굴·반려동물 후보 카드 (detectSubjects), 직접 고르기 (registerSubject)</Todo>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="이름 (표지 제목에 써요, 선택)"
        style={styles.input}
      />
      <Todo>생일 입력 → 기념일 자동 추가</Todo>
      <Button label="다음" onPress={next} disabled={!mode} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipLabel: { fontSize: 15, color: colors.ink },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, fontSize: 16 },
});
