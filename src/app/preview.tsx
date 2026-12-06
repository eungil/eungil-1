import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore, { errorCode } from '@/modules/calendar-core';
import { Button, Chip, colors, Note, Row } from '@/src/components/ui';
import { koreanError } from '@/src/lib/errors';
import { PAGE_COUNT, pageLabel, renderPayload } from '@/src/lib/render';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

/**
 * 미리보기: Swift renderPreview로 그린 페이지를 넘겨 본다. PDF와 같은 레이아웃 코드다.
 * Pro가 아니면 저해상도 + 대각선 워터마크로 그린다(Gilbert 결정 12/6). 파일로 저장하지 않는다.
 */
export default function PreviewScreen() {
  const project = useProject((s) => s.project);
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [guides, setGuides] = useState(false);
  const [uris, setUris] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const payload = useMemo(() => renderPayload(project), [project]);
  const proStatus = usePro((s) => s.status);
  const watermark = proStatus !== 'pro';
  const requested = useRef(new Set<string>());

  const { page } = project;
  const fullW = page.widthMm + page.bleedMm * 2;
  const fullH = page.heightMm + page.bleedMm * 2;
  const pw = width - 48;
  const ph = (pw * fullH) / fullW;

  // 보고 있는 페이지와 양옆만 그린다. 프로젝트가 바뀌면(updatedAt) 다시 그린다
  const version = `${project.updatedAt}|${watermark ? 'free' : 'pro'}`;
  useEffect(() => {
    for (const i of [index, index + 1, index - 1]) {
      const key = `${version}|${i}`;
      if (i < 0 || i >= PAGE_COUNT || requested.current.has(key)) continue;
      requested.current.add(key);
      CalendarCore.renderPreview(payload, i, watermark)
        .then((uri) => setUris((u) => ({ ...u, [key]: uri })))
        .catch((e) => {
          requested.current.delete(key);
          if (errorCode(e) === 'CANCELLED') return;
          // 사진 파일을 못 읽으면 어느 달인지 함께 보여 준다
          setError(koreanError(e, '미리보기를 그리지 못했어요. 잠시 후 다시 시도해 주세요.'));
        });
    }
  }, [index, payload, version, watermark]);

  const b = page.bleedMm / fullW;
  const bh = page.bleedMm / fullH;
  const s = (page.bleedMm + page.safeMm) / fullW;
  const sh = (page.bleedMm + page.safeMm) / fullH;

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.soft }}>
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
                      { left: s * pw, right: s * pw, top: sh * ph, bottom: sh * ph, borderColor: '#1c7ed6', borderStyle: 'dashed' },
                    ]}
                  />
                </>
              ) : null}
            </View>
            <Text style={styles.pageLabel}>
              {pageLabel(item)} · {item + 1}/{PAGE_COUNT}
            </Text>
          </View>
        )}
      />
      <View style={styles.footer}>
        <Row>
          <Chip label="재단선·안전 영역" on={guides} onPress={() => setGuides((v) => !v)} />
        </Row>
        {guides ? (
          <Note>빨간 선에서 잘려요. 파란 점선 안쪽에 글자가 있어야 안전해요.</Note>
        ) : (
          <Note>화면보다 인쇄물이 조금 어둡게 나올 수 있어요.</Note>
        )}
        {watermark && proStatus === 'free' ? <Note>무료 미리보기라 흐리고 워터마크가 있어요. 워터마크 없는 PDF는 Pro에서 열려요.</Note> : null}
        {error ? <Note tone="error">{error}</Note> : null}
        <Button label="인쇄 파일 만들기" onPress={() => router.push('/export')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  guide: { position: 'absolute', borderWidth: 1 },
  pageLabel: { marginTop: 10, fontSize: 13, color: colors.quiet },
  footer: { padding: 24, gap: 10, backgroundColor: colors.bg },
});
