import { NativeModule, requireNativeModule } from 'expo';

import type {
  Asset,
  AssetId,
  CalendarCoreModuleEvents,
  Crop,
  DateRange,
  ListQuery,
  MonthPick,
  PageSpec,
  PhotoAccess,
  PrintCheck,
  RankRequest,
  RenderResult,
  ScanSummary,
  Subject,
} from './CalendarCore.types';

/**
 * 사진 스캔·주인공 인식·점수 계산·PDF 렌더링을 맡는 Swift 모듈.
 * 사진 원본은 이 경계를 넘지 않는다. JS로는 사진 ID, 점수, 썸네일 경로만 넘어온다.
 * 명세: 기획서 '세부 기획' 탭의 'Swift 모듈 API 명세'.
 */
declare class CalendarCoreModule extends NativeModule<CalendarCoreModuleEvents> {
  requestPhotoAccess(): Promise<PhotoAccess>;
  scanLibrary(range: DateRange, jobId: string): Promise<ScanSummary>;
  /** range 안 사진을 표본 추출해 자주 나오는 얼굴·반려동물 묶음을 사진 수 순으로 돌려준다 */
  detectSubjects(range: DateRange, limit: number, jobId: string): Promise<Subject[]>;
  registerSubject(assetIds: AssetId[]): Promise<Subject>;
  rankMonths(req: RankRequest, jobId: string): Promise<MonthPick[]>;
  listAssets(query: ListQuery): Promise<Asset[]>;
  prepareOriginal(assetId: AssetId): Promise<{ uri: string; width: number; height: number }>;
  checkPrint(assetId: AssetId, crop: Crop, page: PageSpec): Promise<PrintCheck>;
  /**
   * projectJson은 src/lib/render.ts의 renderPayload()가 만든 JSON 문자열
   * (CalendarProject + 공휴일). 0번 페이지가 표지, 1~12번이 달.
   */
  renderPdf(projectJson: string, page: PageSpec, jobId: string): Promise<RenderResult>;
  /**
   * 같은 레이아웃 코드로 그린 미리보기 PNG (file://).
   * watermark가 true면 무료 미리보기: 가로 720px + 대각선 "또 한 살 미리보기" 워터마크.
   * false면 가로 1000px, 워터마크 없음 (Pro).
   */
  renderPreview(projectJson: string, pageIndex: number, watermark: boolean): Promise<string>;
  /** 분석 캐시(얼굴 벡터, 점수, 주인공)와 썸네일을 지운다 */
  clearCache(): Promise<void>;
  cancel(jobId: string): Promise<void>;
}

export default requireNativeModule<CalendarCoreModule>('CalendarCore');
