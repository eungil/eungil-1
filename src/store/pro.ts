import { create } from 'zustand';

import {
  type BuyResult,
  buyPro,
  fetchProEntitlement,
  listenPurchaseUpdates,
  loadProPrice,
  readProCache,
  restorePro,
  writeProCache,
} from '@/src/lib/purchase';

/** 벽걸이 A4 가격을 스토어에서 못 받았을 때 보이는 대체 문구. 온보딩과 인쇄 파일 화면이 같이 쓴다 */
export const A4_PRICE_FALLBACK = '₩9,900';

/** checking: 아직 StoreKit에 묻지 못했다. 이때는 무료로 취급한다(내보내기 잠금) */
export type ProStatus = 'checking' | 'free' | 'pro';

type ProState = {
  status: ProStatus;
  /** 스토어가 준 현지화 가격. 없으면 null (화면은 대체 문구) */
  price: string | null;
  /** 구매, 복원 실패 안내 문구 */
  error: string | null;
  busy: boolean;
  hydrate: () => Promise<void>;
  buy: () => Promise<BuyResult>;
  restore: () => Promise<boolean>;
};

let started = false;

/**
 * 캐시 저장 실패(저장 공간 부족 등)는 결제 결과를 바꾸지 않는다.
 * 구매, 복원 성공 뒤의 부수 작업이라 실패해도 status는 그대로 두고, 다음 실행 때 StoreKit 판정으로 다시 맞춘다.
 */
const saveCache = (pro: boolean) => writeProCache(pro).catch(() => {});

export const usePro = create<ProState>((set, get) => ({
  status: 'checking',
  price: null,
  error: null,
  busy: false,

  /** 앱 시작 때 한 번. 캐시로 먼저 보여 주고, StoreKit 판정으로 바로잡는다 */
  hydrate: async () => {
    if (started) return;
    started = true;
    if (await readProCache()) set({ status: 'pro' });
    listenPurchaseUpdates(() => set({ status: 'pro', error: null }));
    try {
      const pro = await fetchProEntitlement();
      set({ status: pro ? 'pro' : 'free' });
      await saveCache(pro);
    } catch {
      // 스토어 조회 실패: 캐시가 pro였으면 그대로 두고, 아니면 무료로 본다
      set((s) => ({ status: s.status === 'checking' ? 'free' : s.status }));
    }
    loadProPrice()
      .then((price) => set({ price }))
      .catch(() => {});
  },

  buy: async () => {
    if (get().busy) return 'failed';
    set({ busy: true, error: null });
    try {
      const result = await buyPro();
      if (result === 'paid') {
        // 구매는 이미 성공했다. 캐시 저장이 실패해도 'paid'로 돌려 PDF 생성을 이어 간다
        set({ status: 'pro' });
        await saveCache(true);
      } else if (result === 'pending') {
        set({ error: '구매 승인을 기다리고 있어요. 승인되면 자동으로 열려요.' });
      } else if (result === 'failed') {
        set({ error: '구매를 완료하지 못했어요. 결제는 되지 않았어요. 잠시 후 다시 시도해 주세요.' });
      }
      return result;
    } catch {
      set({ error: '스토어에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
      return 'failed';
    } finally {
      set({ busy: false });
    }
  },

  restore: async () => {
    if (get().busy) return false;
    set({ busy: true, error: null });
    try {
      const pro = await restorePro();
      await saveCache(pro);
      set({ status: pro ? 'pro' : 'free', error: pro ? null : '복원할 구매를 찾지 못했어요.' });
      return pro;
    } catch {
      set({ error: '구매 내역을 가져오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' });
      return false;
    } finally {
      set({ busy: false });
    }
  },
}));
