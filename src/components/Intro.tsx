import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StepBar } from '@/src/components/Flow';
import { Button, Chip, colors, font } from '@/src/components/ui';
import { PAGE_COUNT } from '@/src/lib/render';
import { A4_PRICE_FALLBACK, usePro } from '@/src/store/pro';

/**
 * 사용 안내 4장 (목업 hanhae 온보딩 index.html 1번과 같은 문구와 구성).
 * 장마다 실제 화면을 작게 옮긴 조각을 보여 준다. 조각의 색과 글자 값은 ui.tsx colors와 각 화면 StyleSheet 값을 따른다.
 */
const PAGES = [
  {
    kind: 'grid',
    title: '작년 사진에서\n달마다 한 장',
    body: '사진첩에서 작년 사진을 달마다 한 장씩 골라 드려요.',
  },
  {
    kind: 'subject',
    title: '주인공을 고르면\n그 사람부터 골라요',
    body: '주인공을 고르면 그 사람이 나온 사진을 먼저 골라요.',
  },
  {
    kind: 'month',
    title: '바꾸고 싶은 달만\n바꾸기',
    body: '12달 화면에서 마음에 안 드는 달만 눌러 다른 사진으로 바꿔요. 직접 고른 달은 그대로 둬요. 다시 추천해도 그 달은 바뀌지 않아요.',
  },
  {
    kind: 'export',
    title: '꾸미고 확인한 뒤\nPDF로 받아요',
    body: '꾸미기에서 표지 제목, 기념일, 템플릿을 고르고, 미리보기로 확인한 뒤 인쇄용 PDF를 받아요.',
  },
] as const;

type Kind = (typeof PAGES)[number]['kind'];

/** 조각을 그리는 원래 화면 폭(아이폰 393pt)과 높이 */
const FRAME_W = 393;
const FRAME_H = 700;
/** 너무 크게 키우지 않는다. 큰 폰에서도 조각이 본문보다 커 보이지 않게 */
const SCALE_MAX = 0.85;
/** 좁은 창(iPhone SE 667pt)에서 제목, 설명, 버튼이 잘리지 않도록 조각 창 높이는 남는 만큼만 */
const WINDOW_MIN = 200;
const WINDOW_MAX = 340;

