import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export const colors = {
  ink: '#1c1c1e',
  quiet: '#6b6b70',
  line: '#e5e5ea',
  accent: '#d9480f',
  bg: '#ffffff',
};

export function Screen({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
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

export function Todo({ children }: { children: ReactNode }) {
  return <Text style={styles.todo}>TODO · {children}</Text>;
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
  todo: { fontSize: 13, color: colors.quiet, fontStyle: 'italic' },
});
