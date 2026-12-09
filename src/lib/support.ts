import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Alert, Linking, Platform, Share } from 'react-native';

/** 문의 받는 메일 주소. 설정 화면이 없어서 홈 아래 버튼으로만 연결한다 */
export const SUPPORT_EMAIL = 'tfather1988@gmail.com';
const SUBJECT = '[또 한 살] 문의';

/**
 * 메일 본문 아래쪽에 붙이는 기기 정보. 사진이나 사용자 식별 정보는 넣지 않는다.
 * 사용자가 메일 앱에서 직접 보내는 내용이라 앱이 따로 수집하지 않는다.
 */
function deviceInfoLines(): string[] {
  const version = Constants.expoConfig?.version ?? '알 수 없음';
  const build = Constants.platform?.ios?.buildNumber ?? '알 수 없음';
  const os = Platform.OS === 'ios' ? `iOS ${Platform.Version}` : Platform.OS;
  const model = Device.modelName ?? '알 수 없음';
  return [`앱 버전: ${version}`, `빌드 번호: ${build}`, `운영체제: ${os}`, `기기: ${model}`];
}

/** mailto 주소. 제목과 본문은 URL 인코딩해서 줄바꿈과 한글이 깨지지 않게 한다 */
export function buildSupportUrl(): string {
  const body = ['', '', '', '---', ...deviceInfoLines()].join('\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body)}`;
}

/**
 * 메일 앱을 연다. 메일 앱이 없거나 열지 못하면 주소를 보여 주고,
 * 공유 시트로 넘겨서 거기서 복사하거나 다른 앱으로 보낼 수 있게 한다.
 */
export async function openSupportMail(): Promise<void> {
  try {
    await Linking.openURL(buildSupportUrl());
  } catch {
    Alert.alert(
      '메일 앱을 열지 못했어요',
      `아래 주소로 직접 보내 주세요.\n${SUPPORT_EMAIL}`,
      [
        { text: '닫기', style: 'cancel' },
        { text: '주소 공유하기', onPress: () => Share.share({ message: SUPPORT_EMAIL }).catch(() => {}) },
      ],
    );
  }
}
