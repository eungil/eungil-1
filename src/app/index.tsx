import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore from '@/modules/calendar-core';
import { Intro } from '@/src/components/Intro';
import { Button, colors, font, Note, Screen } from '@/src/components/ui';
import { openSupportMail } from '@/src/lib/support';
import { deleteCalendar, hasSeenIntro, loadLastProject, markIntroSeen, pruneOnceOnLaunch, type Saved } from '@/src/lib/storage';
import { useProject } from '@/src/store/project';

/**
 * 이어서 만들기로 열 때 쌓을 화면 순서. 마지막 칸이 저장된 화면이다.
 * 미리보기 뒤의 꾸미기와 내보내기는 12달과 미리보기를 거쳐 온 것으로 맞춘다.
 */
const RESUME_STACK: Record<string, Href[]> = {
  '/range': ['/range'],
  // 주인공 흐름은 찾는 중부터 다시 돈다. 찾는 중이 저장된 선택을 되살려 고르기로 넘긴다 (QA-050)
  '/subject-search': ['/range', '/subject-search'],
  '/subject': ['/range', '/subject-search'],
  '/subject-confirm': ['/range', '/subject-search'],
  '/analyzing': ['/analyzing'],
  '/grid': ['/grid'],
  '/design': ['/grid', '/design'],
  '/preview': ['/grid', '/design', '/preview'],
  '/export': ['/grid', '/design', '/preview', '/export'],
};

const EXAMPLES = [
  { title: '우리 아이의 한 해', tint: colors.photo1, note: '아이 사진으로 만든 벽걸이 달력' },
  { title: '우리 가족 열두 달', tint: colors.photo2, note: '가족 단체 사진을 달마다 한 장씩' },
  { title: '보리의 한 해', tint: colors.photo3, note: '반려동물 사진으로 만든 탁상 달력' },
];

/** 1단계: 온보딩과 사진 권한 */
export default function Onboarding() {
  const reset = useProject((s) => s.reset);
  const load = useProject((s) => s.load);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  // null: 첫 실행 기록을 읽는 중. false: 소개를 아직 안 봄
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  // 홈의 '사용 안내 다시 보기'로 연 소개. 닫아도 introSeen은 그대로 둔다
  const [replayIntro, setReplayIntro] = useState(false);
  const { width } = useWindowDimensions();
  const cardW = width - 48;

  // 흐름 화면에서 뒤로 돌아오면 저장본이 바뀌어 있다(새로 만든 달력 등). 홈에 다시 올 때마다 디스크에서 읽는다
  // 앱을 켠 뒤 처음 홈에 올 때 세션이 가리키지 않는 옛 달력 파일을 먼저 치운다 (QA-065). 끝난 뒤에 저장본을 읽는다
  const refreshSaved = useCallback(() => {
    pruneOnceOnLaunch()
      .then(() => loadLastProject())
      .then(setSaved);
  }, []);
  useFocusEffect(refreshSaved);

  useEffect(() => {
    hasSeenIntro().then(setIntroSeen, () => setIntroSeen(true));
  }, []);

  function finishIntro() {
    setIntroSeen(true);
    markIntroSeen().catch(() => {});
  }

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

  /** 저장된 달력을 지워도 되는지 묻는다. 취소나 바깥을 눌러 닫으면 false */
  function confirmNewCalendar(): Promise<boolean> {
    return new Promise((resolve) =>
      Alert.alert(
        '새 달력을 만들까요?',
        '만들던 달력은 지워져요. 이미 내보낸 PDF는 그대로예요.',
        [
          { text: '취소', style: 'cancel', onPress: () => resolve(false) },
          { text: '새로 만들기', style: 'destructive', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      ),
    );
  }

  async function start() {
    setBusy(true);
    try {
      // 삭제 대상은 화면 상태가 아니라 디스크의 세션 기록으로 다시 읽는다. 상태는 옛 값일 수 있다
      const current = await loadLastProject();
      // 저장본이 있으면 먼저 묻는다. 사진 권한이 막혀 못 시작하는 경우에도 달력은 지우지 않도록 권한을 달력 삭제보다 먼저 본다
      if (current && !(await confirmNewCalendar())) return;
      if (!(await ensureAccess())) return;
      if (current) {
        // 삭제가 실패해도 새 달력 시작은 막지 않는다
        await deleteCalendar(current.project.id).catch(() => {});
        setSaved(null);
      }
      reset();
      router.push('/range');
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
      // 주인공이 0명인 저장본은 어느 화면이든 주인공 흐름부터 다시 고른다. 분석에 주인공 0명으로 들어가지 않게 한다
      const route = saved.route ?? '';
      const noSubject = saved.project.subject.ids.length === 0 && route !== '/range';
      const stack = noSubject ? RESUME_STACK['/subject-search'] : (RESUME_STACK[route] ?? ['/grid']);
      for (const path of stack) router.push(path);
    } finally {
      setBusy(false);
    }
  }

  if (introSeen === null) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
      </View>
    );
  }
  if (replayIntro) return <Intro onDone={() => setReplayIntro(false)} />;
  if (!introSeen) return <Intro onDone={finishIntro} />;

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
            label={`이어서 만들기${saved.project.title ? `: ${saved.project.title}` : ''}`}
            onPress={resume}
            disabled={busy}
          />
        ) : null}
        <Button label={saved ? '새 달력 만들기' : '시작하기'} kind={saved ? 'secondary' : 'primary'} onPress={start} disabled={busy} />
        <View style={styles.links}>
          <Pressable accessibilityRole="button" accessibilityLabel="문의하기" onPress={openSupportMail} hitSlop={8} style={styles.support}>
            <Text style={styles.supportText}>문의하기</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="사용 안내 다시 보기"
            onPress={() => setReplayIntro(true)}
            hitSlop={8}
            style={styles.support}
          >
            <Text style={styles.supportText}>사용 안내 다시 보기</Text>
          </Pressable>
        </View>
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
            <Text key={i} style={[styles.exDay, i % 7 === 0 && { color: colors.holiday }]}>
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
  page: { borderRadius: 6, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', backgroundColor: colors.surface },
  exTitle: { fontFamily: font.serif, fontSize: 22, lineHeight: 28, color: colors.ink },
  exMonth: { fontFamily: font.serif, fontSize: 30, lineHeight: 34, color: colors.ink },
  exGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  exDay: { width: `${100 / 7}%`, fontFamily: font.regular, fontSize: 11, color: colors.ink, textAlign: 'center', paddingVertical: 2 },
  exNote: { position: 'absolute', top: 12, left: 14, fontFamily: font.regular, fontSize: 12, color: colors.ink, opacity: 0.7 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  support: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  supportText: { fontFamily: font.regular, fontSize: 13, color: colors.quiet, textDecorationLine: 'underline' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});
