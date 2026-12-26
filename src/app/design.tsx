import { Picker } from '@react-native-picker/picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chip, colors, Label, Note, Row, Screen } from '@/src/components/ui';
import { ANNIVERSARY_NAME_MAX, DAYS_IN_MONTH_PICK, MAX_ANNIVERSARIES } from '@/src/lib/anniversaries';
import { seoulYmd } from '@/src/lib/dates';
import { SERIF_ENABLED } from '@/src/lib/flags';
import { holidaysFor } from '@/src/lib/holidays';
import { TEMPLATES } from '@/src/lib/render';
import { useProject } from '@/src/store/project';
import type { Anniversary, TemplateId } from '@/src/types/project';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/**
 * 흐름의 두 번째 단계(12달 다음, 미리보기 전): 표지 제목, 템플릿, 글꼴, 요일, 기념일 목록.
 * 기념일은 이름과 월, 일을 고른다. 연도는 받지 않고 매년 반복한다.
 */
export default function DesignScreen() {
  const project = useProject((s) => s.project);
  const setDesign = useProject((s) => s.setDesign);
  const addAnniversary = useProject((s) => s.addAnniversary);
  const updateAnniversary = useProject((s) => s.updateAnniversary);
  const removeAnniversary = useProject((s) => s.removeAnniversary);

  // 편집 중인 기념일: index가 null이면 새로 추가
  const [editing, setEditing] = useState<{ index: number | null } | null>(null);
  // 휠은 항상 값을 가진다. 새 기념일은 오늘 날짜에서 시작한다
  const [draft, setDraft] = useState<{ name: string; month: number; day: number }>(() => {
    const t = seoulYmd();
    return { name: '', month: t.month, day: t.day };
  });

  const year = project.calendarYear;
  const holidays = holidaysFor(year);
  const list = project.anniversaries;
  const full = list.length >= MAX_ANNIVERSARIES;
  const draftOk = draft.name.trim() !== '';

  function openNew() {
    const t = seoulYmd();
    setDraft({ name: '', month: t.month, day: t.day });
    setEditing({ index: null });
  }

  function openEdit(i: number) {
    const a = list[i];
    setDraft({ name: a.name, month: a.month, day: a.day });
    setEditing({ index: i });
  }

  function save() {
    if (!editing || !draftOk) return;
    const a: Anniversary = { name: draft.name.trim(), month: draft.month, day: draft.day };
    if (editing.index === null) addAnniversary(a);
    else updateAnniversary(editing.index, a);
    setEditing(null);
  }

  function remove() {
    if (editing === null || editing.index === null) return;
    removeAnniversary(editing.index);
    setEditing(null);
  }

  function pickMonth(m: number) {
    // 바뀐 달의 마지막 날을 넘으면 마지막 날로 맞춘다
    setDraft((d) => ({ ...d, month: m, day: Math.min(d.day, DAYS_IN_MONTH_PICK[m - 1]) }));
  }

  return (
    <Screen title="꾸미기">
      <Label>표지 제목</Label>
      <Note>표지에 들어가요. 비워도 돼요.</Note>
      <TextInput
        value={project.title}
        onChangeText={(title) => setDesign({ title })}
        placeholder="예: 우리 가족의 한 해"
        maxLength={24}
        style={styles.titleInput}
      />

      <Label>템플릿</Label>
      <View style={styles.templates}>
        {TEMPLATES.map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected: project.template === t.id }}
            onPress={() => setDesign({ template: t.id })}
            style={[styles.tpl, project.template === t.id && styles.tplOn]}
          >
            <TemplateThumb id={t.id} />
            <Text style={styles.tplName}>{t.label}</Text>
            <Text style={styles.tplDesc}>{t.desc}</Text>
          </Pressable>
        ))}
      </View>
      {project.template === 'fullbleed' ? (
        <Note>꽉 찬 사진은 사진 칸 비율이 달라져요. 그리드에서 자른 위치를 한 번 확인해 주세요.</Note>
      ) : null}

      <Label>글꼴</Label>
      <Row>
        <Chip label="고딕" on={project.font === 'sans'} onPress={() => setDesign({ font: 'sans' })} />
        {SERIF_ENABLED ? (
          <Chip label="명조" on={project.font === 'serif'} onPress={() => setDesign({ font: 'serif' })} />
        ) : null}
      </Row>

      <Label>한 주의 시작</Label>
      <Row>
        <Chip label="일요일" on={project.weekStart === 'sun'} onPress={() => setDesign({ weekStart: 'sun' })} />
        <Chip label="월요일" on={project.weekStart === 'mon'} onPress={() => setDesign({ weekStart: 'mon' })} />
      </Row>

      <Label>기념일</Label>
      <Note>
        매년 같은 날에 나와요. 생일, 결혼기념일처럼 월과 일만 고르면 돼요.
        {holidays.length > 0 ? ` ${year}년 공휴일은 자동으로 들어가요.` : ''}
      </Note>
      {list.length === 0 && editing === null ? <Note>아직 넣은 기념일이 없어요.</Note> : null}
      {list.map((a, i) => (
        <Pressable
          key={`${a.month}-${a.day}-${i}`}
          accessibilityRole="button"
          accessibilityLabel={`${a.name}, ${a.month}월 ${a.day}일, 고치기`}
          onPress={() => openEdit(i)}
          style={[styles.event, editing?.index === i && styles.eventOn]}
        >
          <Text style={styles.eventText} numberOfLines={1}>
            {a.month}월 {a.day}일, {a.name}
          </Text>
          <Text style={styles.edit}>고치기</Text>
        </Pressable>
      ))}

      {editing ? (
        <View style={styles.editor}>
          <TextInput
            value={draft.name}
            onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
            placeholder="이름 (예: 결혼기념일)"
            maxLength={ANNIVERSARY_NAME_MAX}
            style={styles.input}
          />
          <Label>월, 일</Label>
          <View style={styles.wheels}>
            <Picker
              selectedValue={draft.month}
              onValueChange={(m) => pickMonth(Number(m))}
              accessibilityLabel="기념일 월"
              style={styles.wheel}
            >
              {MONTHS.map((m) => (
                <Picker.Item key={m} label={`${m}월`} value={m} />
              ))}
            </Picker>
            <Picker
              selectedValue={draft.day}
              onValueChange={(d) => setDraft((x) => ({ ...x, day: Number(d) }))}
              accessibilityLabel="기념일 일"
              style={styles.wheel}
            >
              {Array.from({ length: DAYS_IN_MONTH_PICK[draft.month - 1] }, (_, i) => (
                <Picker.Item key={i + 1} label={`${i + 1}일`} value={i + 1} />
              ))}
            </Picker>
          </View>
          {draft.month === 2 && draft.day === 29 ? (
            <Note>윤년이 아닌 해에는 2월 28일에 나와요.</Note>
          ) : null}
          <Row>
            {editing.index !== null ? (
              <Pressable onPress={remove} accessibilityRole="button" style={styles.textBtn}>
                <Text style={{ color: colors.bad, fontWeight: '600' }}>삭제</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => setEditing(null)} accessibilityRole="button" style={styles.textBtn}>
              <Text style={{ color: colors.quiet, fontWeight: '600' }}>취소</Text>
            </Pressable>
            <Pressable onPress={save} disabled={!draftOk} accessibilityRole="button" accessibilityState={{ disabled: !draftOk }} style={styles.textBtn}>
              <Text style={{ color: draftOk ? colors.accent : colors.quiet, fontWeight: '600' }}>저장</Text>
            </Pressable>
          </Row>
        </View>
      ) : full ? (
        <Note>
          {list.length > MAX_ANNIVERSARIES
            ? `예전 저장본의 기념일이 ${MAX_ANNIVERSARIES}개를 넘어요. 모두 달력에 나가고, 새로 추가만 막혀 있어요. 빼고 싶은 것은 지워 주세요.`
            : `기념일은 ${MAX_ANNIVERSARIES}개까지 넣을 수 있어요. 더 넣으려면 하나를 지워 주세요.`}
        </Note>
      ) : (
        <Button label="기념일 추가" kind="secondary" onPress={openNew} />
      )}

      <Button label="다음: 미리보기" onPress={() => router.push('/preview')} />
    </Screen>
  );
}

