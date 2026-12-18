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
  /**
   * range 안 사진을 표본 추출해 자주 나오는 얼굴·반려동물 묶음을 사진 수 순으로 돌려준다.
   * 같은 range와 limit이면 캐시나 실행 중인 찾기에 합류한다.
   * keep은 이 달력이 고른 주인공 id다. 이번 찾기에 안 맞아도 keep의 고정된 주인공은 결과 끝에 붙는다.
   */
  detectSubjects(range: DateRange, limit: number, jobId: string, keep: string[]): Promise<Subject[]>;
  /** 같은 range와 limit으로 도는 찾기의 jobId (없으면 null). 합류한 화면이 진행률 이벤트를 받을 때 쓴다 */
  currentSubjectJob(range: DateRange, limit: number): Promise<string | null>;
  /** 고른 주인공을 고정한다. 다음 찾기에서 id가 유지되고 빠지지 않는다 */
  pinSubjects(ids: string[]): Promise<void>;
  /**
   * 지운 달력이 고른 주인공 id를 놓는다. 주인공 기록과 썸네일 파일을 지우고, 지운 id를 담은 기간 캐시를 무효화한다.
   * ids는 다른 저장 달력이 쓰지 않는 것만 보낸다(앱 쪽 storage.ts가 거른다). 실패해도 달력 삭제는 성공으로 본다.
   */
  releaseSubjects(ids: string[]): Promise<void>;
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
   * 같은 레이아웃 코드로 그린 미리보기 PNG (file://). 가로 1000px, 워터마크 없음 (무료와 Pro 공통).
   */
  renderPreview(projectJson: string, pageIndex: number): Promise<string>;
  /** 분석 캐시(얼굴 벡터, 점수, 주인공)와 썸네일을 지운다 */
  clearCache(): Promise<void>;
  cancel(jobId: string): Promise<void>;
}

export default requireNativeModule<CalendarCoreModule>('CalendarCore');
