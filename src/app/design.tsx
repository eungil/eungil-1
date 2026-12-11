import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chip, colors, Label, Note, Row, Screen } from '@/src/components/ui';
import { isRealDate, isValidIsoDate } from '@/src/lib/dates';
import { SERIF_ENABLED } from '@/src/lib/flags';
import { holidaysFor } from '@/src/lib/holidays';
import { TEMPLATES } from '@/src/lib/render';
import { useProject } from '@/src/store/project';
import type { TemplateId } from '@/src/types/project';

/**
 * 미리보기에서 여는 꾸미기 시트: 템플릿, 글꼴, 요일, 표지 제목, 생일, 기념일.
 * 생일과 이름은 주인공 화면과 같은 store 값을 쓴다(주인공 화면의 입력은 F-22에서 뺀다).
 */
export default function DesignScreen() {
  const project = useProject((s) => s.project);
  const setDesign = useProject((s) => s.setDesign);
  const setBirthday = useProject((s) => s.setBirthday);
  const addEvent = useProject((s) => s.addEvent);
  const removeEvent = useProject((s) => s.removeEvent);
  const [date, setDate] = useState('');
  const [label, setLabel] = useState('');
  const [birthdayDraft, setBirthdayDraft] = useState(project.subject.birthday ?? '');

  const year = project.calendarYear;
  const dateOk = /^\d{2}-\d{2}$/.test(date) && isValidDate(year, date);
  const holidays = holidaysFor(year);
  // 빈칸은 생일 없음. 형식이 맞고 실제 있는 날짜일 때만 store에 넣는다
  const birthdayOk = birthdayDraft === '' || isValidIsoDate(birthdayDraft);

  function changeBirthday(text: string) {
    setBirthdayDraft(text);
    if (text === '') setBirthday(null);
    else if (isValidIsoDate(text)) setBirthday(text);
  }

  function add() {
    if (!dateOk || !label.trim()) return;
    addEvent({ date: `${year}-${date}`, label: label.trim() });
    setDate('');
    setLabel('');
  }

  return (
    <Screen title="디자인">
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

      <Label>표지 제목</Label>
      <TextInput
        value={project.title}
        onChangeText={(title) => setDesign({ title })}
        placeholder={`예: 우리 가족 ${year}`}
        maxLength={24}
        style={styles.input}
      />

      <Label>생일 (달력에 기념일로 넣어요)</Label>
      <TextInput
        value={birthdayDraft}
        onChangeText={changeBirthday}
        placeholder="YYYY-MM-DD"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        style={[styles.input, !birthdayOk && { borderColor: colors.bad }]}
      />
      {!birthdayOk ? <Note tone="error">생일은 YYYY-MM-DD 형식의 실제 날짜로 적어 주세요.</Note> : null}

      <Label>기념일</Label>
      <Note>
        {holidays.length > 0 ? `${year}년 공휴일, 대체공휴일 ${holidays.length}일은 자동으로 들어가요.` : `${year}년 공휴일 정보는 아직 없어요.`}
        {' '}칸보다 긴 이름은 말줄임으로 표시돼요.
      </Note>
      {project.events.map((e, i) => (
        <View key={`${e.date}-${i}`} style={styles.event}>
          <Text style={styles.eventText}>
            {Number(e.date.slice(5, 7))}월 {Number(e.date.slice(8, 10))}일, {e.label}
          </Text>
          <Pressable accessibilityLabel={`${e.label} 지우기`} onPress={() => removeEvent(i)} hitSlop={10}>
            <Text style={{ color: colors.quiet, fontSize: 18 }}>×</Text>
          </Pressable>
        </View>
      ))}
      <Row>
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="MM-DD"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          style={[styles.input, { width: 90 }, date !== '' && !dateOk && { borderColor: colors.bad }]}
        />
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder="이름 (예: 결혼기념일)"
          maxLength={12}
          style={[styles.input, { flex: 1 }]}
        />
        <Pressable onPress={add} disabled={!dateOk || !label.trim()} style={styles.add}>
          <Text style={{ color: dateOk && label.trim() ? colors.accent : colors.quiet, fontWeight: '600' }}>추가</Text>
        </Pressable>
      </Row>

      <Button label="꾸미기 마치기" onPress={() => router.back()} />
    </Screen>
  );
}

function isValidDate(year: number, mmdd: string) {
  const [m, d] = mmdd.split('-').map(Number);
  return isRealDate(year, m, d);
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
  event: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  eventText: { fontSize: 15, color: colors.ink },
  add: { paddingHorizontal: 8, paddingVertical: 12 },
});
