import { router } from 'expo-router';

import { Button, Screen, Todo } from '@/src/components/ui';

/** 6단계: 템플릿·요일·공휴일·기념일 */
export default function DesignScreen() {
  return (
    <Screen title="디자인">
      <Todo>템플릿 3종 (minimal, fullbleed, polaroid), 글꼴 2종</Todo>
      <Todo>일요일/월요일 시작, 2027년 공휴일·대체공휴일, 주인공 생일 등 기념일</Todo>
      <Button label="미리보기" onPress={() => router.push('/preview')} />
    </Screen>
  );
}
