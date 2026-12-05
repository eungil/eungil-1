import { errorCode } from '@/modules/calendar-core';

const MESSAGES = {
  PERMISSION_DENIED: '사진 접근 권한이 없어요. 설정에서 사진 접근을 허용해 주세요.',
  ICLOUD_DOWNLOAD_FAILED: 'iCloud에서 사진을 받지 못했어요. 와이파이 연결을 확인하고 다시 시도해 주세요.',
  OUT_OF_MEMORY: '메모리가 부족해요. 다른 앱을 닫고 다시 시도해 주세요.',
  NOT_IMPLEMENTED: '이 기능은 아직 준비 중이에요.',
} as const;

/** Swift 오류를 사용자 문구로 바꾼다. 취소(CANCELLED)와 알 수 없는 오류는 기본 문구 */
export function koreanError(e: unknown, fallback = '잠시 후 다시 시도해 주세요.'): string {
  const code = errorCode(e);
  if (code && code !== 'CANCELLED' && code in MESSAGES) return MESSAGES[code as keyof typeof MESSAGES];
  return fallback;
}
