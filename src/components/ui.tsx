import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { PrintCheck } from '@/modules/calendar-core';

// 따뜻한 가족 앨범 방향 (목업 1장 토큰 그대로). 라이트 모드 고정(app.json userInterfaceStyle: light)
export const colors = {
  ink: '#2E2A24', // 본문 글자
  quiet: '#6E6358', // 보조 글자 (크림 위 5.1:1)
  line: '#D8CBB3', // 선, 테두리 (글자에 쓰지 않음)
  accent: '#3F5B4A', // 강조, 버튼 (흰 글자 대신 surface 글자 7.4:1)
  bg: '#F5EEDF', // 앱 배경, 크림 종이
  surface: '#FBF7EE', // 카드, 패널, 입력칸, 버튼 글자색
  soft: '#FBF7EE', // 카드 채움 (surface와 같은 값, 이전 이름 유지)
  warn: '#7A5200', // 경고 글자, 경고 표시 (노랑 바탕 금지)
  bad: '#A3261E', // 오류
  ok: '#3F5B4A', // 통과 표시 (강조와 같음)
  holiday: '#A8322A', // 공휴일 (달력 전용)
  sat: '#2F5E7E', // 토요일 (달력 전용)
  anniv: '#8C4A1E', // 사용자 기념일 (달력 전용)
  photo1: '#B8A387', // 사진 칸 자리 색 (목업 photo-new)
  photo2: '#A9B09A',
  photo3: '#C9AE93',
};

// 글꼴. 제목은 고운바탕, 본문과 숫자와 버튼은 Pretendard. app.json expo-font 번들의 PostScript 이름
export const font = {
  serif: 'GowunBatang-Regular',
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semi: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
};

export function Screen({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustsScrollIndicatorInsets
    >
      <Text style={styles.title}>{title}</Text>
      {lead ? <Text style={styles.lead}>{lead}</Text> : null}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[styles.buttonLabel, { color: primary ? colors.surface : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipLabel, on && { color: colors.surface }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Note({ children, tone = 'quiet' }: { children: ReactNode; tone?: 'quiet' | 'error' }) {
  return <Text style={[styles.note, tone === 'error' && { color: colors.bad }]}>{children}</Text>;
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct}%` }]} />
    </View>
  );
}

/** 해상도 검사 결과 색. ok면 테두리 없음 */
export function printColor(check?: PrintCheck | null): string | undefined {
  if (!check) return undefined;
  return check.level === 'bad' ? colors.bad : check.level === 'warn' ? colors.warn : undefined;
}

export function PrintBadge({ check }: { check?: PrintCheck | null }) {
  const c = printColor(check);
  if (!check || !c) return null;
  return (
    <View style={[styles.badge, { backgroundColor: c }]}>
      <Text style={styles.badgeText}>{check.dpi}dpi</Text>
    </View>
  );
}

/** 위아래로 숫자를 바꾸는 작은 조절기 */
export function Stepper({ value, onChange, format }: { value: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityLabel="이전" onPress={() => onChange(value - 1)} style={styles.stepBtn}>
        <Text style={styles.stepText}>‹</Text>
      </Pressable>
      <Text style={styles.stepValue}>{format ? format(value) : value}</Text>
      <Pressable accessibilityLabel="다음" onPress={() => onChange(value + 1)} style={styles.stepBtn}>
        <Text style={styles.stepText}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 24, paddingBottom: 48 },
  title: { fontFamily: font.serif, fontSize: 30, lineHeight: 37, color: colors.ink },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.quiet, marginTop: 8 },
  body: { marginTop: 24, gap: 12 },
  button: { borderRadius: 8, paddingVertical: 15, alignItems: 'center' },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  buttonLabel: { fontFamily: font.semi, fontSize: 16 },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: colors.surface },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipLabel: { fontFamily: font.regular, fontSize: 15, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  label: { fontFamily: font.semi, fontSize: 13, color: colors.quiet, marginTop: 12 },
  note: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.quiet },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.accent },
  badge: { position: 'absolute', top: 6, right: 6, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  badgeText: { fontFamily: font.bold, fontSize: 10, color: colors.surface },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.surface },
  stepBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  stepText: { fontFamily: font.regular, fontSize: 22, color: colors.ink },
  stepValue: { minWidth: 88, textAlign: 'center', fontFamily: font.semi, fontSize: 16, color: colors.ink },
});
