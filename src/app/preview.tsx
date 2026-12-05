import { router } from 'expo-router';

import { Button, Screen, Todo } from '@/src/components/ui';

/** 미리보기: Swift renderPreview로 그린 페이지를 넘겨 본다 */
export default function PreviewScreen() {
  return (
    <Screen title="미리보기">
      <Todo>renderPreview(projectJson, pageIndex) PNG 페이지 넘김, 재단선·안전영역 토글</Todo>
      <Button label="인쇄 파일 만들기" onPress={() => router.push('/export')} />
    </Screen>
  );
}
