import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';

import CalendarCore, { errorCode, type PageSpec } from '@/modules/calendar-core';
import { Button, colors, Label, Note, ProgressBar, Screen } from '@/src/components/ui';
import { failedMonthParam, koreanError } from '@/src/lib/errors';
import { PAGE_PRESETS, printTarget } from '@/src/lib/defaults';
import { isMvpPage, PAGE_COUNT, renderPayload } from '@/src/lib/render';
import { recordPdfShareOpened } from '@/src/lib/review';
import { usePrintChecks } from '@/src/lib/usePrintChecks';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

type Preset = PageSpec['preset'];

/** 구매 전에도 보이는 가격. 스토어 가격을 못 받으면 이 값을 쓴다 */
const PRICE_FALLBACK = '₩9,900';
const PRESET_NAME: Record<Preset, string> = { 'wall-a4': '벽걸이 A4', b5: 'B5', 'wall-a3': '벽걸이 A3', desk: '탁상형' };

type Step =
  | { kind: 'idle' }
  | { kind: 'originals'; done: number; total: number }
  | { kind: 'render'; done: number; total: number }
  | { kind: 'failed-originals'; target: Preset; ids: { key: string; label: string; assetId: string }[] }
  | { kind: 'done'; uri: string; warnings: string[]; preset: Preset };

/**
 * 7~8단계: 받을 판형 고르기(무료 B5, Pro 벽걸이 A4), 프리플라이트, 구매(평생 1회, A4만), PDF 내보내기.
 * 판형은 고르는 칩이 아니라 버튼이다. 무료는 B5를 결제 없이 받고, A4는 구매 뒤 받는다.
 */
