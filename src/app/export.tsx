import { Text } from 'react-native';

import { colors, Screen, Todo } from '@/src/components/ui';
import { useProject } from '@/src/store/project';

/** 7~8단계: 인쇄 사양 선택, 프리플라이트, PDF 내보내기 */
export default function ExportScreen() {
  const page = useProject((s) => s.project.page);

  return (
    <Screen title="인쇄 파일">
      <Text style={{ fontSize: 15, color: colors.ink, lineHeight: 22 }}>
        {page.widthMm}×{page.heightMm}mm · 재단 여백 사방 {page.bleedMm}mm · 300dpi PDF
      </Text>
      <Todo>판형·인쇄소 프리셋 선택, checkPrint로 해상도 검사</Todo>
      <Todo>인앱 결제 → renderPdf → expo-sharing 공유 시트, 사양서 복사</Todo>
    </Screen>
  );
}
