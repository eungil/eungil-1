import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, colors } from '@/src/components/ui';

/** 첫 실행에만 보이는 소개 세 장. 마지막 장에서 가격 한 줄을 보여 준다 */
const PAGES = [
  {
    title: '작년 사진에서\n달마다 한 장',
    body: '사진첩에서 작년 사진을 달마다 한 장씩 골라 드려요. 주인공을 고르면 그 사람이 나온 사진을 먼저 골라요.',
  },
  {
    title: '바꾸고 싶은 달만\n바꾸기',
    body: '12달 화면에서 마음에 안 드는 달만 눌러 다른 사진으로 바꿔요. 직접 고른 달은 그대로 둬요. 다시 추천해도 그 달은 바뀌지 않아요.',
  },
  {
    title: '인쇄용 PDF로\n받기',
    body: '미리보기에서 표지 제목, 기념일, 템플릿, 글꼴을 꾸미고 인쇄소에 맡길 PDF를 받아요.',
    price: 'B5 PDF는 무료, 벽걸이 A4 고화질은 ₩9,900 한 번',
  },
];

export function Intro({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = index === PAGES.length - 1;

  // 다음 버튼은 페이저도 같이 넘긴다. 점과 버튼만 바뀌고 화면이 그대로면 안 된다
  function next() {
    const to = Math.min(index + 1, PAGES.length - 1);
    scrollRef.current?.scrollTo({ x: to * width, animated: true });
    setIndex(to);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={onDone} hitSlop={12} disabled={last}>
          <Text style={[styles.skip, last && { opacity: 0 }]}>건너뛰기</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {PAGES.map((p) => (
          <View key={p.title} style={[styles.page, { width }]}>
            <Text style={styles.title}>{p.title}</Text>
            <Text style={styles.body}>{p.body}</Text>
            {p.price ? (
              <View style={styles.priceBox}>
                <Text style={styles.price}>{p.price}</Text>
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {PAGES.map((p, i) => (
            <View key={p.title} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
        <Button label={last ? '시작하기' : '다음'} onPress={last ? onDone : next} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { height: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 24 },
  skip: { fontSize: 15, color: colors.quiet },
  page: { paddingHorizontal: 24, justifyContent: 'center', gap: 16 },
  title: { fontSize: 30, fontWeight: '700', color: colors.ink, lineHeight: 38 },
  body: { fontSize: 17, lineHeight: 26, color: colors.quiet },
  priceBox: { marginTop: 12, borderRadius: 12, backgroundColor: colors.soft, padding: 16 },
  price: { fontSize: 16, fontWeight: '600', color: colors.ink, lineHeight: 23 },
  footer: { padding: 24, gap: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { backgroundColor: colors.accent, width: 18 },
});
