import { errorCode } from '@/modules/calendar-core';

const MESSAGES = {
  PERMISSION_DENIED: '사진 접근 권한이 없어요. 설정에서 사진 접근을 허용해 주세요.',
  ICLOUD_DOWNLOAD_FAILED: 'iCloud에서 사진을 받지 못했어요. 와이파이 연결을 확인하고 다시 시도해 주세요.',
  OUT_OF_MEMORY: '메모리가 부족해요. 다른 앱을 닫고 다시 시도해 주세요.',
  IMAGE_DECODE_FAILED: '사진 파일을 열 수 없어요. 다른 사진으로 바꿔 주세요.',
  ERR_FONT_MISSING: '앱에 글꼴 파일이 없어요. 앱을 다시 설치한 뒤 시도해 주세요.',
  NOT_IMPLEMENTED: '이 기능은 아직 준비 중이에요.',
} as const;

/**
 * IMAGE_DECODE_FAILED를 낸 페이지 이름('표지', '3월')을 메시지에서 꺼낸다.
 * Swift: "IMAGE_DECODE_FAILED: could not decode the photo for 3월"
 */
export function failedPageLabel(e: unknown): string | null {
  if (errorCode(e) !== 'IMAGE_DECODE_FAILED') return null;
  const m = /decode the photo for (\S+)/.exec(String((e as Error)?.message ?? ''));
  return m ? m[1] : null;
}

/** 실패한 페이지를 month 화면 파라미터로 바꾼다('표지' → 'cover', '3월' → '3'). 모르면 null */
export function failedMonthParam(e: unknown): string | null {
  const label = failedPageLabel(e);
  if (label === '표지') return 'cover';
  const m = /^(\d{1,2})월$/.exec(label ?? '');
  return m ? m[1] : null;
}

/** Swift 오류를 사용자 문구로 바꾼다. 취소(CANCELLED)와 알 수 없는 오류는 기본 문구 */
export function koreanError(e: unknown, fallback = '잠시 후 다시 시도해 주세요.'): string {
  const code = errorCode(e);
  if (code === 'IMAGE_DECODE_FAILED') {
    const label = failedPageLabel(e);
    return label
      ? `${label} 사진 파일을 열 수 없어요. 다른 사진으로 바꿔 주세요.`
      : '사진 파일을 열 수 없어요. 다른 사진으로 바꿔 주세요.';
  }
  if (code && code !== 'CANCELLED' && code in MESSAGES) return MESSAGES[code as keyof typeof MESSAGES];
  return fallback;
}
