import { File, Paths } from 'expo-file-system';
import * as StoreReview from 'expo-store-review';

/**
 * 리뷰 요청 상태는 앱 설치당 한 번만 쓴다. 문서 폴더의 review.json에 둔다.
 * (Zustand persist는 쓰지 않으므로, 프로젝트별 JSON에 넣으면 달력을 새로 만들 때마다 다시 묻게 된다)
 *   shares     PDF 공유 시트를 띄운 횟수
 *   requested  리뷰 창을 띄웠는지
 */
type ReviewState = { shares: number; requested: boolean };

const flagFile = () => new File(Paths.document, 'review.json');

async function readState(): Promise<ReviewState> {
  try {
    const f = flagFile();
    if (!f.exists) return { shares: 0, requested: false };
    const data = JSON.parse(await f.text()) as Partial<ReviewState>;
    return { shares: typeof data.shares === 'number' ? data.shares : 0, requested: data.requested === true };
  } catch {
    return { shares: 0, requested: false };
  }
}

/**
 * PDF 공유 시트를 띄울 때마다 호출한다 (공유 시트가 닫힌 뒤).
 * expo-sharing은 취소와 전송을 구분해 알려 주지 않으므로, 두 번째로 띄운 사람을 만족한 사용자로 본다.
 * 한 번 만들고 취소한 사람에게는 묻지 않는다. 실패는 모두 조용히 무시한다.
 * isAvailableAsync가 false인 설치본(TestFlight 등)은 리뷰 창을 띄우지 않고 상태도 세우지 않는다. 배포본의 두 번째 공유 때 묻는다.
 */
export async function recordPdfShareOpened(): Promise<void> {
  try {
    const state = await readState();
    const shares = state.shares + 1;
    const ask = !state.requested && shares >= 2 && (await StoreReview.isAvailableAsync());
    await flagFile().write(JSON.stringify({ shares, requested: state.requested || ask }));
    if (ask) await StoreReview.requestReview();
  } catch {
    // 리뷰 요청은 부가 기능이라 실패해도 사용자 흐름을 막지 않는다
  }
}
