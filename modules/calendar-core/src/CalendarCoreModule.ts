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
  detectSubjects(limit: number, jobId: string): Promise<Subject[]>;
  registerSubject(assetIds: AssetId[]): Promise<Subject>;
  rankMonths(req: RankRequest): Promise<MonthPick[]>;
  listAssets(query: ListQuery): Promise<Asset[]>;
  prepareOriginal(assetId: AssetId): Promise<{ uri: string; width: number; height: number }>;
  checkPrint(assetId: AssetId, crop: Crop, page: PageSpec): Promise<PrintCheck>;
  /** project는 src/types/project.ts의 CalendarProject를 JSON 문자열로 넘긴다 */
  renderPdf(projectJson: string, page: PageSpec, jobId: string): Promise<RenderResult>;
  renderPreview(projectJson: string, pageIndex: number): Promise<string>;
  cancel(jobId: string): Promise<void>;
}

export default requireNativeModule<CalendarCoreModule>('CalendarCore');
