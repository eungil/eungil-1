import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';

import CalendarCore, { type Asset, errorCode } from '@/modules/calendar-core';
import { FlowFrame } from '@/src/components/Flow';
import { Thumb } from '@/src/components/Thumb';
import { Button, Chip, colors, Note, font } from '@/src/components/ui';
import { koreanError } from '@/src/lib/errors';
import { photoMonthOf } from '@/src/lib/render';
import { useProject } from '@/src/store/project';
import { MAX_SUBJECTS, useSubjects } from '@/src/store/subjects';

const MIN = 3;
const MAX = 5;
/** 한 번에 받는 사진 수. listAssets는 달 하나만 주므로 달이 비면 다음 달로 넘어가며 채운다 */
const PAGE = 200;
/** 0은 '전체 기간'. 1~12는 사진 범위의 달 번호(슬롯) */
const ALL = 0;
const SLOTS = 12;

type Cursor = { slot: number; offset: number };

/** 다음 읽을 위치. 달을 다 읽었으면 null(끝) */
function advance(cur: Cursor, got: number, lastSlot: number): Cursor | null {
  if (got === PAGE) return { slot: cur.slot, offset: cur.offset + PAGE };
  if (cur.slot < lastSlot) return { slot: cur.slot + 1, offset: 0 };
  return null;
}

/**
 * 2-1 (직접 알려 주기): 주인공이 나온 사진 3~5장을 골라 등록한다.
 * from이 'search'면 찾는 중 화면에서 왔다. 등록하면 고르기(/subject)로 바꿔 끼운다. 아니면 고르기에서 밀고 들어온 것이니 뒤로 간다.
 */
