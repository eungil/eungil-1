import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { colors } from '@/src/components/ui';

/**
 * 옛 버전(빌드 10 이하)이 저장한 주인공 썸네일 주소를 새 폴더 주소로 바꾼다.
 * 네이티브가 열릴 때 파일을 Application Support로 옮기므로(REV-1218-01), 프로젝트에 남은 옛 주소도 이 경로를 가리켜야 한다.
 */
export function currentThumbUri(uri: string | null | undefined): string | null | undefined {
  return uri?.replace('/Library/Caches/CalendarCore/subjects/', '/Library/Application%20Support/CalendarCore/subjects/');
}

/**
 * 썸네일 이미지. 얼굴 썸네일 파일이 없거나(옛 버전 이전 실패, 지워짐) 못 읽으면(손상)
 * 빈 칸 대신 사람 실루엣을 보여 준다.
 * 실패한 주소를 state에 기억하므로 주소가 바뀌면 자동으로 다시 시도한다.
 */
export function Thumb({
  uri: rawUri,
  style,
  round = false,
}: {
  uri: string | null | undefined;
  style?: StyleProp<ViewStyle>;
  /** 얼굴처럼 원형으로 자를 때 실루엣도 원형으로 맞춘다 */
  round?: boolean;
}) {
  const uri = currentThumbUri(rawUri);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = !uri || failedUri === uri;

  return (
    <View style={[style, styles.box, round && styles.round]}>
      {failed ? (
        <Silhouette />
      ) : (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          onError={() => setFailedUri(uri)}
        />
      )}
    </View>
  );
}

/** 기본 아이콘: 머리와 어깨를 색 면으로 그린다 */
function Silhouette() {
  return (
    <View style={styles.fallback} accessible={false}>
      <View style={styles.head} />
      <View style={styles.shoulders} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', backgroundColor: colors.soft },
  round: { borderRadius: 999 },
  fallback: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'flex-end' },
  head: { width: '34%', aspectRatio: 1, borderRadius: 999, backgroundColor: colors.line, marginBottom: '6%' },
  shoulders: { width: '66%', height: '30%', borderTopLeftRadius: 999, borderTopRightRadius: 999, backgroundColor: colors.line },
});
