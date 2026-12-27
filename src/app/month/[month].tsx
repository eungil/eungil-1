import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import CalendarCore, { type Asset, type Crop, type PrintCheck } from '@/modules/calendar-core';
import { Thumb } from '@/src/components/Thumb';
import { CropEditor } from '@/src/components/CropEditor';
import { Button, Chip, colors, Label, Note, printColor, font } from '@/src/components/ui';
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

/**
 * 월 상세(또는 표지). 다음 달로 갈 때 replace로 같은 화면을 갈아 끼우는데, 달마다 상태(보기 달, 필터, 목록)를 새로 잡도록 key를 준다.
 */
export default function MonthScreen() {
  const { month } = useLocalSearchParams<{ month: string }>();
  return <MonthView key={month} />;
}

/**
 * 월 상세(또는 표지). 위에는 미리보기를 고정하고, 아래 목록만 스크롤한다.
 * 목록 맨 앞에는 추천 후보(표지는 열두 달 대표)를 올린다.
 */
function MonthView() {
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
  const { width, height } = useWindowDimensions();

  const slot = isCover ? null : project.months.find((x) => x.month === m);
  const current = isCover ? project.cover : slot!;
  const frame = photoFrameMm(page, project.template, isCover);
  // 미리보기 상한: 창 높이 700pt 미만(작은 화면)은 33%, 이상은 40%. 넘으면 높이에 맞춰 폭을 다시 잡는다(인쇄 비율 유지)
  const fw = Math.min(width - 48, 360);
  const previewCap = height < 700 ? 0.33 : 0.4;
  const fh = Math.min((fw * frame.h) / frame.w, height * previewCap);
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
  const badgeText = isCover ? '대표' : '추천';

  // 목록은 키(기간, 달, 주인공 필터)와 함께 저장한다. 키가 다르면 아직 로딩 중이다
  const listKey = `${project.photoRange.from}|${viewMonth}|${activeFilter}`;
  const [listing, setListing] = useState<{ key: string; assets: Asset[]; error: boolean } | null>(null);
  const loading = listing?.key !== listKey;
  // assets는 서버에서 받은 원본 목록이다. 페이지 계산(length % PAGE)은 이 길이로만 한다
  const assets = listing?.key === listKey ? listing.assets : [];
  const error = listing?.key === listKey && listing.error;

  // 추천 후보를 목록 맨 앞으로 올린다. 표지는 열두 달 대표라 어느 달을 보든 올리고,
  // 달은 그 달을 보고 있을 때만 올린다.
  // 후보가 로딩된 목록에 있으면 그 항목을 쓴다. 아직 없는 후보(첫 페이지 밖, 표지의 다른 달)는
  // '주인공 모두'와 '모든 사진'에서만 바로 올린다. 후보는 이미 주인공 기준으로 뽑힌 사진이라 이 두 필터는 어기지 않는다.
  // 특정 주인공 필터에서는 목록에 실제로 든 후보만 올라간다
  type PinItem = { id: string; thumbUri: string };
  const pinnable = isCover || viewMonth === m ? candidates : [];
  const broadFilter = activeFilter === 'subjects' || activeFilter === 'all';
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const pinned: PinItem[] = pinnable.flatMap((id): PinItem[] => {
    const hit = assetById.get(id);
    if (hit) return [{ id, thumbUri: hit.thumbUri }];
    return broadFilter ? [{ id, thumbUri: `ph://${id}` }] : [];
  });
  const pinnedIds = new Set(pinned.map((a) => a.id));
  const displayAssets: PinItem[] = [...pinned, ...assets.filter((a) => !pinnedIds.has(a.id))];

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
  // 다음 달: 표지는 1월로, 12월에는 다음 달이 없어 버튼을 숨긴다
  const nextMonth = isCover ? 1 : m < 12 ? m + 1 : null;

  function goNextMonth() {
    if (nextMonth === null) return;
    // 뒤로가기 기록이 쌓이지 않게 replace로 갈아 끼운다
    router.replace({ pathname: '/month/[month]', params: { month: String(nextMonth) } });
  }
  const emptyText =
    error
      ? '사진 목록을 불러오지 못했어요. 다시 열어 주세요.'
      : activeFilter === 'all'
        ? '사진이 없어요.'
        : activeFilter === 'subjects'
          ? "이 달에는 주인공이 나온 사진이 없어요. '모든 사진'에서 골라 주세요."
          : '이 주인공이 나온 사진이 없어요. 추천을 마친 뒤에 주인공별로 볼 수 있어요.';
  const showAllButton = !error && activeFilter === 'subjects' && !loading && assets.length === 0;

  // 고정 영역 안내: 흐림 경고가 있으면 그 문구, 없으면 조작 안내
  const warn = !!check && check.level !== 'ok';
  const guide = warn
    ? `${check.dpi}dpi. ${check.level === 'bad' ? '인쇄하면 많이 흐려요. 덜 확대하거나 다른 사진을 골라 주세요.' : '조금 흐릴 수 있어요.'}`
    : '두 손가락으로 확대해서 자를 곳을 정해요';
  const restoreVisible = !!slot && slot.locked && !!restorable;

  // 위에 고정되는 미리보기 영역. 목록은 이 아래에서만 스크롤한다
  const fixed = (
    <View style={styles.fixed}>
      {current.assetId ? (
        <View style={styles.previewWrap}>
          <CropEditor
            key={current.assetId}
            uri={`ph://${current.assetId}`}
            crop={current.crop}
            width={fwFit}
            height={fh}
            borderColor={printColor(check)}
            onChange={onCrop}
          />
        </View>
      ) : (
        <View style={[styles.emptyFrame, { width: fwFit, height: fh }]}>
          <Text style={{ color: colors.quiet }}>아래에서 사진을 골라 주세요</Text>
        </View>
      )}
      {current.assetId ? (
        <View style={styles.infoRow}>
          <View style={styles.infoText}>
            <Note tone={warn ? 'error' : 'quiet'}>{guide}</Note>
          </View>
          {restoreVisible ? (
            <Pressable
              accessibilityRole="button"
              onPress={restoreRecommended}
              hitSlop={4}
              style={styles.restoreBtn}
            >
              <Text style={styles.restoreText}>추천으로 되돌리기</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  // 스크롤 영역 맨 위: (메모 켜졌을 때) 메모, 주인공 칩, 달 칩, 로딩 문구
  const listHeader = (
    <View style={styles.listHeader}>
      {slot && MEMO_ENABLED ? (
        <View style={styles.padded}>
          <Label>메모 (폴라로이드 템플릿에 들어가요)</Label>
          <TextInput
            value={slot.memo}
            onChangeText={(memo) => updateMonth(m, { memo })}
            placeholder="예: 첫 바다 여행"
            maxLength={30}
            style={styles.input}
          />
        </View>
      ) : null}

      {subjectIds.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {Array.from({ length: 12 }, (_, i) => (
          <Chip
            key={i}
            label={`${photoMonthOf(project.photoRange.from, i + 1).month}월`}
            on={viewMonth === i + 1}
            onPress={() => setViewMonth(i + 1)}
          />
        ))}
      </ScrollView>
      {loading ? (
        <View style={styles.padded}>
          <Note>사진을 불러오는 중…</Note>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="열두 달로 돌아가기"
              onPress={() => router.back()}
              hitSlop={4}
              style={styles.headerBtn}
            >
              <Text style={styles.headerBtnText}>‹ 열두 달</Text>
            </Pressable>
          ),
          headerRight:
            nextMonth === null
              ? undefined
              : () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`다음 달, ${nextMonth}월로`}
                    onPress={goNextMonth}
                    hitSlop={4}
                    style={styles.headerBtn}
                  >
                    <Text style={styles.headerBtnText}>다음 달 ›</Text>
                  </Pressable>
                ),
        }}
      />
      <View style={styles.screen}>
        {fixed}
        <FlatList
          style={styles.list}
          data={displayAssets}
          numColumns={4}
          keyExtractor={(a) => a.id}
          ListHeaderComponent={listHeader}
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
          renderItem={({ item }) => {
            const recommended = pinnedIds.has(item.id);
            const why = recommended ? (reasons[item.id] ?? []).join(', ') : '';
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: item.id === current.assetId }}
                accessibilityLabel={recommended ? `${badgeText} 사진${why ? `, 추천 이유 ${why}` : ''}` : '사진'}
                style={styles.cell}
                onPress={() => choose(item.id)}
              >
                <Image source={{ uri: item.thumbUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                {recommended ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{badgeText}</Text>
                  </View>
                ) : null}
                {item.id === current.assetId ? <View style={styles.cellOn} /> : null}
              </Pressable>
            );
          }}
        />
      </View>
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
      <Text style={[styles.subjectLabel, on && { color: colors.surface }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 터치 영역 44pt 이상. 글자 크기와 색은 theme의 기존 값(accent)을 쓴다
  headerBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6 },
  headerBtnText: { fontSize: 16, fontFamily: font.semi, color: colors.accent },
  screen: { flex: 1, backgroundColor: colors.bg },
  // 고정 미리보기 영역. 아래쪽 옅은 그림자로 목록과 경계를 나눈다
  fixed: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 10,
    backgroundColor: colors.soft,
    zIndex: 1,
    elevation: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  previewWrap: { alignSelf: 'center' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoText: { flex: 1 },
  // 터치 영역 44pt 이상
  restoreBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 },
  restoreText: { fontSize: 15, fontFamily: font.semi, color: colors.accent },
  emptyFrame: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.quiet,
    borderRadius: 4,
  },
  list: { flex: 1, backgroundColor: colors.bg },
  listHeader: { paddingTop: 12, paddingBottom: 8, gap: 10 },
  padded: { paddingHorizontal: 24, gap: 6 },
  chipRow: { paddingHorizontal: 24, gap: 6, alignItems: 'center' },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 6, padding: 12, fontFamily: font.regular, fontSize: 15 },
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
  subjectLabel: { fontFamily: font.regular, fontSize: 14, color: colors.ink },
  cell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: colors.bg },
  // 고른 사진: accent 3px 테두리
  cellOn: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderColor: colors.accent },
  // 추천(또는 대표) 배지: 왼쪽 위, accent 배경 흰 글자
  badge: { position: 'absolute', top: 4, left: 4, backgroundColor: colors.accent, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontFamily: font.bold, color: colors.surface },
  emptyBox: { gap: 12, alignItems: 'center', marginTop: 20, paddingHorizontal: 24 },
  none: { textAlign: 'center', color: colors.quiet },
});
