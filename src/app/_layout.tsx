import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="subject" options={{ title: '주인공' }} />
        <Stack.Screen name="range" options={{ title: '사진 범위' }} />
        <Stack.Screen name="analyzing" options={{ title: '사진 고르는 중', headerBackVisible: false }} />
        <Stack.Screen name="grid" options={{ title: '12개월' }} />
        <Stack.Screen name="month/[month]" options={{ title: '사진 바꾸기' }} />
        <Stack.Screen name="design" options={{ title: '디자인' }} />
        <Stack.Screen name="preview" options={{ title: '미리보기' }} />
        <Stack.Screen name="export" options={{ title: '인쇄 파일' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
