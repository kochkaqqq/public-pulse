/* DTOs mirroring PulseApiNet8 (JSON property casing preserved from the API). */

export interface WorkerDTO {
  Id: number;
  Name: string;
}

/** Mirrors Domain.DTO.Clients.ClientSelectionDTO (GET /Clients/GetSelectionDTOList). */
export interface ClientSelectionDTO {
  ClientId: number;
  Name: string;
}

export interface ClientListElementDTO {
  ClientId: number;
  Name: string;
  Contact: string | null;
  ParentId: number | null;
  IsArchive: boolean;
}

/** Mirrors Domain.enums.ClientSortField. The backend has no JsonStringEnumConverter,
    so enums are serialized as numbers. Values are the C# enum indices:
    ClientId=0, Name=1, Address=2, Contact=3, EMail=4, Phone=5, CreatedDate=6. */
export enum ClientSort {
  ClientId = 0,
  Name = 1,
  Address = 2,
  Contact = 3,
  EMail = 4,
  Phone = 5,
  CreatedDate = 6,
}

/** .NET Tuple<IEnumerable<ClientListElementDTO>, int> is serialized as a
    JSON object { Item1: [...], Item2: total }, NOT an array. Keys stay
    PascalCase after normalizeKeys (first letter uppercased). */
export type ClientGetListResponse = { Item1: ClientListElementDTO[]; Item2: number };

/* --------------------- Client detail & list sorting --------------------- */

export interface ClientSummary {
  ClientId: number;
  Name: string;
}

/** Mirrors the serialized Domain.Client returned by GET /Clients/GetClient. */
export interface ClientDetailsDTO {
  ClientId: number;
  Name: string;
  Address: string;
  Contact: string;
  Email: string | null;
  Phone: string;
  InternalInfo: string | null;
  AdditionalInfo: string | null;
  CreatedDate: string | null;
  ParentId: number | null;
  Parent: ClientSummary | null;
  Children: ClientSummary[] | null;
}

/** Mirrors Domain.enums.RequestSortField (no JsonStringEnumConverter -> numbers). */
export enum RequestSort {
  Date = 0,
  ReasonRequest = 1,
  Status = 2,
}

/** Mirrors Domain.enums.ExperienceSortField (numbers). */
export enum ExperienceSort {
  Date = 0,
  StartTime = 1,
  ReportState = 2,
}

export type RequestGetListResponse = { Item1: RequestListElementDTO[]; Item2: number };
export type ExperienceGetListResponse = { Item1: ExperienceListElementDTO[]; Item2: number };

export interface RequestFilterPayload {
  ClientId?: number | null;
  Status?: number | null;
  FromDate?: string | null;
  ToDate?: string | null;
  SearchText?: string;
  SearchMode?: number;
  WorkerId?: number | null;
}

export interface ExperienceFilterPayload {
  Client?: { ClientId: number; Name: string } | null;
  Request?: { RequestId: number; Name: string } | null;
  ReportState?: number | null;
  FromDate?: string | null;
  ToDate?: string | null;
  Workers?: { Id: number; Name: string }[];
  SearchText?: string;
  SearchMode?: number;
}

export interface RequestListElementDTO {
  RequestId: number;
  Date: string | null;
  ClientName: string | null;
  ReasonRequest: string | null;
  Status: number | null;
}

export interface ExperienceListElementDTO {
  ExperienceId: number;
  Date: string | null;
  ClientName: string | null;
  ReasonRequest: string | null;
  StartTime: string | null;
  TimeEnd: string | null;
  WorkerList: string | null;
  WorkPlan: string | null;
  DoneWork: string | null;
  ReportState: number | null;
  UsedMaterials: string | null;
  IsAnyMediaFiles: boolean;
  MediaFilesLinks: string[] | null;
  ReportId?: number | null;
  MyTimeStart?: string | null;
  MyTimeEnd?: string | null;
  HasActiveDowntime?: boolean;
  ActiveDowntimeReason?: string | null;
  ActiveDowntimeId?: number | null;
  IsMyExperience?: boolean;
}

export interface ReportListDTO {
  ReportId: number;
  Worker: string | null;
  ClientName: string | null;
  Date: string | null;
  MediaCount: number;
  IsWorkDone: boolean;
}

/* ------------------------- Experience details ------------------------- */

export interface ClientDTO {
  ClientId: number;
  Name: string;
  Address: string;
  Contact: string;
  Email: string | null;
  Phone: string;
}

