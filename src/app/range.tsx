import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import CalendarCore, { errorCode, type ScanSummary } from '@/modules/calendar-core';
import { StepBar } from '@/src/components/Flow';
import { Button, colors, Label, Note, Row, Screen, Stepper, font } from '@/src/components/ui';
import { twelveMonthRange } from '@/src/lib/dates';
import { hasHolidayData } from '@/src/lib/holidays';
import { koreanError } from '@/src/lib/errors';
import { photoMonthOf } from '@/src/lib/render';
import { useProject } from '@/src/store/project';

/** 2단계: 사진 연도, 시작 월, 달력 연도. 정한 기간으로 주인공 후보를 찾으므로 주인공 화면보다 먼저 온다 */
export default function RangeScreen() {
  const project = useProject((s) => s.project);
  const setPhotoRange = useProject((s) => s.setPhotoRange);
  const [y0, m0] = project.photoRange.from.split('-').map(Number);
  const [photoYear, setPhotoYear] = useState(y0);
  const [startMonth, setStartMonth] = useState(m0);
  const [calendarYear, setCalendarYear] = useState(project.calendarYear);
  const [peek, setPeek] = useState<{ key: string; summary?: ScanSummary; error?: string } | null>(null);

  const range = twelveMonthRange(photoYear, startMonth);
  const key = `${range.from}~${range.to}`;
  const summary = peek?.key === key ? peek.summary ?? null : null;
  const peekError = peek?.key === key ? peek.error : undefined;

  // 범위를 바꿀 때마다 메타데이터만 빠르게 세어 빈 달을 미리 알려 준다
  useEffect(() => {
    const jobId = `peek-${Date.now()}`;
    const t = setTimeout(() => {
      CalendarCore.scanLibrary(range, jobId)
        .then((r) => setPeek({ key, summary: r }))
        .catch((e) => {
          if (errorCode(e) !== 'CANCELLED') setPeek({ key, error: koreanError(e) });
        });
    }, 250);
    return () => {
      clearTimeout(t);
      CalendarCore.cancel(jobId);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const empty = summary ? summary.perMonth.filter((n) => n === 0).length : 0;

  function start() {
    setPhotoRange(range.from, range.to, calendarYear);
    router.push('/subject-search');
  }

  return (
    <View style={{ flex: 1 }}>
      <StepBar step={0} />
      <Screen title="어느 해 사진으로 만들까요?">
        <Label>사진 연도</Label>
        <Stepper value={photoYear} onChange={setPhotoYear} format={(v) => `${v}년`} />
        <Label>시작 월</Label>
        <Stepper value={startMonth} onChange={(v) => setStartMonth(((v + 11) % 12) + 1)} format={(v) => `${v}월부터`} />
        <Label>달력 연도</Label>
        <Stepper value={calendarYear} onChange={setCalendarYear} format={(v) => `${v}년 달력`} />

        <Text style={styles.sum}>
          {range.from.replace(/-/g, '.')} ~ {range.to.replace(/-/g, '.')} 사진으로 {calendarYear}년 1~12월 달력을 만들어요.
        </Text>
        {!hasHolidayData(calendarYear) ? (
          <Note tone="error">{calendarYear}년 공휴일 정보가 아직 없어요. 일요일만 빨간 날로 표시돼요.</Note>
        ) : null}

        {summary ? (
          <View style={{ gap: 6 }}>
            <Row>
              {summary.perMonth.map((n, i) => (
                <View key={i} style={[styles.month, n === 0 && styles.monthEmpty]}>
                  <Text style={styles.monthLabel}>{photoMonthOf(range.from, i + 1).month}월</Text>
                  <Text style={styles.monthCount}>{n.toLocaleString()}</Text>
                </View>
              ))}
            </Row>
            <Note>
              사진 {summary.total.toLocaleString()}장
              {empty > 0 ? `. 사진이 없는 달 ${empty}개는 앞뒤 달에서 가져올 수 있어요` : ''}
            </Note>
          </View>
        ) : peekError ? (
          <Note tone="error">사진 수를 세지 못했어요. {peekError}</Note>
        ) : (
          <Note>사진 수를 세는 중…</Note>
        )}
        <Button label="다음" onPress={start} disabled={summary?.total === 0 || !!peekError} />
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  sum: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: colors.ink, marginTop: 12 },
  month: { width: '15%', borderRadius: 8, backgroundColor: colors.soft, paddingVertical: 6, alignItems: 'center' },
  monthEmpty: { backgroundColor: 'rgba(163,38,30,0.08)' },
  monthLabel: { fontFamily: font.regular, fontSize: 11, color: colors.quiet },
  monthCount: { fontSize: 13, fontFamily: font.semi, color: colors.ink },
});
