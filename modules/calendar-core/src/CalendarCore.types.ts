/** 'YYYY-MM-DD' (한국 시간 Asia/Seoul 기준. 사진 날짜와 달력 격자도 같은 기준) */
export type ISODate = string;

/** PhotoKit의 PHAsset.localIdentifier */
export type AssetId = string;

export type PhotoAccess = 'full' | 'limited' | 'denied';

export type DateRange = { from: ISODate; to: ISODate };

export type ScanSummary = {
  /** 필터를 통과한 사진 수 */
  total: number;
  /** from이 속한 달부터 12개월 각각의 사진 수 */
  perMonth: number[];
};

export type SubjectKind = 'person' | 'pet';

/**
 * 사람을 묶은 방식. detectSubjects 결과의 선택 필드다(값이 없으면 알 수 없음).
 * faceGroup: iOS 27 FaceGroupAnalyzer로 묶음
 * legacy: 지금 방식(iOS 27 미만, 또는 결과 없음)
 * legacyAfterError: FaceGroupAnalyzer가 실패하거나 시간 초과해서 지금 방식으로 돌아감
 */
export type SubjectGrouping = 'faceGroup' | 'legacy' | 'legacyAfterError';

export type Subject = {
  id: string;
  kind: SubjectKind;
  /** 이 주인공이 나온 사진 수 */
  count: number;
  /** 후보 카드용 얼굴 썸네일 (file://) */
  thumbUri: string;
  /** 선택 필드. 사람을 묶은 방식 (detectSubjects에만 붙는다, 화면 표시는 아직 없음) */
  grouping?: SubjectGrouping;
};

export type SubjectMode = 'child' | 'couple' | 'family' | 'pet' | 'me';

export type RankRequest = DateRange & {
  subjectIds: string[];
  mode: SubjectMode;
};

export type Pick = {
  assetId: AssetId;
  score: number;
  /** 사람이 읽을 수 있는 선정 이유, 예: '즐겨찾기', '주인공 얼굴 선명' */
  reasons: string[];
};

export type MonthPick = {
  /** 1~12 */
  month: number;
  /** 점수순 후보, 최대 5장. 0번이 대표 */
  picks: Pick[];
  warning?: 'no-subject-photos' | 'no-photos';
};

export type Asset = {
  id: AssetId;
  date: ISODate;
  thumbUri: string;
  width: number;
  height: number;
};

export type ListQuery = {
  month: number;
  year: number;
  /** 마지막 추천(rankMonths)의 주인공 사진 전체로 거른다. subjectId가 있으면 무시 */
  subjectOnly: boolean;
  /**
   * 있으면 그 주인공이 나온 사진만 돌려준다 (F-11). 마지막 rankMonths 결과 기준.
   * 그 주인공이 없거나 rankMonths를 아직 안 했으면 빈 목록.
   */
  subjectId?: string;
  offset: number;
  limit: number;
};

/** [x, y, width, height], 원본 기준 0~1 비율 */
export type Crop = [number, number, number, number];

export type PageSpec = {
  /** 'b5'는 무료 B5(182x257), 'wall-a4'는 Pro A4(210x297). Swift Renderer가 허용하는 판형은 이 둘뿐이다 */
  preset: 'wall-a4' | 'b5' | 'wall-a3' | 'desk';
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMm: number;
  /** 페이지 안에서 사진이 차지하는 영역(mm) */
  photoWidthMm: number;
  photoHeightMm: number;
};

export type PrintCheck = { dpi: number; level: 'ok' | 'warn' | 'bad' };

export type RenderResult = { uri: string; pages: number; warnings: string[] };

export type Holiday = { date: ISODate; label: string };

export type ProgressEvent = { jobId: string; done: number; total: number };

export type CalendarCoreModuleEvents = {
  onScanProgress: (e: ProgressEvent) => void;
  onAnalyzeProgress: (e: ProgressEvent) => void;
  onRenderProgress: (e: ProgressEvent) => void;
};

export type CalendarCoreErrorCode =
  | 'PERMISSION_DENIED'
  | 'ICLOUD_DOWNLOAD_FAILED'
  | 'OUT_OF_MEMORY'
  | 'CANCELLED'
  | 'IMAGE_DECODE_FAILED'
  | 'ERR_FONT_MISSING'
  | 'NOT_IMPLEMENTED';

/** Swift 예외의 code(예: 'ERR_CANCELLED')를 명세의 오류 코드로 바꾼다 */
export function errorCode(e: unknown): CalendarCoreErrorCode | null {
  const raw = `${(e as { code?: string })?.code ?? ''} ${(e as Error)?.message ?? ''}`.toUpperCase();
  if (raw.includes('CANCEL')) return 'CANCELLED';
  if (raw.includes('PERMISSION')) return 'PERMISSION_DENIED';
  if (raw.includes('CLOUD')) return 'ICLOUD_DOWNLOAD_FAILED';
  if (raw.includes('MEMORY')) return 'OUT_OF_MEMORY';
  if (raw.includes('IMAGE_DECODE')) return 'IMAGE_DECODE_FAILED';
  if (raw.includes('FONT_MISSING')) return 'ERR_FONT_MISSING';
  if (raw.includes('NOT_IMPLEMENTED') || raw.includes('NOT IMPLEMENTED')) return 'NOT_IMPLEMENTED';
  return null;
}