export interface RequestDTO {
  RequestId: number;
  Client: ClientDTO | null;
  Date: string | null;
  ReasonRequest: string | null;
  NecessaryFunds: string | null;
  Status: number | null;
  IsFileAttached: boolean;
}

/** Full request details as returned by GET /Requests/GetRequest (serialized Request entity). */
export interface RequestDetailsDTO {
  RequestId: number;
  Client: { ClientId: number; Name: string } | null;
  Date: string | null;
  ReasonRequest: string | null;
  NecessaryFunds: string | null;
  Manager: { ManagerId: number; Name: string } | null;
  InternalInfo: string | null;
  Status: number;
  WorkResultType: number;
  DocumentId: number | null;
  Document: DocumentDTO | null;
  IsFileAttached: boolean;
  Files: DocumentDTO[] | null;
}

export interface ExperienceWorkerDTO {
  WorkerId: number;
  Name: string;
  Description: string | null;
}

export interface ExperienceCheckListItemDTO {
  CheckListItemId: number;
  Name: string;
  ValueType: 'Bool' | 'Float' | 'String' | string;
  Value: string | null;
  Notes?: string | null;
  EquipmentValues?: (string | null)[] | null;
}

export interface ExperienceCheckListDTO {
  CheckListId: number;
  ExperienceId: number;
  EquipmentWorkedCount?: number;
  EquipmentNames?: string[] | null;
  Items: ExperienceCheckListItemDTO[] | null;
}

export const ExperienceDifficultyType = {
  Simple: 0,
  Medium: 1,
  Complex: 2,
  Commissioning: 3,
} as const;

export type ExperienceDifficultyType = typeof ExperienceDifficultyType[keyof typeof ExperienceDifficultyType];

export interface ExperienceDTO {
  ExperienceId: number;
  Date: string | null;
  WorkPlan: string | null;
  DifficultyType?: ExperienceDifficultyType | null;
  DoneWork: string | null;
  UsedMaterials: string | null;
  IsWorkDone: boolean;
  RemainWork: string | null;
  IsWorkPlaceClean: boolean;
  IsTaskAccepted: boolean;
  TimeStart: string | null;
  TimeEnd: string | null;
  ReportState: number | null;
  ReportId: number | null;
  Request: RequestDTO | null;
  Workers: ExperienceWorkerDTO[] | null;
  CheckList: ExperienceCheckListDTO | null;
  WorkerReportInfos?: WorkerReportInfoDTO[] | null;
}

export interface DocumentDTO {
  DocumentId: number;
  Title: string;
  Extension: string;
  FileLink: string;
}

/* ------------------------------ Report -------------------------------- */

export interface MediaFileDTO {
  Name: string;
  Description: string;
  MimeType: string;
  FileLink: string;
}

export interface WorkerDowntimeDTO {
  Id: number;
  ExperienceId: number;
  WorkerId: number;
  TimeStart: string;
  TimeEnd: string | null;
  Reason: string;
  Comment: string | null;
  DurationMinutes?: number | null;
}

export interface WorkerReportInfoDTO {
  ExperienceId?: number;
  ReportId?: number;
  WorkerId: number;
  Worker: WorkerDTO | null;
  Latitude: number | null;
  Longitude: number | null;
  Location: string | null;
  TimeStart: string;
  TimeEnd: string | null;
  Downtimes?: WorkerDowntimeDTO[] | null;
}

export interface ReportReviewDTO {
  ReportReviewId: number;
  ReportId: number;
  Status: 'Approved' | 'Revision';
  Comment: string;
  CreatedAt: string;
}

export interface ReportDTO {
  ReportId: number;
  ExperienceId: number;
  Date: string | null;
  StartTime: string | null;
  EndTime: string | null;
  UsedMaterials: string | null;
  DoneWork: string | null;
  IsWorkDone: boolean;
  RemainWork: string | null;
  FutureEquipment: string | null;
  IsWorkplaceClean: boolean;
  IsWorkAccept: boolean;
  ManagerComment: string | null;
  Status: number | null;
  MediaFiles: MediaFileDTO[] | null;
  WorkerReportInfos: WorkerReportInfoDTO[] | null;
  ReportReview: ReportReviewDTO | null;
}

export interface UploadMediaResult {
  Name: string;
  Description: string;
  MimeType: string;
  FileLink: string;
  Size: number;
}
