import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import CalendarCore, { errorCode } from '@/modules/calendar-core';
import { Button, colors, Note, PrintBadge, printColor, Row, Screen, font } from '@/src/components/ui';
import { photoMonthOf } from '@/src/lib/render';
import { hasSeenGridHint, markGridHintSeen } from '@/src/lib/storage';
import { usePrintChecks } from '@/src/lib/usePrintChecks';
import { useProject } from '@/src/store/project';

/** 5단계: 12개월 검토 */
export default function GridScreen() {
  const project = useProject((s) => s.project);
  const picks = useProject((s) => s.picks);
  const warnings = useProject((s) => s.warnings);
  const prints = useProject((s) => s.prints);
  const applyPicks = useProject((s) => s.applyPicks);
  const updateMonth = useProject((s) => s.updateMonth);
  const [busy, setBusy] = useState(false);
  // 첫 진입 안내 띠. 읽기 전에는 안 보이고, 닫으면 다시 나오지 않는다
  const [hint, setHint] = useState(false);
  usePrintChecks();

  useEffect(() => {
    hasSeenGridHint().then((seen) => setHint(!seen), () => {});
  }, []);

  function closeHint() {
    setHint(false);
    markGridHintSeen().catch(() => {});
  }

  const { months, cover, photoRange, subject } = project;
  const used = new Set(months.map((m) => m.assetId).filter(Boolean));
  const lowRes = Object.values(prints).filter((p) => p.level !== 'ok').length;

  async function rerank() {
    // 주인공 없이 추천하지 않는다. 주인공 찾기부터 다시 고른다
    if (subject.ids.length === 0) {
      router.push('/subject-search');
      return;
    }
    setBusy(true);
    const jobId = `rerank-${Date.now()}`;
    try {
      const result = await CalendarCore.rankMonths({ ...photoRange, subjectIds: subject.ids, mode: subject.mode }, jobId);
      applyPicks(result);
    } catch (e) {
      if (errorCode(e) !== 'CANCELLED') Alert.alert('다시 추천하지 못했어요', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  /** 빈 달: 앞뒤 달 후보 중 아직 안 쓴 사진을 가져온다 */
  function borrow(month: number) {
    for (const n of [month - 1, month + 1, month - 2, month + 2]) {
      const p = (picks[n] ?? []).find((c) => !used.has(c.assetId));
      if (p) {
        updateMonth(month, { assetId: p.assetId, crop: [0, 0, 1, 1], locked: true });
        return;
      }
    }
    router.push({ pathname: '/month/[month]', params: { month: String(month) } });
  }

  /** 기간과 주인공은 이 화면에서 기간 화면으로 가서 바꾼다. 잠기지 않은 달은 다시 추천된다 */
  function changeSetup() {
    Alert.alert(
      '기간과 주인공을 바꿀까요?',
      '직접 고른 달은 그대로 두고 나머지만 새로 골라요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '바꾸기', onPress: () => router.push('/range') },
      ],
    );
  }

  return (
    <Screen title="달마다 한 장" lead="달을 눌러 사진을 바꾸거나 자를 수 있어요.">
      {hint ? (
        <View style={styles.hint} accessibilityRole="alert">
          <Text style={styles.hintTitle}>달을 눌러 사진을 바꿔요</Text>
          <Text style={styles.hintBody}>직접 고른 달은 다시 추천해도 그대로예요.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="안내 닫기" onPress={closeHint} hitSlop={8} style={styles.hintOk}>
            <Text style={styles.hintOkText}>알겠어요</Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable
        onPress={changeSetup}
        disabled={busy}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="기간, 주인공 바꾸기"
        style={styles.setup}
      >
        <Text style={styles.setupText}>기간, 주인공 바꾸기</Text>
      </Pressable>
      <Link href={{ pathname: '/month/[month]', params: { month: 'cover' } }} asChild>
        <Pressable style={[styles.cover, { borderColor: printColor(prints.cover) ?? colors.line }]}>
          {cover.assetId ? (
            <Image source={{ uri: `ph://${cover.assetId}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : null}
          <Text style={styles.coverLabel}>{project.title.trim() ? `표지: ${project.title.trim()}` : '표지'}</Text>
          <PrintBadge check={prints.cover} />
        </Pressable>
      </Link>

      <View style={styles.grid}>
        {months.map((m) => {
          const check = prints[String(m.month)];
          const photoMonth = photoMonthOf(photoRange.from, m.month).month;
          const warn = warnings[m.month];
          return (
            <View key={m.month} style={styles.cardWrap}>
              <Link href={{ pathname: '/month/[month]', params: { month: String(m.month) } }} asChild>
                <Pressable
                  style={[
                    styles.card,
                    m.assetId ? styles.cardFilled : styles.cardEmpty,
                    printColor(check) ? { borderColor: printColor(check), borderWidth: 2 } : null,
                  ]}
                >
                  {m.assetId ? (
                    <Image source={{ uri: `ph://${m.assetId}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : null}
                  <PrintBadge check={check} />
                  <View style={styles.labelBox}>
                    <Text style={styles.label}>
                      {m.month}월
                    </Text>
                    {photoMonth !== m.month ? <Text style={styles.sub}>{photoMonth}월 사진</Text> : null}
                  </View>
                </Pressable>
              </Link>
              {!m.assetId ? (
                <Pressable onPress={() => borrow(m.month)} style={styles.borrow}>
                  <Text style={styles.borrowText}>앞뒤 달에서 가져오기</Text>
                </Pressable>
              ) : warn === 'no-subject-photos' ? (
                <Text style={styles.warn}>주인공 없음</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {lowRes > 0 ? (
        <Note tone="error">해상도가 낮은 사진이 {lowRes}장 있어요. 인쇄하면 흐릿할 수 있어요.</Note>
      ) : null}
      <Row>
        <View style={{ flex: 1 }}>
          <Button label={busy ? '추천하는 중…' : '다시 추천'} kind="secondary" onPress={rerank} disabled={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="다음: 꾸미기" onPress={() => router.push('/design')} />
        </View>
      </Row>
      <Note>다시 추천은 직접 고른 달을 그대로 두고 나머지만 새로 골라요.</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { backgroundColor: colors.soft, borderLeftWidth: 4, borderLeftColor: colors.accent, borderRadius: 6, paddingVertical: 12, paddingHorizontal: 14 },
  hintTitle: { fontSize: 15, fontFamily: font.bold, color: colors.ink },
  hintBody: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: colors.quiet, marginTop: 3 },
  hintOk: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, marginTop: 2 },
  hintOkText: { fontSize: 14, fontFamily: font.semi, color: colors.accent },
  setup: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  setupText: { fontSize: 14, fontFamily: font.semi, color: colors.accent },
  cover: {
    height: 120,
    borderRadius: 6,
    borderWidth: 2,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 10,
    backgroundColor: colors.soft,
  },
  coverLabel: { fontSize: 15, fontFamily: font.serif, color: colors.ink, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardWrap: { width: '31.5%' },
  card: { aspectRatio: 3 / 4, borderRadius: 2, overflow: 'hidden', justifyContent: 'flex-end' },
  cardFilled: { backgroundColor: colors.soft },
  cardEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.quiet },
  labelBox: { padding: 6, backgroundColor: 'rgba(251,247,238,0.94)' },
  label: { fontSize: 13, fontFamily: font.semi, color: colors.ink },
  sub: { fontFamily: font.regular, fontSize: 10, color: colors.quiet },
  borrow: { minHeight: 44, justifyContent: 'center' },
  borrowText: { fontFamily: font.regular, fontSize: 11, color: colors.accent, textAlign: 'center' },
  warn: { fontFamily: font.regular, fontSize: 11, color: colors.quiet, textAlign: 'center', paddingVertical: 4 },
});