export function Intro({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const a4Price = usePro((s) => s.price) ?? A4_PRICE_FALLBACK;
  const [index, setIndex] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const last = index === PAGES.length - 1;
  // 좌우 여백 24씩을 뺀 폭과, 제목과 설명과 버튼이 차지하고 남은 높이
  const winW = width - 48;
  const winH = Math.min(WINDOW_MAX, Math.max(WINDOW_MIN, height - 460));

  // 다음 버튼은 페이저도 같이 넘긴다. 점과 버튼만 바뀌고 화면이 그대로면 안 된다
  function next() {
    const to = Math.min(index + 1, PAGES.length - 1);
    scrollRef.current?.scrollTo({ x: to * width, animated: true });
    setIndex(to);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        {last ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="사용 안내 건너뛰기" onPress={onDone} hitSlop={12} style={styles.skipHit}>
            <Text style={styles.skip}>건너뛰기</Text>
          </Pressable>
        )}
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
          <ScrollView
            key={p.kind}
            style={{ width }}
            contentContainerStyle={styles.page}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>{p.title}</Text>
            <Text style={styles.body}>{p.body}</Text>
            <Window width={winW} height={winH}>
              <Preview kind={p.kind} a4Price={a4Price} />
            </Window>
          </ScrollView>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View
          accessible
          accessibilityLabel={`${PAGES.length}장 중 ${index + 1}장`}
          style={styles.dots}
        >
          {PAGES.map((p, i) => (
            <View key={p.kind} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
        <Button label={last ? '시작하기' : '다음'} onPress={last ? onDone : next} />
        {last ? <Text style={styles.foot}>B5 PDF는 무료, 벽걸이 A4 고화질은 {a4Price} 한 번</Text> : null}
      </View>
    </SafeAreaView>
  );
}

/** 실제 화면 조각을 담는 창. 창 안의 조각은 손으로 누를 수 없고 화면 읽기에서도 빠진다 */
function Window({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const s = Math.min(SCALE_MAX, width / FRAME_W);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.win, { width, height }]}
    >
      {/* 가운데 기준으로 줄이므로 위 가운데가 창의 위 가운데에 오게 옮긴다 */}
      <View
        style={{
          position: 'absolute',
          left: width / 2 - FRAME_W / 2,
          top: (FRAME_H / 2) * (s - 1),
          width: FRAME_W,
          height: FRAME_H,
          backgroundColor: colors.bg,
          transform: [{ scale: s }],
        }}
      >
        {children}
      </View>
    </View>
  );
}

function Preview({ kind, a4Price }: { kind: Kind; a4Price: string }) {
  if (kind === 'grid') return <GridFrag />;
  if (kind === 'subject') return <SubjectFrag />;
  if (kind === 'month') return <MonthFrag />;
  return <ExportFrag a4Price={a4Price} />;
}

/** 원래 화면의 위쪽 막대 (화면 이름 한 줄). 양옆은 비거나 글자 하나 */
function Nav({ left, center, right }: { left?: string; center: string; right?: string }) {
  return (
    <View style={styles.nav}>
      <Text style={styles.navSide}>{left ?? ''}</Text>
      <Text style={styles.navTitle}>{center}</Text>
      <Text style={styles.navSide}>{right ?? ''}</Text>
    </View>
  );
}

/** 1장: grid.tsx (제목 26/700, 설명 16/23, 표지 120pt, 카드 3/4 폭 31.5% 간격 8) */
function GridFrag() {
  return (
    <>
      <Nav center="12개월" />
      <View style={styles.fpad}>
        <Text style={styles.h26}>달마다 한 장</Text>
        <Text style={styles.lead}>달을 눌러 사진을 바꾸거나 자를 수 있어요.</Text>
        <Text style={styles.linkAccent}>기간, 주인공 바꾸기</Text>
        <View style={styles.cover}>
          <Text style={styles.coverText}>표지</Text>
        </View>
        <View style={styles.cells}>
          <MonthCell month="1월" sub="12월 사진" />
          <MonthCell month="2월" />
          <View style={[styles.cell, styles.cellEmpty]} />
        </View>
        <Text style={styles.borrowHint}>앞뒤 달에서 가져오기</Text>
      </View>
    </>
  );
}

function MonthCell({ month, sub }: { month: string; sub?: string }) {
  return (
    <View style={[styles.cell, styles.cellPhoto]}>
      <View style={styles.cellLabel}>
        <Text style={styles.cellMonth}>{month}</Text>
        {sub ? <Text style={styles.cellSub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

/** 2장: subject.tsx (단계 막대 5pt, 선택 카드 48% 둥글기 16 테두리 3, 얼굴 116, 체크 30) */
function SubjectFrag() {
  return (
    <>
      <StepBar step={2} />
      <View style={[styles.fpad, { marginTop: 12 }]}>
        <Text style={styles.h26}>달력에 나올 사람을 눌러 주세요</Text>
        <Text style={styles.lead}>반려동물도 돼요. 5명까지 고를 수 있어요.</Text>
        <Text style={styles.count}>2/5명 골랐어요</Text>
        <View style={styles.people}>
          <PersonCard on count={12} />
          <PersonCard count={7} />
        </View>
      </View>
    </>
  );
}

function PersonCard({ on = false, count }: { on?: boolean; count: number }) {
  return (
    <View style={[styles.person, on && styles.personOn]}>
      <View style={styles.face}>
        {on ? (
          <View style={styles.check}>
            <Text style={styles.checkText}>✓</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.personCaption}>사람, 사진 {count}장</Text>
    </View>
  );
}

/** 3장: month/[month].tsx (고정 영역 패딩 16/24/12 간격 10, 칩 15pt, 4열 칸, 추천 배지 10/700) */
function MonthFrag() {
  return (
    <>
      <Nav left="‹ 열두 달" center="3월" right="다음 달 ›" />
      <View style={styles.fixed}>
        <View style={styles.previewBox} />
        <View style={styles.recommendRow}>
          <Text style={styles.recommendText}>추천 사진이에요</Text>
          <Text style={styles.linkAccent}>추천으로 되돌리기</Text>
        </View>
      </View>
      <View style={styles.chipRow}>
        <Chip label="주인공 모두" on onPress={noop} />
        <Chip label="모든 사진" on={false} onPress={noop} />
      </View>
      <View style={[styles.chipRow, { paddingTop: 8 }]}>
        <Chip label="3월" on onPress={noop} />
        <Chip label="4월" on={false} onPress={noop} />
        <Chip label="5월" on={false} onPress={noop} />
      </View>
      <View style={styles.grid4}>
        <View style={styles.gridCell} />
        <View style={styles.gridCell}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>추천</Text>
          </View>
          <View style={styles.pickedBorder} />
        </View>
        <View style={styles.gridCell} />
        <View style={styles.gridCell} />
      </View>
    </>
  );
}

const noop = () => {};

/** 4장: export.tsx (확인 상자 soft 패딩 14 둥글기 12 간격 8, 점 10pt, 본문 14/20, 버튼 16/600) */
function ExportFrag({ a4Price }: { a4Price: string }) {
  return (
    <>
      <Nav center="인쇄 파일" />
      <View style={styles.fpad}>
        <View style={styles.steps}>
          <View style={styles.stepDone} />
          <View style={styles.stepDone} />
          <View style={styles.stepDone} />
        </View>
        <View style={styles.stepLabels}>
          <Text style={styles.stepLabel}>꾸미기</Text>
          <Text style={styles.stepLabel}>미리보기</Text>
          <Text style={[styles.stepLabel, styles.stepLabelOn]}>PDF 받기</Text>
        </View>
        <Text style={[styles.h26, { marginTop: 14 }]}>인쇄 파일</Text>
        <Text style={styles.sectionLabel}>받을 판형</Text>
        <Text style={styles.spec}>벽걸이 A4 210x297mm, 재단 여백 사방 2mm, 300dpi CMYK PDF, {PAGE_COUNT}쪽</Text>
        <Text style={styles.sectionLabel}>인쇄 전 확인</Text>
        <View style={styles.checkBox}>
          <View style={styles.checkRow}>
            <View style={[styles.dotOk, { backgroundColor: colors.ok }]} />
            <Text style={styles.checkLine}>12장 모두 사진이 있어요</Text>
          </View>
          <View style={styles.checkRow}>
            <View style={[styles.dotOk, { backgroundColor: colors.warn }]} />
            <Text style={styles.checkLine}>CMYK로 바꿔 넣어 화면과 색이 조금 다를 수 있어요. 인쇄소 교정지로 확인하세요</Text>
          </View>
        </View>
        <View style={styles.payRow}>
          <View style={styles.payPrimary}>
            <Text style={styles.payPrimaryText}>B5로 무료 받기</Text>
          </View>
          <View style={styles.paySecondary}>
            <Text style={styles.paySecondaryText}>{a4Price}로 벽걸이 A4 받기</Text>
          </View>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  top: { height: 44, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 24 },
  skipHit: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  skip: { fontFamily: font.regular, fontSize: 15, color: colors.quiet },
  page: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center', gap: 16 },
  title: { fontSize: 30, fontFamily: font.serif, color: colors.ink, lineHeight: 38 },
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 26, color: colors.quiet },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, gap: 16 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { backgroundColor: colors.accent, width: 18 },
  foot: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: colors.quiet, textAlign: 'center' },

  // 조각 창과 원래 화면 값
  win: { alignSelf: 'center', overflow: 'hidden', borderWidth: 1, borderColor: colors.line, borderRadius: 6, backgroundColor: colors.bg },
  nav: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  navTitle: { fontSize: 17, fontFamily: font.semi, color: colors.ink },
  navSide: { fontSize: 16, fontFamily: font.semi, color: colors.accent },
  fpad: { paddingHorizontal: 24, marginTop: 24 },
  h26: { fontSize: 26, fontFamily: font.serif, color: colors.ink },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.quiet, marginTop: 8 },
  linkAccent: { fontSize: 14, fontFamily: font.semi, color: colors.accent, marginTop: 12 },
  cover: {
    marginTop: 24,
    height: 120,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.line,
    justifyContent: 'flex-end',
    padding: 10,
  },
  coverText: { fontSize: 15, fontFamily: font.serif, color: colors.ink, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  cell: { width: '31.5%', aspectRatio: 3 / 4, borderRadius: 2, overflow: 'hidden' },
  cellPhoto: { backgroundColor: colors.line, justifyContent: 'flex-end' },
  cellEmpty: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.quiet },
  cellLabel: { backgroundColor: 'rgba(251,247,238,0.94)', padding: 6 },
  cellMonth: { fontSize: 13, fontFamily: font.semi, color: colors.ink },
  cellSub: { fontFamily: font.regular, fontSize: 10, color: colors.quiet },
  borrowHint: { marginTop: 4, fontFamily: font.regular, fontSize: 11, color: colors.accent, textAlign: 'center' },

  count: { fontSize: 14, fontFamily: font.semi, color: colors.quiet, marginTop: 12 },
  people: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, columnGap: 12, marginTop: 12 },
  person: { width: '48%', alignItems: 'center', borderRadius: 6, borderWidth: 3, borderColor: 'transparent', paddingVertical: 10 },
  personOn: { borderColor: colors.accent, backgroundColor: colors.soft },
  face: { width: 116, height: 116, borderRadius: 58, backgroundColor: colors.line },
  check: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { fontSize: 15, fontFamily: font.bold, color: colors.surface },
  personCaption: { fontFamily: font.regular, fontSize: 13, color: colors.quiet, marginTop: 6 },

  fixed: { backgroundColor: colors.soft, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12, gap: 10, marginTop: 0 },
  previewBox: { width: 240, height: 180, alignSelf: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.quiet, borderRadius: 4, backgroundColor: colors.line },
  recommendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recommendText: { fontFamily: font.regular, fontSize: 14, color: colors.quiet },
  chipRow: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 24, paddingTop: 10 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  gridCell: { width: '25%', aspectRatio: 1, borderWidth: 1, borderColor: colors.bg, backgroundColor: colors.line },
  badge: { position: 'absolute', top: 4, left: 4, backgroundColor: colors.accent, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontFamily: font.bold, color: colors.surface },
  pickedBorder: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: colors.accent },

  steps: { flexDirection: 'row', gap: 4 },
  stepDone: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.accent },
  stepLabels: { flexDirection: 'row', paddingTop: 6 },
  stepLabel: { flex: 1, fontFamily: font.regular, fontSize: 12, color: colors.quiet, textAlign: 'center' },
  stepLabelOn: { color: colors.ink, fontFamily: font.bold },
  sectionLabel: { fontSize: 13, fontFamily: font.semi, color: colors.quiet, marginTop: 12 },
  spec: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 4 },
  checkBox: { padding: 14, borderRadius: 6, backgroundColor: colors.soft, gap: 8, marginTop: 4 },
  checkRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dotOk: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  checkLine: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  payRow: { marginTop: 14, gap: 12 },
  payPrimary: { borderRadius: 8, paddingVertical: 15, alignItems: 'center', backgroundColor: colors.accent },
  payPrimaryText: { fontSize: 16, fontFamily: font.semi, color: colors.surface },
  paySecondary: { borderRadius: 8, paddingVertical: 15, alignItems: 'center', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  paySecondaryText: { fontSize: 16, fontFamily: font.semi, color: colors.ink },
});
