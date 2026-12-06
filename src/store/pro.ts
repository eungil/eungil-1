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

/** checking: 아직 StoreKit에 묻지 못했다. 이때는 무료로 취급한다(워터마크, 내보내기 잠금) */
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
      await writeProCache(pro);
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
        await writeProCache(true);
        set({ status: 'pro' });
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
      await writeProCache(pro);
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