export default function ExportScreen() {
  const project = useProject((s) => s.project);
  const prints = useProject((s) => s.prints);
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const proStatus = usePro((s) => s.status);
  const price = usePro((s) => s.price);
  const payBusy = usePro((s) => s.busy);
  const payError = usePro((s) => s.error);
  const buy = usePro((s) => s.buy);
  const restore = usePro((s) => s.restore);
  const isPro = proStatus === 'pro';
  // 검사와 미리보기 기준이 되는 판형: 무료 B5, Pro A4 (A4 칸이 더 엄격해서 Pro는 A4로 검사한다)
  const page = printTarget(isPro);
  const a4Price = price ?? PRICE_FALLBACK;
  usePrintChecks();

  const { months, cover } = project;
  const empty = months.filter((m) => !m.assetId).map((m) => `${m.month}월`);
  if (!cover.assetId) empty.unshift('표지');
  const low = Object.entries(prints)
    .filter(([, p]) => p.level !== 'ok')
    .map(([k, p]) => ({ label: k === 'cover' ? '표지' : `${k}월`, ...p }));
  const busy = step.kind === 'originals' || step.kind === 'render' || payBusy;

  useEffect(() => {
    const sub = CalendarCore.addListener('onRenderProgress', (e) => {
      setStep((s) => (s.kind === 'render' ? { ...s, done: e.done, total: e.total } : s));
    });
    return () => sub.remove();
  }, []);

  /** 대표 12장 + 표지 원본을 받아 둔다. iCloud 사진은 여기서 내려받는다 */
  async function prepareOriginals(target: Preset): Promise<boolean> {
    const list = [
      ...(cover.assetId ? [{ key: 'cover', label: '표지', assetId: cover.assetId }] : []),
      ...months.filter((m) => m.assetId).map((m) => ({ key: String(m.month), label: `${m.month}월`, assetId: m.assetId! })),
    ];
    const failed: typeof list = [];
    setStep({ kind: 'originals', done: 0, total: list.length });
    for (let i = 0; i < list.length; i++) {
      try {
        await CalendarCore.prepareOriginal(list[i].assetId);
      } catch {
        failed.push(list[i]);
      }
      setStep({ kind: 'originals', done: i + 1, total: list.length });
    }
    if (failed.length) {
      setStep({ kind: 'failed-originals', target, ids: failed });
      return false;
    }
    return true;
  }

  /**
   * 판형 버튼 하나. B5는 결제 없이 바로 만들고, A4는 Pro가 아니면 구매 뒤 만든다.
   * 구매 전에 판형을 막는다. 안 맞으면 구매 뒤 렌더가 실패하게 된다(QA-012).
   */
  async function make(target: Preset) {
    if (!isMvpPage(PAGE_PRESETS[target])) {
      Alert.alert('이 판형은 아직 만들 수 없어요', '다른 판형을 골라 주세요.');
      return;
    }
    if (target === 'wall-a4' && !isPro) {
      const r = await buy();
      if (r !== 'paid') return;
    }
    await makePdf(target);
  }

  async function onRestore() {
    await restore();
  }

  async function makePdf(target: Preset) {
    if (!(await prepareOriginals(target))) return;
    const spec = PAGE_PRESETS[target];
    const jobId = `render-${Date.now()}`;
    setStep({ kind: 'render', done: 0, total: PAGE_COUNT });
    let r: Awaited<ReturnType<typeof CalendarCore.renderPdf>>;
    try {
      r = await CalendarCore.renderPdf(renderPayload({ ...project, page: spec }), spec, jobId);
    } catch (e) {
      setStep({ kind: 'idle' });
      const code = errorCode(e);
      if (code === 'CANCELLED') return;
      const month = failedMonthParam(e);
      if (code === 'IMAGE_DECODE_FAILED') {
        // 어느 달 사진인지 알려 주고, 그 달 화면으로 바로 갈 수 있게 한다
        Alert.alert('사진을 열지 못했어요', koreanError(e), [
          { text: '닫기', style: 'cancel' },
          ...(month ? [{ text: '그 달 고치기', onPress: () => router.push({ pathname: '/month/[month]', params: { month } }) }] : []),
        ]);
        return;
      }
      Alert.alert(
        'PDF를 만들지 못했어요',
        code === 'OUT_OF_MEMORY'
          ? '메모리가 부족해요. 다른 앱을 닫고 다시 시도해 주세요.'
          : koreanError(e, '다시 시도해 주세요.'),
      );
      return;
    }
    // PDF는 이미 만들어졌다. 공유 실패는 PDF 실패로 보지 않고 '다시 보내기'로 이어간다
    setStep({ kind: 'done', uri: r.uri, warnings: r.warnings, preset: target });
    let opened = false;
    try {
      opened = await share(r.uri);
    } catch {
      opened = false;
    }
    if (!opened) {
      Alert.alert('보내기 창을 열지 못했어요', 'PDF는 만들어 두었어요. "다시 보내기" 버튼으로 다시 시도해 주세요.');
      return;
    }
  }

  /**
   * 공유 시트를 띄웠으면 true, 이 기기에서 공유를 쓸 수 없으면 false.
   * 시트가 닫힌 뒤 공유 횟수를 기록하고, 두 번째 공유부터 리뷰를 한 번 부탁한다 (review.ts)
   */
  async function share(uri: string): Promise<boolean> {
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: '인쇄 파일 보내기' });
    await recordPdfShareOpened();
    return true;
  }

  /** 사양서는 마지막으로 받은 판형 기준이고, 아직 안 받았으면 이 사용자가 받을 판형 기준이다 */
  function specText() {
    const spec = step.kind === 'done' ? PAGE_PRESETS[step.preset] : page;
    return [
      `[달력 인쇄 사양] ${project.title || `${project.calendarYear} 달력`}`,
      `판형: ${PRESET_NAME[spec.preset]} ${spec.widthMm}×${spec.heightMm}mm (재단 전 ${spec.widthMm + spec.bleedMm * 2}×${spec.heightMm + spec.bleedMm * 2}mm)`,
      `재단 여백: 사방 ${spec.bleedMm}mm, 안전 영역: 재단선 안쪽 ${spec.safeMm}mm`,
      `페이지: 표지 1 + 월 12 + 뒷표지 1 = ${PAGE_COUNT}쪽, 단면`,
      `해상도: 300dpi, 색상: CMYK PDF (재단 여백 사방 ${spec.bleedMm}mm, 글자는 아웃라인, 투명 효과 없음)`,
    ].join('\n');
  }

  return (
    <Screen title="인쇄 파일">
      <Label>받을 판형</Label>
      <Text style={styles.spec}>
        {PRESET_NAME[page.preset]} {page.widthMm}×{page.heightMm}mm, 재단 여백 사방 {page.bleedMm}mm, 300dpi CMYK PDF, {PAGE_COUNT}쪽
      </Text>

      <Label>인쇄 전 확인</Label>
      <View style={styles.check}>
        <CheckLine ok={empty.length === 0} text={empty.length ? `사진이 없는 페이지: ${empty.join(', ')}` : `${PAGE_COUNT - 1}장 모두 사진이 있어요`} />
        <CheckLine
          ok={low.length === 0}
          warn={low.every((l) => l.level === 'warn')}
          text={
            low.length
              ? `해상도 낮음: ${low.map((l) => `${l.label} ${l.dpi}dpi`).join(', ')}`
              : Object.keys(prints).length
                ? '모든 사진이 250dpi 이상이에요'
                : '해상도 확인 중…'
          }
        />
        <CheckLine ok warn text="CMYK로 바꿔 넣어 화면과 색이 조금 다를 수 있어요. 인쇄소 교정지로 확인하세요" />
      </View>

      {step.kind === 'originals' ? (
        <>
          <Note>원본 사진 준비 중 {step.done}/{step.total} (iCloud 사진은 내려받아요)</Note>
          <ProgressBar value={step.done / Math.max(1, step.total)} />
        </>
      ) : null}
      {step.kind === 'render' ? (
        <>
          <Note>PDF 만드는 중 {step.done}/{step.total}쪽</Note>
          <ProgressBar value={step.done / Math.max(1, step.total)} />
        </>
      ) : null}
      {step.kind === 'failed-originals' ? (
        <Note tone="error">
          iCloud에서 원본을 받지 못한 사진: {step.ids.map((x) => x.label).join(', ')}. 와이파이 연결을 확인하고 다시 시도해 주세요.
        </Note>
      ) : null}
      {step.kind === 'done' ? (
        <>
          <Note>{PRESET_NAME[step.preset]} PDF를 만들었어요. 공유 시트로 인쇄소 앱이나 메일, 파일 앱에 보낼 수 있어요.</Note>
          {step.warnings.length ? <Note tone="error">{step.warnings.join('\n')}</Note> : null}
          <Button label="다시 보내기" kind="secondary" onPress={() => share(step.uri)} />
        </>
      ) : null}

      {proStatus === 'checking' ? <Note>구매 상태를 확인하고 있어요</Note> : null}
      {!isPro && proStatus === 'free' ? (
        <Note>무료는 B5 인쇄용 PDF를 받아요. 벽걸이 A4 고화질 PDF는 {a4Price} 한 번 결제로 받을 수 있어요(구독 아님).</Note>
      ) : null}
      {payError ? <Note tone="error">{payError}</Note> : null}

      {/* 다시 시도는 실패한 판형 버튼에만 붙는다 */}
      {(() => {
        const retry = step.kind === 'failed-originals' ? step.target : null;
        const makeDisabled = busy || proStatus === 'checking' || empty.length > 0;
        if (isPro) {
          return (
            <>
              <Button label={retry === 'wall-a4' ? '다시 시도' : '벽걸이 A4 PDF 만들기'} onPress={() => make('wall-a4')} disabled={makeDisabled} />
              <Button label={retry === 'b5' ? '다시 시도' : 'B5 PDF 만들기'} kind="secondary" onPress={() => make('b5')} disabled={makeDisabled} />
            </>
          );
        }
        return (
          <>
            <Button label={retry === 'b5' ? '다시 시도' : 'B5로 무료 받기'} onPress={() => make('b5')} disabled={makeDisabled} />
            <Button
              label={retry === 'wall-a4' ? '다시 시도' : `${a4Price}로 벽걸이 A4 받기`}
              kind="secondary"
              onPress={() => make('wall-a4')}
              disabled={makeDisabled}
            />
          </>
        );
      })()}
      {!isPro ? <Button label="구매 복원" kind="secondary" onPress={onRestore} disabled={busy || proStatus === 'checking'} /> : null}
      <Button label="인쇄소에 보낼 사양서 복사" kind="secondary" onPress={() => Share.share({ message: specText() })} />
    </Screen>
  );
}

function CheckLine({ ok, warn, text }: { ok: boolean; warn?: boolean; text: string }) {
  const color = ok && !warn ? colors.ok : ok || warn ? colors.warn : colors.bad;
  return (
    <View style={styles.line}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.lineText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  spec: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  check: { gap: 8, padding: 14, borderRadius: 12, backgroundColor: colors.soft },
  line: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  lineText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
});
