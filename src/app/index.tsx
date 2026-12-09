import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore from '@/modules/calendar-core';
import { Button, colors, Note, Screen } from '@/src/components/ui';
import { openSupportMail } from '@/src/lib/support';
import { loadLastProject, type Saved } from '@/src/lib/storage';
import { useProject } from '@/src/store/project';

const EXAMPLES = [
  { title: '지우의 2027', tint: '#ffd8a8', note: '아이 사진으로 만든 벽걸이 달력' },
  { title: '우리 가족 2027', tint: '#c3fae8', note: '가족 단체 사진을 달마다 한 장씩' },
  { title: '보리의 한 해', tint: '#d0bfff', note: '반려동물 사진으로 만든 탁상 달력' },
];

/** 1단계: 온보딩과 사진 권한 */
export default function Onboarding() {
  const reset = useProject((s) => s.reset);
  const load = useProject((s) => s.load);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const { width } = useWindowDimensions();
  const cardW = width - 48;

  useEffect(() => {
    loadLastProject().then(setSaved);
  }, []);

  async function ensureAccess(): Promise<boolean> {
    const access = await CalendarCore.requestPhotoAccess();
    if (access === 'denied') {
      Alert.alert('사진 접근이 꺼져 있어요', '설정에서 사진 접근을 허용해야 달력을 만들 수 있어요.', [
        { text: '닫기', style: 'cancel' },
        { text: '설정 열기', onPress: () => Linking.openSettings() },
      ]);
      return false;
    }
    if (access === 'limited') {
      await new Promise<void>((resolve) =>
        Alert.alert(
          '일부 사진만 허용했어요',
          '전체 사진을 허용하면 달마다 더 좋은 사진을 골라 드릴 수 있어요.',
          [
            { text: '이대로 진행', style: 'cancel', onPress: () => resolve() },
            { text: '설정 열기', onPress: () => (Linking.openSettings(), resolve()) },
          ],
        ),
      );
    }
    return true;
  }

  async function start() {
    setBusy(true);
    try {
      if (!(await ensureAccess())) return;
      reset();
      router.push('/subject');
    } finally {
      setBusy(false);
    }
  }

  async function resume() {
    if (!saved) return;
    setBusy(true);
    try {
      if (!(await ensureAccess())) return;
      load(saved.project, saved.picks);
      router.push('/grid');
      if (saved.route && saved.route !== '/grid') router.push(saved.route as '/design');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen title="또 한 살" lead="작년 사진에서 달마다 한 장씩 골라, 인쇄소에 바로 맡길 수 있는 달력 파일을 만들어요.">
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }}>
          {EXAMPLES.map((ex) => (
            <View key={ex.title} style={{ width, paddingHorizontal: 24 }}>
              <ExamplePage width={cardW} {...ex} />
            </View>
          ))}
        </ScrollView>
        <Note>사진은 휴대폰 밖으로 전송되지 않아요.</Note>
        {saved ? (
          <Button
            label={`이어서 만들기${saved.project.title ? ` · ${saved.project.title}` : ''}`}
            onPress={resume}
            disabled={busy}
          />
        ) : null}
        <Button label={saved ? '새 달력 만들기' : '시작하기'} kind={saved ? 'secondary' : 'primary'} onPress={start} disabled={busy} />
        <Pressable accessibilityRole="button" onPress={openSupportMail} hitSlop={12} style={styles.support}>
          <Text style={styles.supportText}>문의하기</Text>
        </Pressable>
      </Screen>
    </SafeAreaView>
  );
}

/** 완성 달력 예시. 실제 사진 대신 색 면과 날짜 칸으로 그린다 */
function ExamplePage({ width, title, tint, note }: { width: number; title: string; tint: string; note: string }) {
  const h = width * 1.1;
  return (
    <View style={[styles.page, { width, height: h }]}>
      <View style={{ flex: 1.3, backgroundColor: tint, justifyContent: 'flex-end', padding: 14 }}>
        <Text style={styles.exTitle}>{title}</Text>
      </View>
      <View style={{ flex: 1, padding: 14 }}>
        <Text style={styles.exMonth}>5</Text>
        <View style={styles.exGrid}>
          {Array.from({ length: 35 }, (_, i) => (
            <Text key={i} style={[styles.exDay, i % 7 === 0 && { color: colors.bad }]}>
              {i >= 6 && i - 5 <= 31 ? i - 5 : ''}
            </Text>
          ))}
        </View>
      </View>
      <Text style={styles.exNote}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', backgroundColor: '#fff' },
  exTitle: { fontSize: 22, fontWeight: '700', color: colors.ink },
  exMonth: { fontSize: 26, fontWeight: '700', color: colors.ink },
  exGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  exDay: { width: `${100 / 7}%`, fontSize: 11, color: colors.ink, textAlign: 'center', paddingVertical: 2 },
  exNote: { position: 'absolute', top: 12, left: 14, fontSize: 12, color: colors.ink, opacity: 0.7 },
  support: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12, marginTop: 4 },
  supportText: { fontSize: 13, color: colors.quiet },
});
