import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CalendarCore from '@/modules/calendar-core';
import { Button, colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 1단계: 온보딩과 사진 권한 */
export default function Onboarding() {
  const reset = useProject((s) => s.reset);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      const access = await CalendarCore.requestPhotoAccess();
      if (access === 'denied') {
        Alert.alert('사진 접근이 꺼져 있어요', '설정에서 사진 접근을 허용해야 달력을 만들 수 있어요.', [
          { text: '닫기', style: 'cancel' },
          { text: '설정 열기', onPress: () => Linking.openSettings() },
        ]);
        return;
      }
      if (access === 'limited') {
        Alert.alert('일부 사진만 허용했어요', '전체 사진을 허용하면 달마다 더 좋은 사진을 골라 드릴 수 있어요.');
      }
      reset();
      router.push('/subject');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen title="한해달력" lead="작년 사진에서 달마다 한 장씩 골라, 인쇄소에 바로 맡길 수 있는 달력 파일을 만들어요.">
        <Todo>완성 달력 예시 3장 스와이프</Todo>
        <Text style={{ color: colors.quiet, fontSize: 14 }}>사진은 휴대폰 밖으로 전송되지 않아요.</Text>
        <Button label="시작하기" onPress={start} disabled={busy} />
      </Screen>
    </SafeAreaView>
  );
}
