import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Crop } from '@/modules/calendar-core';
import { colors } from '@/src/components/ui';

const MAX_ZOOM = 5;

type Props = {
  uri: string;
  crop: Crop;
  /** 칸 크기(화면 pt). 비율은 인쇄 칸 비율과 같아야 한다 */
  width: number;
  height: number;
  borderColor?: string;
  onChange: (crop: Crop) => void;
};

/**
 * 핀치로 확대하고 끌어서 자리를 잡는 크롭 편집기.
 * 사진은 항상 칸을 가득 채우고(빈틈 없음), 결과는 원본 기준 0~1 비율 [x, y, w, h].
 * crop이 [0,0,1,1]이면 가운데 맞춤으로 본다(Swift 렌더러와 같은 규칙).
 */
export function CropEditor({ uri, crop, width: fw, height: fh, borderColor, onChange }: Props) {
  const [aspect, setAspect] = useState<number | null>(null);

  // 확대 1일 때 칸을 꽉 채우는 표시 크기
  const a = aspect ?? fw / fh;
  const dw = a > fw / fh ? fh * a : fw;
  const dh = a > fw / fh ? fh : fw / a;

  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // 저장된 crop에서 확대·위치 복원
  useEffect(() => {
    if (!aspect) return;
    const [x, y, w] = crop;
    const s = Math.min(MAX_ZOOM, Math.max(1, fw / (w * dw)));
    scale.set(s);
    tx.set(clamp((0.5 - x - w / 2) * dw * s, (dw * s - fw) / 2));
    ty.set(clamp((0.5 - y - crop[3] / 2) * dh * s, (dh * s - fh) / 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect, uri, fw, fh]);

  function emit(s: number, x: number, y: number) {
    const w = fw / (dw * s);
    const h = fh / (dh * s);
    const cx = 0.5 - x / (dw * s);
    const cy = 0.5 - y / (dh * s);
    onChange([r4(cx - w / 2), r4(cy - h / 2), r4(w), r4(h)]);
  }

  const pinch = usePinchGesture({
    onBegin: () => {
      'worklet';
      startScale.set(scale.get());
    },
    onUpdate: (e) => {
      'worklet';
      const s = Math.min(MAX_ZOOM, Math.max(1, startScale.get() * e.scale));
      scale.set(s);
      tx.set(clampW(tx.get(), (dw * s - fw) / 2));
      ty.set(clampW(ty.get(), (dh * s - fh) / 2));
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(emit, scale.get(), tx.get(), ty.get());
    },
  });

  const pan = usePanGesture({
    onBegin: () => {
      'worklet';
      startX.set(tx.get());
      startY.set(ty.get());
    },
    onUpdate: (e) => {
      'worklet';
      const s = scale.get();
      tx.set(clampW(startX.get() + e.translationX, (dw * s - fw) / 2));
      ty.set(clampW(startY.get() + e.translationY, (dh * s - fh) / 2));
    },
    onFinalize: () => {
      'worklet';
      scheduleOnRN(emit, scale.get(), tx.get(), ty.get());
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[styles.frame, { width: fw + 6, height: fh + 6, borderColor: borderColor ?? colors.line }]}
        accessibilityLabel="사진 자르기. 두 손가락으로 확대하고 끌어서 위치를 정해요."
      >
        <Animated.View style={[{ width: dw, height: dh, left: (fw - dw) / 2, top: (fh - dh) / 2 }, style]}>
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onLoad={(e) => setAspect(e.source.width / e.source.height)}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function clampW(v: number, max: number) {
  'worklet';
  const m = Math.max(0, max);
  return Math.min(m, Math.max(-m, v));
}

function clamp(v: number, max: number) {
  const m = Math.max(0, max);
  return Math.min(m, Math.max(-m, v));
}

function r4(n: number) {
  return Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderWidth: 3, borderRadius: 4, backgroundColor: colors.soft, alignSelf: 'center' },
});
