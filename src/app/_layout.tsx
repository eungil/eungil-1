import { Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { saveSession } from '@/src/lib/storage';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

/** 앱을 나갔다 와도 마지막 화면으로 돌아올 수 있게 지금 화면을 기록한다 */
const RESUMABLE = ['/grid', '/design', '/preview', '/export'];

export default function RootLayout() {
  const pathname = usePathname();
  const projectId = useProject((s) => s.project.id);

  // Pro 상태는 앱을 켤 때 StoreKit에 한 번 묻는다(캐시로 먼저 보여 준다)
  useEffect(() => {
    usePro.getState().hydrate();
  }, []);

  useEffect(() => {
    if (RESUMABLE.includes(pathname)) saveSession(projectId, pathname).catch(() => {});
  }, [pathname, projectId]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* iOS 26 Liquid Glass에서는 헤더가 기본으로 투명이라 내용이 헤더 밑으로 깔린다. 헤더 아래에서 시작하도록 끈다 */}
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false, headerTransparent: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="subject" options={{ title: '주인공' }} />
        <Stack.Screen name="pick-subject" options={{ title: '직접 고르기' }} />
        <Stack.Screen name="range" options={{ title: '사진 범위' }} />
        <Stack.Screen name="analyzing" options={{ title: '사진 고르는 중', headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="grid" options={{ title: '12개월', headerBackVisible: false }} />
        <Stack.Screen name="month/[month]" options={{ title: '사진 바꾸기' }} />
        <Stack.Screen name="design" options={{ title: '디자인' }} />
        <Stack.Screen name="preview" options={{ title: '미리보기' }} />
        <Stack.Screen name="export" options={{ title: '인쇄 파일' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
