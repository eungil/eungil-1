import { Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { saveSession } from '@/src/lib/storage';
import { usePro } from '@/src/store/pro';
import { useProject } from '@/src/store/project';

/**
 * 앱을 나갔다 와도 마지막 화면으로 돌아올 수 있게 지금 화면을 기록한다.
 * 흐름 화면(기간, 주인공, 사진 찾기)도 넣는다. 안 넣으면 옛 결과가 있는 12달 화면으로 되살아난다 (QA-044)
 */
const RESUMABLE = [
  '/range',
  '/subject-search',
  '/subject',
  '/subject-confirm',
  '/analyzing',
  '/grid',
  '/design',
  '/preview',
  '/export',
];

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
        <Stack.Screen name="range" options={{ title: '사진 범위' }} />
        {/* 찾는 중에도 뒤로 나갈 길을 연다. 화면을 떠나면 effect 정리가 찾기를 취소한다 (20초 전에 막히는 문제) */}
        <Stack.Screen name="subject-search" options={{ title: '주인공 찾기' }} />
        <Stack.Screen name="subject" options={{ title: '주인공' }} />
        <Stack.Screen name="subject-confirm" options={{ title: '주인공 확인' }} />
        <Stack.Screen name="pick-subject" options={{ title: '직접 고르기' }} />
        <Stack.Screen name="analyzing" options={{ title: '사진 고르는 중', headerBackVisible: false, gestureEnabled: false }} />
        {/* 스와이프로 기간 화면에 돌아가면 옛 추천 결과와 어긋나므로 막는다 (QA-043). 기간과 주인공은 grid의 버튼으로 바꾼다 */}
        <Stack.Screen name="grid" options={{ title: '12개월', headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="month/[month]" options={{ title: '사진 바꾸기' }} />
        {/* 흐름의 한 단계라 모달이 아니라 일반 화면으로 쌓는다. 모달 안에서 미리보기로 가면 내리기 제스처와 겹친다 */}
        <Stack.Screen name="design" options={{ title: '꾸미기' }} />
        <Stack.Screen name="preview" options={{ title: '미리보기' }} />
        <Stack.Screen name="export" options={{ title: '인쇄 파일' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
