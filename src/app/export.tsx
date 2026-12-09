import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';

import CalendarCore, { errorCode, type PageSpec } from '@/modules/calendar-core';
import { Button, Chip, colors, Label, Note, ProgressBar, Row, Screen } from '@/src/components/ui';
import { failedMonthParam, koreanError } from '@/src/lib/errors';
import { OTHER_PRESETS_ENABLED } from '@/src/lib/flags';
import { FALLBACK_PRICE } from '@/src/lib/purchase';
import { isMvpPage, PAGE_COUNT, renderPayload } from '@/src/lib/render';
import { recordPdfShareOpened } from '@/src/lib/review';
import { usePrintChecks } from '@/src/lib/usePrintChecks';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

const ALL_PRESETS: { id: PageSpec['preset']; label: string }[] = [
  { id: 'wall-a4', label: '벽걸이 A4' },
  { id: 'wall-a3', label: '벽걸이 A3' },
  { id: 'desk', label: '탁상형' },
];
/** A3, 탁상형은 플래그가 꺼져 있으면 칩을 숨긴다 (templates.md 13절 15항) */
const PRESETS = ALL_PRESETS.filter((p) => OTHER_PRESETS_ENABLED || p.id === 'wall-a4');

type Step =
  | { kind: 'idle' }
  | { kind: 'originals'; done: number; total: number }
  | { kind: 'render'; done: number; total: number }
  | { kind: 'failed-originals'; ids: { key: string; label: string; assetId: string }[] }
  | { kind: 'done'; uri: string; warnings: string[] };

/** 7~8단계: 인쇄 사양 선택, 프리플라이트, Pro 구매(평생 1회), PDF 내보내기 */
export default function ExportScreen() {
  const project = useProject((s) => s.project);
  const prints = useProject((s) => s.prints);
  const setPreset = useProject((s) => s.setPreset);
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const proStatus = usePro((s) => s.status);
  const price = usePro((s) => s.price);
  const payBusy = usePro((s) => s.busy);
  const payError = usePro((s) => s.error);
  const buy = usePro((s) => s.buy);
  const restore = usePro((s) => s.restore);
  const isPro = proStatus === 'pro';
  const priceText = `Pro 평생 이용 ${price ?? FALLBACK_PRICE}`;
  usePrintChecks();

  const { page, months, cover } = project;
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
  async function prepareOriginals(): Promise<boolean> {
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
      setStep({ kind: 'failed-originals', ids: failed });
      return false;
    }
    return true;
  }

  /** 버튼 하나: Pro가 아니면 구매 뒤 바로 만들고, Pro면 바로 만든다 */
  async function make() {
    // 구매 전에 막는다. 판형이 안 맞으면 구매 뒤 렌더가 실패하게 된다(QA-012)
    if (!isMvpPage(page)) {
      Alert.alert('이 판형은 아직 만들 수 없어요', 'A4 벽걸이로 바꾼 뒤 다시 시도해 주세요.');
      return;
    }
    if (!isPro) {
      const r = await buy();
      if (r !== 'paid') return;
    }
    await makePdf();
  }

  async function onRestore() {
    await restore();
  }

  async function makePdf() {
    if (!(await prepareOriginals())) return;
    const jobId = `render-${Date.now()}`;
    setStep({ kind: 'render', done: 0, total: PAGE_COUNT });
    let r: Awaited<ReturnType<typeof CalendarCore.renderPdf>>;
    try {
      r = await CalendarCore.renderPdf(renderPayload(project), page, jobId);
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
    setStep({ kind: 'done', uri: r.uri, warnings: r.warnings });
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

  function specText() {
    const name = PRESETS.find((p) => p.id === page.preset)?.label ?? page.preset;
    return [
      `[달력 인쇄 사양] ${project.title || `${project.calendarYear} 달력`}`,
      `판형: ${name} ${page.widthMm}×${page.heightMm}mm (재단 전 ${page.widthMm + page.bleedMm * 2}×${page.heightMm + page.bleedMm * 2}mm)`,
      `재단 여백: 사방 ${page.bleedMm}mm · 안전 영역: 재단선 안쪽 ${page.safeMm}mm`,
      `페이지: 표지 1 + 월 12 + 뒷표지 1 = ${PAGE_COUNT}쪽, 단면`,
      `해상도: 300dpi · 색상: RGB PDF`,
    ].join('\n');
  }

  return (
    <Screen title="인쇄 파일">
      <Label>판형</Label>
      <Row>
        {PRESETS.map((p) => (
          <Chip key={p.id} label={p.label} on={page.preset === p.id} onPress={() => !busy && setPreset(p.id)} />
        ))}
      </Row>
      <Text style={styles.spec}>
        {page.widthMm}×{page.heightMm}mm · 재단 여백 사방 {page.bleedMm}mm · 300dpi RGB PDF · {PAGE_COUNT}쪽
      </Text>
      {!isMvpPage(page) ? <Note tone="error">이 판형은 아직 만들 수 없어요. A4 벽걸이를 골라 주세요.</Note> : null}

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
        <CheckLine ok warn text="RGB 파일이라 화면보다 조금 어둡게 나올 수 있어요" />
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
          <Note>PDF를 만들었어요. 공유 시트로 인쇄소 앱이나 메일, 파일 앱에 보낼 수 있어요.</Note>
          {step.warnings.length ? <Note tone="error">{step.warnings.join('\n')}</Note> : null}
          <Button label="다시 보내기" kind="secondary" onPress={() => share(step.uri)} />
        </>
      ) : null}

      {proStatus === 'checking' ? <Note>구매 상태를 확인하고 있어요</Note> : null}
      {!isPro && proStatus === 'free' ? (
        <Note>
          무료 버전은 미리보기까지예요. 워터마크 없는 300dpi PDF는 Pro 평생 이용(한 번 결제, 구독 아님) 뒤에 공유 시트로 내보낼 수 있어요.
        </Note>
      ) : null}
      {payError ? <Note tone="error">{payError}</Note> : null}
      <Button
        label={step.kind === 'failed-originals' ? '다시 시도' : isPro ? 'PDF 만들기' : priceText}
        onPress={make}
        disabled={busy || proStatus === 'checking' || empty.length > 0 || !isMvpPage(page)}
      />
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
