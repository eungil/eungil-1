import { router } from 'expo-router';
import { Text } from 'react-native';

import { Button, colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 3단계: 사진 연도와 달력 연도 */
export default function RangeScreen() {
  const { photoRange, calendarYear } = useProject((s) => s.project);

  return (
    <Screen title="어느 해 사진으로 만들까요?">
      <Text style={{ fontSize: 16, color: colors.ink }}>
        {photoRange.from.slice(0, 4)}년 사진으로 {calendarYear}년 달력을 만들어요.
      </Text>
      <Todo>사진 연도·달력 연도·시작 월 선택 (setPhotoRange)</Todo>
      <Button label="사진 고르기 시작" onPress={() => router.replace('/analyzing')} />
    </Screen>
  );
}
