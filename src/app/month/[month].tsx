import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import CalendarCore, { type Asset } from '@/modules/calendar-core';
import { Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 월 상세: 그 달 사진에서 교체 */
export default function MonthScreen() {
  const { month } = useLocalSearchParams<{ month: string }>();
  const m = Number(month);
  const from = useProject((s) => s.project.photoRange.from);
  const updateMonth = useProject((s) => s.updateMonth);
  const [assets, setAssets] = useState<Asset[]>([]);

  useEffect(() => {
    const start = new Date(`${from}T00:00:00`);
    const d = new Date(start.getFullYear(), start.getMonth() + m - 1, 1);
    CalendarCore.listAssets({ year: d.getFullYear(), month: d.getMonth() + 1, subjectOnly: false, offset: 0, limit: 120 })
      .then(setAssets)
      .catch(() => setAssets([]));
  }, [from, m]);

  function choose(a: Asset) {
    updateMonth(m, { assetId: a.id, locked: true });
    router.back();
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen title={`${m}월`}>
        <Todo>추천 후보 5장 캐러셀, 크롭·회전, 메모</Todo>
      </Screen>
      <FlatList
        data={assets}
        numColumns={4}
        keyExtractor={(a) => a.id}
        renderItem={({ item }) => (
          <Pressable style={styles.cell} onPress={() => choose(item)}>
            <Image source={{ uri: item.thumbUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: '#fff' },
});
