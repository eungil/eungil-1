/**
 * PDF 내보내기 결제.
 * 기획: RevenueCat SDK로 1회 구매(비소모성 아님, 달력 1개당 1회). 가격은 열린 질문이라 아직 정하지 않았다.
 * RevenueCat 계정·상품 ID가 정해지면 `npx expo install react-native-purchases` 후 이 파일만 바꾼다.
 * 지금은 결제 없이 통과시킨다(개발·TestFlight용).
 */
export type PurchaseResult = 'paid' | 'already-paid' | 'cancelled';

const paidProjects = new Set<string>();

export async function purchaseExport(projectId: string): Promise<PurchaseResult> {
  if (paidProjects.has(projectId)) return 'already-paid';
  paidProjects.add(projectId);
  return 'paid';
}

/** 결제 후 PDF 생성이 실패하면 같은 프로젝트는 무료로 다시 만든다 */
export function isPaid(projectId: string): boolean {
  return paidProjects.has(projectId);
}

export async function restorePurchases(): Promise<void> {}
