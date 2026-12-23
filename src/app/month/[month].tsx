import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import CalendarCore, { type Asset, type Crop, type PrintCheck } from '@/modules/calendar-core';
import { Thumb } from '@/src/components/Thumb';
import { CropEditor } from '@/src/components/CropEditor';
import { Button, Chip, colors, Label, Note, printColor } from '@/src/components/ui';
import { printTarget } from '@/src/lib/defaults';
import { MEMO_ENABLED } from '@/src/lib/flags';
import { photoFrameMm, photoMonthOf, printSpecFor } from '@/src/lib/render';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';
import { useSubjects } from '@/src/store/subjects';

const PAGE = 120;

/** 사진 고르기 필터. 'subjects'는 주인공 모두, 'all'은 모든 사진, 나머지는 주인공 id다 */
type Filter = 'subjects' | 'all' | string;

/** listAssets 인자. 주인공 모두/모든 사진일 때는 subjectId 키를 넣지 않는다(네이티브 디코딩이 undefined를 거부할 수 있다, REV-1211-04) */
function filterQuery(f: Filter) {
  if (f === 'subjects') return { subjectOnly: true };
  if (f === 'all') return { subjectOnly: false };
  return { subjectOnly: false, subjectId: f };
}

/** 월 상세(또는 표지): 추천 후보 5장, 주인공별 사진, 그 달 전체 사진, 크롭, 메모 */
export default function MonthScreen() {
  const { month } = useLocalSearchParams<{ month: string }>();
  const isCover = month === 'cover';
  const m = isCover ? 0 : Number(month);
  const project = useProject((s) => s.project);
  const picks = useProject((s) => s.picks);
  const updateMonth = useProject((s) => s.updateMonth);
  const setCover = useProject((s) => s.setCover);
  const knownSubjects = useSubjects((s) => s.candidates);
  const isPro = usePro((s) => s.status) === 'pro';
  const page = printTarget(isPro);
  const { width } = useWindowDimensions();

  const slot = isCover ? null : project.months.find((x) => x.month === m);
  const current = isCover ? project.cover : slot!;
  const frame = photoFrameMm(page, project.template, isCover);
  const fw = Math.min(width - 48, 360);
  const fh = Math.min((fw * frame.h) / frame.w, 420);
  const fwFit = (fh * frame.w) / frame.h;

  const [filter, setFilter] = useState<Filter>('subjects');
  const [viewMonth, setViewMonth] = useState(isCover ? 1 : m);
  const [checked, setChecked] = useState<{ key: string; check: PrintCheck | null } | null>(null);

  // 주인공이 한 명도 없으면 칩 줄이 없으니 모든 사진으로 동작한다.
  // 고른 주인공을 빼서 목록에서 사라졌으면 주인공 모두로 돌아간다
  const subjectIds = project.subject.ids;
  const activeFilter: Filter =
    subjectIds.length === 0
      ? 'all'
      : filter === 'all' || filter === 'subjects' || subjectIds.includes(filter)
        ? filter
        : 'subjects';

  // 후보: 표지는 열두 달 대표, 달은 그 달 추천 5장
  const candidates = isCover
    ? project.months.map((x) => x.assetId).filter((id): id is string => !!id)
    : (picks[m] ?? []).map((p) => p.assetId);
  const reasons = isCover ? {} : Object.fromEntries((picks[m] ?? []).map((p) => [p.assetId, p.reasons]));

  // 목록은 키(기간, 달, 주인공 필터)와 함께 저장한다. 키가 다르면 아직 로딩 중이다
  const listKey = `${project.photoRange.from}|${viewMonth}|${activeFilter}`;
  const [listing, setListing] = useState<{ key: string; assets: Asset[]; error: boolean } | null>(null);
  const loading = listing?.key !== listKey;
  const assets = listing?.key === listKey ? listing.assets : [];
  const error = listing?.key === listKey && listing.error;

  useEffect(() => {
    let alive = true;
    const { year, month: mm } = photoMonthOf(project.photoRange.from, viewMonth);
    CalendarCore.listAssets({ year, month: mm, offset: 0, limit: PAGE, ...filterQuery(activeFilter) })
      .then((list) => alive && setListing({ key: listKey, assets: list, error: false }))
      .catch(() => alive && setListing({ key: listKey, assets: [], error: true }));
    return () => {
      alive = false;
    };
  }, [listKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 크롭이 바뀔 때마다 해상도 검사 → 테두리 색. 받을 판형 기준이다
  const checkKey = `${current.assetId}|${current.crop.join(',')}|${page.preset}|${project.template}`;
  const check = checked?.key === checkKey ? checked.check : null;
  useEffect(() => {
    if (!current.assetId) return;
    let alive = true;
    CalendarCore.checkPrint(current.assetId, current.crop, printSpecFor(page, project.template, isCover))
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

  // 다른 달이 이미 쓰는 사진은 피한다(grid의 앞뒤 달 가져오기와 같은 기준). 남은 추천이 없으면 버튼을 숨긴다
  const usedElsewhere = new Set(project.months.filter((x) => x.month !== m && x.assetId).map((x) => x.assetId));
  const restorable = (picks[m] ?? []).find((p) => !usedElsewhere.has(p.assetId));

  /** 직접 고른 사진을 버리고 다른 달이 안 쓰는 추천 1순위로 돌아간다. 다시 추천 때 바뀌는 달이 된다 */
  function restoreRecommended() {
    if (!restorable) return;
    updateMonth(m, { assetId: restorable.assetId, crop: [0, 0, 1, 1], locked: false });
  }

  function onCrop(crop: Crop) {
    if (isCover) setCover({ crop });
    else updateMonth(m, { crop, locked: true });
  }

  const title = isCover ? '표지' : `${m}월`;
  const emptyText =
    error
      ? '사진 목록을 불러오지 못했어요. 다시 열어 주세요.'
      : activeFilter === 'all'
        ? '사진이 없어요.'
        : activeFilter === 'subjects'
          ? "이 달에는 주인공이 나온 사진이 없어요. '모든 사진'에서 골라 주세요."
          : '이 주인공이 나온 사진이 없어요. 추천을 마친 뒤에 주인공별로 볼 수 있어요.';
  const showAllButton = !error && activeFilter === 'subjects' && !loading && assets.length === 0;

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
          {check.dpi}dpi. {check.level === 'bad' ? '인쇄하면 많이 흐려요. 덜 확대하거나 다른 사진을 골라 주세요.' : '조금 흐릴 수 있어요.'}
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
          {slot.locked && restorable ? (
            <Button label="추천 사진으로 되돌리기" kind="secondary" onPress={restoreRecommended} />
          ) : null}
        </>
      ) : null}

      {subjectIds.length > 0 ? (
        <>
          <Label>사진 고르기</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
            <Chip label="주인공 모두" on={activeFilter === 'subjects'} onPress={() => setFilter('subjects')} />
            {subjectIds.map((id, i) => {
              // 저장된 주인공 정보를 먼저 쓴다. 앱을 다시 켜서 후보 목록이 비어 있어도 얼굴이 보인다
              const info = project.subject.info[id] ?? knownSubjects.find((c) => c.id === id);
              const label = info?.kind === 'pet' ? `반려동물 ${i + 1}` : `주인공 ${i + 1}`;
              return (
                <SubjectChip
                  key={id}
                  label={label}
                  thumbUri={info?.thumbUri}
                  on={activeFilter === id}
                  onPress={() => setFilter(id)}
                />
              );
            })}
            <Chip label="모든 사진" on={activeFilter === 'all'} onPress={() => setFilter('all')} />
          </ScrollView>
        </>
      ) : null}

      <Label>달별로 보기</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {Array.from({ length: 12 }, (_, i) => (
          <Chip
            key={i}
            label={`${photoMonthOf(project.photoRange.from, i + 1).month}월`}
            on={viewMonth === i + 1}
            onPress={() => setViewMonth(i + 1)}
          />
        ))}
      </ScrollView>
      {loading ? <Note>사진을 불러오는 중…</Note> : null}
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
        ListEmptyComponent={
          loading ? undefined : (
            <View style={styles.emptyBox}>
              <Text style={styles.none}>{emptyText}</Text>
              {showAllButton ? <Button label="모든 사진 보기" kind="secondary" onPress={() => setFilter('all')} /> : null}
            </View>
          )
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (assets.length === 0 || assets.length % PAGE !== 0) return;
          const { year, month: mm } = photoMonthOf(project.photoRange.from, viewMonth);
          CalendarCore.listAssets({ year, month: mm, offset: assets.length, limit: PAGE, ...filterQuery(activeFilter) })
            .then((more) =>
              setListing((prev) =>
                prev && prev.key === listKey
                  ? { ...prev, assets: [...prev.assets, ...more.filter((x) => !prev.assets.some((y) => y.id === x.id))] }
                  : prev,
              ),
            )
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

/** 주인공 칩: 얼굴 썸네일이 있으면 앞에 붙인다. 목록이 비어 있을 때(앱을 다시 켠 뒤)는 글자만 보인다 */
function SubjectChip({ label, thumbUri, on, onPress }: { label: string; thumbUri?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.subjectChip, on && styles.subjectChipOn]}
    >
      {thumbUri ? <Thumb uri={thumbUri} style={styles.subjectThumb} round /> : null}
      <Text style={[styles.subjectLabel, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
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
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 14,
  },
  subjectChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  subjectThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.soft },
  subjectLabel: { fontSize: 14, color: colors.ink },
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: '#fff' },
  cellOn: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderColor: colors.accent },
  emptyBox: { gap: 12, alignItems: 'center', marginTop: 20, paddingHorizontal: 24 },
  none: { textAlign: 'center', color: colors.quiet },
});
