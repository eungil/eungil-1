import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore, { errorCode } from '@/modules/calendar-core';
import { Button, Chip, colors, Note, Row, font } from '@/src/components/ui';
import { koreanError } from '@/src/lib/errors';
import { printTarget } from '@/src/lib/defaults';
import { PAGE_COUNT, pageLabel, renderPayload } from '@/src/lib/render';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

/**
 * 미리보기: Swift renderPreview로 그린 페이지를 넘겨 본다. PDF와 같은 레이아웃 코드다.
 * 이 사용자가 받을 판형으로 그린다(무료 B5, Pro 벽걸이 A4). 워터마크는 없다. 파일로 저장하지 않는다.
 */
export default function PreviewScreen() {
  const project = useProject((s) => s.project);
  const isPro = usePro((s) => s.status) === 'pro';
  const page = printTarget(isPro);
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [guides, setGuides] = useState(false);
  const [uris, setUris] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const payload = useMemo(() => renderPayload({ ...project, page }), [project, page]);
  const requested = useRef(new Set<string>());

  const fullW = page.widthMm + page.bleedMm * 2;
  const fullH = page.heightMm + page.bleedMm * 2;
  const pw = width - 48;
  const ph = (pw * fullH) / fullW;

  // 보고 있는 페이지와 양옆만 그린다. 프로젝트가 바뀌면(updatedAt) 다시 그린다
  const version = `${project.updatedAt}|${page.preset}`;
  useEffect(() => {
    for (const i of [index, index + 1, index - 1]) {
      const key = `${version}|${i}`;
      if (i < 0 || i >= PAGE_COUNT || requested.current.has(key)) continue;
      requested.current.add(key);
      CalendarCore.renderPreview(payload, i)
        .then((uri) => setUris((u) => ({ ...u, [key]: uri })))
        .catch((e) => {
          requested.current.delete(key);
          if (errorCode(e) === 'CANCELLED') return;
          // 사진 파일을 못 읽으면 어느 달인지 함께 보여 준다
          setError(koreanError(e, '미리보기를 그리지 못했어요. 잠시 후 다시 시도해 주세요.'));
        });
    }
  }, [index, payload, version]);

  const b = page.bleedMm / fullW;
  const bh = page.bleedMm / fullH;
  const s = (page.bleedMm + page.safeMm) / fullW;
  const sh = (page.bleedMm + page.safeMm) / fullH;

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        horizontal
        pagingEnabled
        data={Array.from({ length: PAGE_COUNT }, (_, i) => i)}
        keyExtractor={(i) => String(i)}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, alignItems: 'center', paddingTop: 20 }}>
            <View style={[styles.page, { width: pw, height: ph }]}>
              {uris[`${version}|${item}`] ? (
                <Image source={{ uri: uris[`${version}|${item}`] }} style={StyleSheet.absoluteFill} contentFit="fill" />
              ) : (
                <ActivityIndicator style={{ flex: 1 }} />
              )}
              {guides ? (
                <>
                  <View
                    pointerEvents="none"
                    style={[styles.guide, { left: b * pw, right: b * pw, top: bh * ph, bottom: bh * ph, borderColor: colors.bad }]}
                  />
                  <View
                    pointerEvents="none"
                    style={[
                      styles.guide,
                      { left: s * pw, right: s * pw, top: sh * ph, bottom: sh * ph, borderColor: colors.accent, borderStyle: 'dashed' },
                    ]}
                  />
                </>
              ) : null}
            </View>
            <Text style={styles.pageLabel}>
              {pageLabel(item)}, {item + 1}/{PAGE_COUNT}
            </Text>
          </View>
        )}
      />
      <View style={styles.footer}>
        <Row>
          <Chip label="재단선, 안전 영역" on={guides} onPress={() => setGuides((v) => !v)} />
        </Row>
        {guides ? (
          <Note>빨간 선에서 잘려요. 파란 점선 안쪽에 글자가 있어야 안전해요.</Note>
        ) : (
          <Note>화면보다 인쇄물이 조금 어둡게 나올 수 있어요.</Note>
        )}
        {error ? <Note tone="error">{error}</Note> : null}
        <Button label="꾸미기로 돌아가기" kind="secondary" onPress={() => router.back()} />
        <Button label="인쇄 파일 만들기" onPress={() => router.push('/export')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  guide: { position: 'absolute', borderWidth: 1 },
  pageLabel: { marginTop: 10, fontFamily: font.regular, fontSize: 13, color: colors.quiet },
  footer: { padding: 24, gap: 10, backgroundColor: colors.bg },
});