export default function PickSubjectScreen() {
  const { from: origin } = useLocalSearchParams<{ from?: string }>();
  const from = useProject((s) => s.project.photoRange.from);
  const addRegistered = useSubjects((s) => s.addRegistered);
  const [slot, setSlot] = useState<number>(ALL);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 다음에 읽을 위치. null이면 더 읽을 사진이 없다
  const nextRef = useRef<Cursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const loadingRef = useRef(false);
  // 달이나 범위를 바꾸면 이전 요청의 늦은 응답이 섞이지 않도록 요청 번호로 거른다
  const reqRef = useRef(0);

  const firstSlot = slot === ALL ? 1 : slot;
  const lastSlot = slot === ALL ? SLOTS : slot;

  const loadMore = useCallback(
    async (reset: boolean) => {
      if (!reset && loadingRef.current) return;
      const req = reset ? ++reqRef.current : reqRef.current;
      let cur: Cursor | null = reset ? { slot: firstSlot, offset: 0 } : nextRef.current;
      if (!cur) return;
      loadingRef.current = true;
      setLoading(true);
      if (reset) {
        setAssets([]);
        setError(null);
      }
      try {
        const out: Asset[] = [];
        // 빈 달은 건너뛰고, 사진이 하나라도 나오거나 끝날 때까지 읽는다
        while (cur && out.length === 0) {
          const { year, month } = photoMonthOf(from, cur.slot);
          const page = await CalendarCore.listAssets({ year, month, subjectOnly: false, offset: cur.offset, limit: PAGE });
          if (req !== reqRef.current) return;
          out.push(...page);
          cur = advance(cur, page.length, lastSlot);
        }
        if (req !== reqRef.current) return;
        nextRef.current = cur;
        setHasMore(cur !== null);
        setAssets((prev) => (reset ? out : [...prev, ...out]));
      } catch (e) {
        if (req !== reqRef.current || errorCode(e) === 'CANCELLED') return;
        nextRef.current = null;
        setHasMore(false);
        setError(koreanError(e, '사진 목록을 불러오지 못했어요.'));
      } finally {
        if (req === reqRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [from, firstSlot, lastSlot],
  );

  useEffect(() => {
    // 범위가 바뀔 때 로딩 표시를 먼저 켜는 동기 setState는 의도한 것 (한 번의 추가 렌더)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMore(true);
  }, [loadMore]);

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX ? p : [...p, id]));
  }

  // 찾는 중에서 왔으면 고르기 화면으로 바꿔 끼운다(뒤로 가면 끝난 찾는 중이 다시 보이므로). 고르기에서 왔으면 뒤로 간다
  function leave() {
    if (origin === 'search') router.replace('/subject');
    else router.back();
  }

  async function register() {
    setBusy(true);
    try {
      const subject = await CalendarCore.registerSubject(picked);
      // 이미 5명이 골라져 있으면 새 사람은 목록에만 올라가고 선택되지 않는다. 그 사실을 알려 준다.
      // 이미 고른 사람을 다시 등록한 경우는 자리를 더 쓰지 않으므로 안내하지 않는다
      const st = useSubjects.getState();
      const full = st.selected.length >= MAX_SUBJECTS && !st.selected.includes(subject.id);
      addRegistered(subject);
      if (full) {
        Alert.alert(`${MAX_SUBJECTS}명까지 고를 수 있어요`, '등록한 사람은 목록에 올렸어요. 한 명을 빼고 골라 주세요.', [
          { text: '확인', onPress: leave },
        ]);
      } else {
        leave();
      }
    } catch (e) {
      if (errorCode(e) === 'CANCELLED') return;
      const code = errorCode(e);
      // 권한, iCloud, 메모리 오류는 사진 선택 문제가 아니므로 원인 문구를 보여 준다
      Alert.alert(
        code ? '등록하지 못했어요' : '얼굴을 찾지 못했어요',
        code ? koreanError(e) : '주인공이 크게, 정면으로 나온 사진으로 다시 골라 주세요.',
      );
    } finally {
      setBusy(false);
    }
  }

  const emptyText = slot === ALL ? '이 기간에는 사진이 없어요.' : '이 달에는 사진이 없어요.';

  return (
    <FlowFrame
      step={2}
      title="주인공이 잘 나온 사진 3장을 골라 주세요"
      lead="얼굴이 크게 나온 사진이 좋아요"
      scroll={false}
      footer={
        <>
          {picked.length < MIN ? <Note>{MIN}~{MAX}장 골라 주세요</Note> : null}
          <Button
            label={`${picked.length}장 골랐어요`}
            onPress={register}
            disabled={busy || picked.length < MIN}
          />
        </>
      }
    >
      <View style={{ gap: 10 }}>
          <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label="전체" on={slot === ALL} onPress={() => setSlot(ALL)} />
            {Array.from({ length: SLOTS }, (_, i) => {
              const { month } = photoMonthOf(from, i + 1);
              return <Chip key={i} label={`${month}월`} on={slot === i + 1} onPress={() => setSlot(i + 1)} />;
            })}
          </ScrollView>
      </View>
      <FlatList
        style={{ flex: 1 }}
        data={assets}
        numColumns={4}
        keyExtractor={(a) => a.id}
        onEndReached={() => {
          if (hasMore && !loading && assets.length > 0) loadMore(false);
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={loading && assets.length ? <ActivityIndicator style={{ padding: 16 }} /> : undefined}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: 40 }} />
          ) : error ? (
            <Text style={styles.empty}>{error}</Text>
          ) : (
            <Text style={styles.empty}>{emptyText}</Text>
          )
        }
        renderItem={({ item }) => {
          const n = picked.indexOf(item.id);
          return (
            <Pressable style={styles.cell} onPress={() => toggle(item.id)}>
              <Thumb uri={item.thumbUri} style={StyleSheet.absoluteFill} />
              {n >= 0 ? (
                <View style={styles.mark}>
                  <Text style={styles.markText}>{n + 1}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />
    </FlowFrame>
  );
}

const styles = StyleSheet.create({
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: colors.bg },
  mark: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 2,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: colors.surface, fontSize: 12, fontFamily: font.bold },
  empty: { fontFamily: font.regular, textAlign: 'center', color: colors.quiet, marginTop: 40 },
});
