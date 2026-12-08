import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { PrintCheck } from '@/modules/calendar-core';

export const colors = {
  ink: '#1c1c1e',
  quiet: '#6b6b70',
  line: '#e5e5ea',
  accent: '#d9480f',
  bg: '#ffffff',
  soft: '#f5f5f7',
  warn: '#f2b705',
  bad: '#e03131',
  ok: '#2f9e44',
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
      <Text style={[styles.buttonLabel, { color: primary ? '#fff' : colors.ink }]}>{label}</Text>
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
      <Text style={[styles.chipLabel, on && { color: '#fff' }]}>{label}</Text>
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
  title: { fontSize: 26, fontWeight: '700', color: colors.ink },
  lead: { fontSize: 16, lineHeight: 23, color: colors.quiet, marginTop: 8 },
  body: { marginTop: 24, gap: 12 },
  button: { borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  buttonLabel: { fontSize: 16, fontWeight: '600' },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipLabel: { fontSize: 15, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: colors.quiet, marginTop: 12 },
  note: { fontSize: 14, lineHeight: 20, color: colors.quiet },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.accent },
  badge: { position: 'absolute', top: 6, right: 6, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 12 },
  stepBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  stepText: { fontSize: 22, color: colors.ink },
  stepValue: { minWidth: 88, textAlign: 'center', fontSize: 16, fontWeight: '600', color: colors.ink },
});
