import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import CalendarCore, { type Asset, type Crop, type PrintCheck } from '@/modules/calendar-core';
import { CropEditor } from '@/src/components/CropEditor';
import { Chip, colors, Label, Note, printColor, Row } from '@/src/components/ui';
import { MEMO_ENABLED } from '@/src/lib/flags';
import { photoFrameMm, photoMonthOf, printSpecFor } from '@/src/lib/render';
import { useProject } from '@/src/store/project';

const PAGE = 120;

/** 월 상세(또는 표지): 추천 후보 5장, 그 달 전체 사진, 크롭, 메모 */
export default function MonthScreen() {
  const { month } = useLocalSearchParams<{ month: string }>();
  const isCover = month === 'cover';
  const m = isCover ? 0 : Number(month);
  const project = useProject((s) => s.project);
  const picks = useProject((s) => s.picks);
  const updateMonth = useProject((s) => s.updateMonth);
  const setCover = useProject((s) => s.setCover);
  const { width } = useWindowDimensions();

  const slot = isCover ? null : project.months.find((x) => x.month === m);
  const current = isCover ? project.cover : slot!;
  const frame = photoFrameMm(project.page, project.template, isCover);
  const fw = Math.min(width - 48, 360);
  const fh = Math.min((fw * frame.h) / frame.w, 420);
  const fwFit = (fh * frame.w) / frame.h;

  const [assets, setAssets] = useState<Asset[]>([]);
  const [subjectOnly, setSubjectOnly] = useState(false);
  const [viewMonth, setViewMonth] = useState(isCover ? 1 : m);
  const [checked, setChecked] = useState<{ key: string; check: PrintCheck | null } | null>(null);

  // 후보: 표지는 열두 달 대표, 달은 그 달 추천 5장
  const candidates = isCover
    ? project.months.map((x) => x.assetId).filter((id): id is string => !!id)
    : (picks[m] ?? []).map((p) => p.assetId);
  const reasons = isCover ? {} : Object.fromEntries((picks[m] ?? []).map((p) => [p.assetId, p.reasons]));

  useEffect(() => {
    const { year, month: mm } = photoMonthOf(project.photoRange.from, viewMonth);
    CalendarCore.listAssets({ year, month: mm, subjectOnly, offset: 0, limit: PAGE })
      .then(setAssets)
      .catch(() => setAssets([]));
  }, [project.photoRange.from, viewMonth, subjectOnly]);

  // 크롭이 바뀔 때마다 해상도 검사 → 테두리 색
  const checkKey = `${current.assetId}|${current.crop.join(',')}|${project.page.preset}|${project.template}`;
  const check = checked?.key === checkKey ? checked.check : null;
  useEffect(() => {
    if (!current.assetId) return;
    let alive = true;
    CalendarCore.checkPrint(current.assetId, current.crop, printSpecFor(project.page, project.template, isCover))
      .then((r) => alive && setChecked({ key: checkKey, check: r }))
      .catch(() => alive && setChecked({ key: checkKey, check: null }));
    return () => {
      alive = false;
    };
  }, [checkKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(assetId: string) {
    const crop: Crop = [0, 0, 1, 1];
    if (isCover) setCover({ assetId, crop });
    else updateMonth(m, { assetId, crop, locked: true });
  }

  function onCrop(crop: Crop) {
    if (isCover) setCover({ crop });
    else updateMonth(m, { crop, locked: true });
  }

  const title = isCover ? '표지' : `${m}월`;
  const header = (
    <View style={styles.header}>
      {current.assetId ? (
        <CropEditor
          key={current.assetId}
          uri={`ph://${current.assetId}`}
          crop={current.crop}
          width={fwFit}
          height={fh}
          borderColor={printColor(check)}
          onChange={onCrop}
        />
      ) : (
        <View style={[styles.emptyFrame, { width: fwFit, height: fh }]}>
          <Text style={{ color: colors.quiet }}>아래에서 사진을 골라 주세요</Text>
        </View>
      )}
      {check && check.level !== 'ok' ? (
        <Note tone="error">
          {check.dpi}dpi · {check.level === 'bad' ? '인쇄하면 많이 흐려요. 덜 확대하거나 다른 사진을 골라 주세요.' : '조금 흐릴 수 있어요.'}
        </Note>
      ) : current.assetId ? (
        <Note>두 손가락으로 확대하고 끌어서 자를 곳을 정해요.</Note>
      ) : null}

      {candidates.length > 0 ? (
        <>
          <Label>{isCover ? '열두 달 사진에서 고르기' : '추천 후보'}</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {candidates.map((id) => (
              <Pressable key={id} onPress={() => choose(id)} style={[styles.cand, id === current.assetId && styles.candOn]}>
                <Image source={{ uri: `ph://${id}` }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {reasons[id]?.[0] ? <Text style={styles.reason}>{reasons[id][0]}</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}

      {slot ? (
        <>
          {MEMO_ENABLED ? (
            <>
              <Label>메모 (폴라로이드 템플릿에 들어가요)</Label>
              <TextInput
                value={slot.memo}
                onChangeText={(memo) => updateMonth(m, { memo })}
                placeholder="예: 첫 바다 여행"
                maxLength={30}
                style={styles.input}
              />
            </>
          ) : null}
          <Row>
            <Chip
              label={slot.locked ? '🔒 잠김 · 다시 추천에서 제외' : '잠그기'}
              on={slot.locked}
              onPress={() => updateMonth(m, { locked: !slot.locked })}
            />
          </Row>
        </>
      ) : null}

      <Label>전체 보기</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Chip label="주인공만" on={subjectOnly} onPress={() => setSubjectOnly((v) => !v)} />
        {Array.from({ length: 12 }, (_, i) => (
          <Chip
            key={i}
            label={`${photoMonthOf(project.photoRange.from, i + 1).month}월`}
            on={viewMonth === i + 1}
            onPress={() => setViewMonth(i + 1)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FlatList
        style={{ backgroundColor: colors.bg }}
        data={assets}
        numColumns={4}
        keyExtractor={(a) => a.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={styles.none}>사진이 없어요.</Text>}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (assets.length === 0 || assets.length % PAGE !== 0) return;
          const { year, month: mm } = photoMonthOf(project.photoRange.from, viewMonth);
          CalendarCore.listAssets({ year, month: mm, subjectOnly, offset: assets.length, limit: PAGE })
            .then((more) => setAssets((a) => [...a, ...more.filter((x) => !a.some((y) => y.id === x.id))]))
            .catch(() => {});
        }}
        renderItem={({ item }) => (
          <Pressable style={styles.cell} onPress={() => choose(item.id)}>
            <Image source={{ uri: item.thumbUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            {item.id === current.assetId ? <View style={styles.cellOn} /> : null}
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { padding: 24, gap: 10 },
  emptyFrame: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.quiet,
    borderRadius: 4,
  },
  cand: { width: 84, height: 112, borderRadius: 8, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', justifyContent: 'flex-end' },
  candOn: { borderColor: colors.accent },
  reason: { fontSize: 10, color: '#fff', backgroundColor: '#0007', paddingHorizontal: 4, paddingVertical: 2 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 15 },
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: '#fff' },
  cellOn: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderColor: colors.accent },
  none: { textAlign: 'center', color: colors.quiet, marginTop: 20 },
});
