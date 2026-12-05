import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore, { type Asset, errorCode } from '@/modules/calendar-core';
import { Button, Chip, colors, Note } from '@/src/components/ui';
import { koreanError } from '@/src/lib/errors';
import { photoMonthOf } from '@/src/lib/render';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

const MIN = 3;
const MAX = 5;
const PAGE = 200;

/** 후보에 주인공이 없을 때: 주인공이 나온 사진 3~5장을 직접 골라 등록한다 */
export default function PickSubjectScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const from = useProject((s) => s.project.photoRange.from);
  const addRegistered = useSubjects((s) => s.addRegistered);
  const [slot, setSlot] = useState(1);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 달을 바꾸면 이전 달의 늦은 응답이 섞이지 않도록 요청 번호로 거른다
  const reqRef = useRef(0);

  const loadPage = useCallback(
    (offset: number) => {
      const req = offset === 0 ? ++reqRef.current : reqRef.current;
      const { year, month } = photoMonthOf(from, slot);
      if (offset === 0) {
        setAssets([]);
        setHasMore(true);
      }
      setLoading(true);
      CalendarCore.listAssets({ year, month, subjectOnly: false, offset, limit: PAGE })
        .then((page) => {
          if (req !== reqRef.current) return;
          setAssets((prev) => (offset === 0 ? page : [...prev, ...page]));
          setHasMore(page.length === PAGE);
          setError(null);
        })
        .catch((e) => {
          if (req !== reqRef.current || errorCode(e) === 'CANCELLED') return;
          setError(koreanError(e, '사진 목록을 불러오지 못했어요.'));
          setHasMore(false);
        })
        .finally(() => {
          if (req === reqRef.current) setLoading(false);
        });
    },
    [from, slot],
  );

  useEffect(() => {
    // 달이 바뀔 때 로딩 표시를 먼저 켜는 동기 setState는 의도한 것 (한 번의 추가 렌더)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPage(0);
  }, [loadPage]);

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX ? p : [...p, id]));
  }

  async function register() {
    setBusy(true);
    try {
      const subject = await CalendarCore.registerSubject(picked);
      addRegistered(subject);
      router.back();
    } catch (e) {
      if (errorCode(e) === 'CANCELLED') return;
      const code = errorCode(e);
      // 권한, iCloud, 메모리 오류는 사진 선택 문제가 아니므로 원인 문구를 보여 준다
      Alert.alert(
        code ? '등록하지 못했어요' : kind === 'pet' ? '반려동물을 찾지 못했어요' : '얼굴을 찾지 못했어요',
        code ? koreanError(e) : '주인공이 크게, 정면으로 나온 사진으로 다시 골라 주세요.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.head}>
        <Note>
          {kind === 'pet' ? '반려동물' : '주인공'}이 크게 나온 사진을 {MIN}~{MAX}장 골라 주세요. ({picked.length}/{MAX})
        </Note>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {Array.from({ length: 12 }, (_, i) => {
            const { month } = photoMonthOf(from, i + 1);
            return <Chip key={i} label={`${month}월`} on={slot === i + 1} onPress={() => setSlot(i + 1)} />;
          })}
        </ScrollView>
      </View>
      <FlatList
        data={assets}
        numColumns={4}
        keyExtractor={(a) => a.id}
        onEndReached={() => {
          if (hasMore && !loading && assets.length > 0) loadPage(assets.length);
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={loading && assets.length ? <ActivityIndicator style={{ padding: 16 }} /> : undefined}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={{ marginTop: 40 }} />
          ) : error ? (
            <Text style={styles.empty}>{error}</Text>
          ) : (
            <Text style={styles.empty}>이 달에는 사진이 없어요.</Text>
          )
        }
        renderItem={({ item }) => {
          const n = picked.indexOf(item.id);
          return (
            <Pressable style={styles.cell} onPress={() => toggle(item.id)}>
              <Image source={{ uri: item.thumbUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              {n >= 0 ? (
                <View style={styles.mark}>
                  <Text style={styles.markText}>{n + 1}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />
      <View style={{ padding: 16 }}>
        <Button label="이 사진들로 등록" onPress={register} disabled={busy || picked.length < MIN} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { padding: 16, gap: 10 },
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: '#fff' },
  mark: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  empty: { textAlign: 'center', color: colors.quiet, marginTop: 40 },
});
