import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, font } from '@/src/components/ui';

/** 주인공 흐름 전체 단계. 기간(0) → 찾는 중(1) → 고르기(2) → 확인(3), 확인 뒤에는 사진 찾기로 넘어간다 */
export const FLOW_STEPS = ['기간', '찾기', '고르기', '확인'] as const;

/** 화면 맨 위의 단계 막대. 지금 어디에 있는지와 남은 단계를 보여 준다 */
export function StepBar({ step }: { step: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`${FLOW_STEPS.length}단계 중 ${step + 1}단계, ${FLOW_STEPS[step]}`}
      style={styles.bar}
    >
      <View style={styles.segments}>
        {FLOW_STEPS.map((name, i) => (
          <View key={name} style={[styles.segment, i <= step && styles.segmentOn]} />
        ))}
      </View>
      <View style={styles.labels}>
        {FLOW_STEPS.map((name, i) => (
          <Text key={name} style={[styles.label, i === step && styles.labelOn]}>
            {name}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * 주인공 흐름 화면의 공통 틀. 위에 단계 막대, 가운데 제목과 한 줄 설명과 내용, 아래쪽에 버튼을 고정한다.
 * scroll이 false면 내용이 화면을 채운다(목록이 들어갈 때 FlatList를 ScrollView 안에 넣지 않으려고).
 */
export function FlowFrame({
  step,
  title,
  lead,
  footer,
  scroll = true,
  children,
}: {
  step: number;
  title: string;
  lead?: string;
  footer?: ReactNode;
  scroll?: boolean;
  children?: ReactNode;
}) {
  const head = (
    <View style={styles.head}>
      <Text style={styles.title}>{title}</Text>
      {lead ? <Text style={styles.lead}>{lead}</Text> : null}
    </View>
  );
  return (
    <SafeAreaView edges={['bottom']} style={styles.frame}>
      <StepBar step={step} />
      {scroll ? (
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
          {head}
          <View style={styles.body}>{children}</View>
        </ScrollView>
      ) : (
        <View style={styles.flex}>
          {head}
          <View style={[styles.body, styles.flex]}>{children}</View>
        </View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  bar: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 4, gap: 6 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.line },
  segmentOn: { backgroundColor: colors.accent },
  labels: { flexDirection: 'row' },
  label: { flex: 1, fontFamily: font.regular, fontSize: 12, color: colors.quiet, textAlign: 'center' },
  labelOn: { color: colors.ink, fontFamily: font.bold },
  content: { padding: 24, paddingBottom: 24 },
  head: { gap: 8 },
  title: { fontSize: 26, fontFamily: font.serif, color: colors.ink },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.quiet },
  body: { marginTop: 24, gap: 12 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
});
