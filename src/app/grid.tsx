import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 5단계: 12개월 검토 */
export default function GridScreen() {
  const months = useProject((s) => s.project.months);

  return (
    <Screen title="달마다 한 장" lead="달을 눌러 사진을 바꿀 수 있어요.">
      <View style={styles.grid}>
        {months.map((m) => (
          <Link key={m.month} href={{ pathname: '/month/[month]', params: { month: String(m.month) } }} asChild>
            <Pressable style={styles.card}>
              {m.assetId ? (
                <Image source={{ uri: `ph://${m.assetId}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : null}
              <Text style={styles.label}>{m.month}월</Text>
            </Pressable>
          </Link>
        ))}
      </View>
      <Todo>해상도 경고 배지, 표지 카드, 다시 추천</Todo>
      <Button label="디자인 고르기" onPress={() => router.push('/design')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    width: '31.5%',
    aspectRatio: 3 / 4,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 8,
  },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink },
});
