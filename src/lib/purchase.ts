import { File, Paths } from 'expo-file-system';
import {
  ErrorCode,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  type Purchase,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases as restoreNative,
} from 'expo-iap';

/**
 * Pro 평생 이용 상품 ID. App Store Connect에 같은 값으로 등록하고, 번들 ID가 확정되면 함께 확인한다.
 * 비소모성(평생 1회) 상품이라 구독이 아니다. 서버 없이 StoreKit 거래 내역으로만 판정한다.
 */
export const PRO_LIFETIME_ID = 'com.eungil.calendar.pro.lifetime';

/** 스토어에서 가격을 못 받았을 때만 쓰는 대체 문구 */
export const FALLBACK_PRICE = '9,900원';

export type BuyResult = 'paid' | 'pending' | 'cancelled' | 'failed';

let connection: Promise<unknown> | null = null;
let listening = false;
/** 진행 중인 구매의 결과를 기다리는 쪽. 리스너가 결과를 보내면 한 번 풀고 비운다 */
let pendingBuy: ((r: BuyResult) => void) | null = null;
/** 앱이 떠 있는 동안 Pro가 새로 확인되면 부르는 콜백 (hydrate가 등록) */
let onProChange: (() => void) | null = null;

function settleBuy(r: BuyResult) {
  const f = pendingBuy;
  pendingBuy = null;
  f?.(r);
}

/**
 * 구매 결과는 requestPurchase 반환값이 아니라 리스너로 온다(expo-iap 6.x: 반환은 dispatch 확인일 뿐).
 * 리스너는 연결 뒤 한 번만 단다. 거래는 여기서 finish 해서 iOS가 매 실행마다 재전송하지 않게 한다.
 */
function ensureListeners() {
  if (listening) return;
  listening = true;
  purchaseUpdatedListener((p) => {
    if (p.productId !== PRO_LIFETIME_ID) return;
    if (p.purchaseState === 'pending') {
      settleBuy('pending');
      return;
    }
    if (!isProPurchase(p)) return;
    finishTransaction({ purchase: p, isConsumable: false })
      .catch(() => {})
      .finally(() => {
        writeProCache(true).catch(() => {});
        onProChange?.();
        settleBuy('paid');
      });
  });
  purchaseErrorListener((e) => {
    settleBuy(e.code === ErrorCode.UserCancelled ? 'cancelled' : 'failed');
  });
}

/** StoreKit 연결은 한 번만 열고, 열리면 구매 리스너를 단다. 실패하면 다음 호출 때 다시 연다 */
function connect(): Promise<unknown> {
  if (!connection) {
    connection = initConnection()
      .then((v) => {
        ensureListeners();
        return v;
      })
      .catch((e: unknown) => {
        connection = null;
        throw e;
      });
  }
  return connection;
}

function isProPurchase(p: Purchase): boolean {
  return p.productId === PRO_LIFETIME_ID && p.purchaseState === 'purchased';
}

/** 스토어에서 현지화된 가격 문자열을 받는다. 못 받으면 null */
export async function loadProPrice(): Promise<string | null> {
  await connect();
  const products = await fetchProducts({ skus: [PRO_LIFETIME_ID], type: 'in-app' });
  return products?.find((p) => p.id === PRO_LIFETIME_ID)?.displayPrice ?? null;
}

/**
 * 기기의 StoreKit 거래 내역으로 Pro 여부를 판정한다.
 * Apple 계정에 묶인 구매라 앱 재설치, 기기 교체 뒤 '구매 복원'으로 다시 나온다.
 */
export async function fetchProEntitlement(): Promise<boolean> {
  await connect();
  const list = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
  return list.some(isProPurchase);
}

/** 구매 시트를 띄우고 결과를 돌려준다. 영수증은 서버로 보내지 않는다(서버 없음 원칙) */
export async function buyPro(): Promise<BuyResult> {
  await connect();
  return new Promise<BuyResult>((resolve, reject) => {
    pendingBuy = resolve;
    requestPurchase({ request: { apple: { sku: PRO_LIFETIME_ID } }, type: 'in-app' }).catch((e: unknown) => {
      pendingBuy = null;
      if ((e as { code?: string })?.code === ErrorCode.UserCancelled) resolve('cancelled');
      else reject(e);
    });
  });
}

/** '구매 복원'. Apple 계정의 구매 내역을 기기로 가져온 뒤 판정한다 */
export async function restorePro(): Promise<boolean> {
  await connect();
  await restoreNative();
  return fetchProEntitlement();
}

/**
 * 앱이 떠 있는 동안 들어오는 거래(승인 대기가 풀린 구매, 다른 기기 구매)를 처리한다.
 * 반환값은 구독 해제 함수다.
 */
export function listenPurchaseUpdates(onPro: () => void): () => void {
  onProChange = onPro;
  connect().catch(() => {});
  return () => {
    onProChange = null;
  };
}

// MARK: 캐시 (빠른 첫 화면용. 정본은 항상 StoreKit 판정이다)

const cacheFile = () => new File(Paths.document, 'pro.json');

export async function readProCache(): Promise<boolean> {
  try {
    const f = cacheFile();
    if (!f.exists) return false;
    const data = JSON.parse(await f.text()) as { pro?: boolean };
    return data.pro === true;
  } catch {
    return false;
  }
}

export async function writeProCache(pro: boolean): Promise<void> {
  await cacheFile().write(JSON.stringify({ pro }));
}