/** 템플릿 모양을 색 면으로 보여 주는 작은 그림 */
function TemplateThumb({ id }: { id: TemplateId }) {
  const photo = '#ffc078';
  if (id === 'fullbleed') {
    return (
      <View style={[styles.thumb, { backgroundColor: photo, justifyContent: 'flex-end', padding: 4 }]}>
        <View style={{ height: 22, backgroundColor: '#ffffffd0', borderRadius: 2 }} />
      </View>
    );
  }
  if (id === 'polaroid') {
    return (
      <View style={[styles.thumb, { backgroundColor: '#faf7f2', padding: 6 }]}>
        <View style={{ height: 34, backgroundColor: photo, borderWidth: 2, borderColor: '#fff' }} />
        <View style={styles.lines} />
      </View>
    );
  }
  return (
    <View style={styles.thumb}>
      <View style={{ height: 40, backgroundColor: photo }} />
      <View style={[styles.lines, { margin: 5 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  templates: { flexDirection: 'row', gap: 8 },
  tpl: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 8, alignItems: 'center', gap: 4 },
  tplOn: { borderColor: colors.accent, borderWidth: 2 },
  thumb: { width: 60, height: 80, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  lines: { flex: 1, marginTop: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  tplName: { fontSize: 14, fontWeight: '600', color: colors.ink },
  tplDesc: { fontSize: 11, color: colors.quiet, textAlign: 'center' },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 15 },
  titleInput: { borderWidth: 2, borderColor: colors.accent, borderRadius: 12, padding: 14, fontSize: 18, fontWeight: '600', color: colors.ink },
  wheels: { flexDirection: 'row', gap: 8 },
  wheel: { flex: 1 },
  event: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  eventOn: { backgroundColor: colors.soft },
  eventText: { flex: 1, fontSize: 15, color: colors.ink },
  edit: { fontSize: 13, color: colors.accent, fontWeight: '600', marginLeft: 8 },
  editor: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.soft },
  textBtn: { paddingHorizontal: 10, paddingVertical: 8 },
});
