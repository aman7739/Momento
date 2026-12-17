export type UserRole = 'photographer' | 'guest';

export type EventStatus = 'active' | 'closed' | 'archived';
export type MemberStatus = 'pending' | 'active' | 'revoked' | 'left';
export type PhotoProcStatus = 'uploaded' | 'queued' | 'processing' | 'done' | 'failed';
export type MatchStatus = 'auto' | 'review' | 'accepted' | 'rejected';
export type MatchSource = 'automatic' | 'photographer' | 'guest_report';
export type JobType = 'detect' | 'enroll' | 'match' | 'cleanup' | 'import_drive';
export type PhotoSourceType = 'upload' | 'gdrive';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';
export type EnrollmentStatus = 'pending' | 'complete' | 'failed' | 'withdrawn';

export interface Profile {
  id: string; // matches auth.users.id
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  phone_country_code?: string | null;
  phone_number?: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  owner_id: string;
  name: string;
  event_date: string | null;
  code_expires_at: string | null;
  status: EventStatus;
  retention_days?: number;
  expires_at: string | null;
  created_at: string;
}

export interface CreateEventResult {
  id: string;
  name: string;
  event_date: string | null;
  code_expires_at: string | null;
  plain_code: string;
  status: EventStatus;
  created_at: string;
}

export interface EventMember {
  id: string;
  event_id: string;
  user_id: string;
  status: MemberStatus;
  joined_at: string;
}

export interface EventMemberWithProfile extends EventMember {
  profiles?: Profile | null;
}

export interface JoinEventResult {
  event_id: string;
  event_name: string;
  status: MemberStatus;
  message: string;
}

export interface Consent {
  id: string;
  user_id: string;
  event_id: string;
  notice_version: string;
  consented_at: string;
  withdrawn_at: string | null;
}

export interface JoinAttempt {
  id: string;
  user_id: string;
  event_id: string | null;
  attempted_at: string;
  success: boolean;
}

export interface Photo {
  id: string;
  event_id: string;
  storage_path: string;       // originals/{event_id}/{photo_id}.{ext} or gdrive/{event_id}/{photo_id}
  thumbnail_path: string | null; // thumbs/{event_id}/{photo_id}.webp
  source_type?: PhotoSourceType;
  external_filename?: string | null;
  external_mime_type?: string | null;
  sha256_hash: string;        // hex — used for deduplication
  width: number | null;
  height: number | null;
  processing_status: PhotoProcStatus;
  created_at: string;
}

export type DriveSkippedCategory =
  | 'already_imported'
  | 'unsupported_format'
  | 'oversized'
  | 'failed';

export interface DriveImportSkippedItem {
  name: string;
  reason: string;
  category: DriveSkippedCategory;
  size_bytes?: number;
}

export interface DriveImportRecord {
  id: string;
  event_id: string;
  folder_id: string;
  folder_url: string;
  include_subfolders: boolean;
  status: JobStatus;
  total_found: number;
  processed_count: number;
  already_imported_count: number;
  unsupported_format_count: number;
  oversized_count: number;
  failed_count: number;
  skipped_files: DriveImportSkippedItem[];
  error: string | null;
  job_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnqueueDriveImportResult {
  success: boolean;
  import_id: string;
  job_id: string;
  event_id: string;
  folder_id: string;
  include_subfolders: boolean;
  status: JobStatus;
}

export interface JobPayload {
  photo_id?: string;
  enrollment_id?: string;
  user_id?: string;
  event_id?: string;
  [key: string]: unknown;
}

export interface Job {
  id: string;
  event_id: string;
  type: JobType;
  status: JobStatus;
  payload: JobPayload;
  attempts: number;
  run_after: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  created_at: string;
}

export interface SignedUploadUrlResult {
  photo_id: string;
  filename: string;
  storage_path: string;
  signed_url: string;
}

export interface CompletePhotoUploadParams {
  photoId: string;
  eventId: string;
  storagePath: string;
  sha256Hash: string;
  width?: number | null;
  height?: number | null;
}

export interface CompletePhotoUploadResult {
  success: boolean;
  duplicate: boolean;
  photo_id: string;
  job_id?: string;
}

export interface CompleteUploadItem {
  photo_id: string;
  storage_path: string;
  sha256_hash: string;
  width?: number | null;
  height?: number | null;
}

export interface CompleteUploadBatchResult {
  success: boolean;
  inserted_count: number;
  duplicate_count: number;
  total_processed: number;
}

export interface PhotoStats {
  total: number;
  uploaded: number;
  queued: number;
  processing: number;
  done: number;
  failed: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Face {
  id: string;
  event_id: string;
  photo_id: string;
  embedding: number[];      // float32[512]
  bbox: BoundingBox | null;
  quality_score: number | null; // 0.0 - 1.0
  matchable: boolean;       // false = low quality / profile angle
  model_version: string;    // "insightface-buffalo_l-v1"
  created_at: string;
}

export interface SavePhotoFacesResult {
  success: boolean;
  photo_id: string;
  job_id: string;
  faces_saved: number;
}

export interface Enrollment {
  id: string;
  user_id: string;
  event_id: string;
  status: EnrollmentStatus;
  created_at: string;
}

export interface EnrollmentEmbedding {
  id: string;
  enrollment_id: string;
  embedding: number[];
  quality_score: number | null;
  model_version: string;
  created_at: string;
}

export interface Match {
  id: string;
  enrollment_id: string;
  photo_id: string;
  face_id: string;
  event_id: string;
  similarity: number;
  status: MatchStatus;
  source: MatchSource;
  model_version: string;
  created_at: string;
}

export interface ConsentAndEnrollParams {
  eventId: string;
  noticeVersion?: string;
  selfiePaths: string[];
}

export interface ConsentAndEnrollResult {
  enrollment_id: string;
  event_id: string;
  user_id: string;
  job_id: string;
  status: EnrollmentStatus;
  selfie_count: number;
  notice_version: string;
}

export interface GuestEnrollmentStatusResult {
  event_id: string;
  user_id: string;
  has_consent: boolean;
  notice_version: string | null;
  consented_at: string | null;
  withdrawn_at: string | null;
  enrollment_id: string | null;
  status: EnrollmentStatus | 'none';
  created_at: string | null;
}

export interface MatchEnrollmentResult {
  success: boolean;
  enrollment_id: string;
  event_id: string;
  total_matches: number;
  auto_matches: number;
  review_matches: number;
  auto_threshold: number;
  review_threshold: number;
}

export interface MyPhotoItem {
  match_id: string;
  photo_id: string;
  storage_path: string;
  thumbnail_path: string;
  thumbnail_url?: string;
  thumbnail_expires_at?: string;
  source_type?: PhotoSourceType;
  external_filename?: string | null;
  status: 'auto' | 'accepted';
  created_at: string;
  photo_created_at?: string;
  width?: number | null;
  height?: number | null;
}

export interface GetMyPhotosResult {
  photos: MyPhotoItem[];
  next_cursor: string | null;
  has_more: boolean;
  total_count: number;
  error?: string;
}

export interface PhotoDownloadAccessResult {
  photo_id: string;
  event_id?: string;
  storage_path: string | null;
  source_type?: PhotoSourceType | null;
  external_filename?: string | null;
  external_mime_type?: string | null;
  allowed: boolean;
  error?: string;
}

export interface PhotoDownloadUrlResult {
  photo_id: string;
  original_url: string;
  expires_at: string;
  source_type?: PhotoSourceType;
  filename?: string;
  requires_auth_header?: boolean;
}

export interface ReportNotMeResult {
  success: boolean;
  match_id: string;
  status: 'rejected';
  calibrated_threshold?: number;
  demoted_count?: number;
}

export type InquiryType = 'missing_photo' | 'general';
export type InquiryStatus = 'open' | 'resolved' | 'dismissed';

export interface GuestInquiry {
  id: string;
  event_id: string;
  user_id: string;
  inquiry_type: InquiryType;
  message: string | null;
  status: InquiryStatus;
  created_at: string;
}

export interface SubmitInquiryResult {
  success: boolean;
  inquiry_id: string;
  event_id: string;
  inquiry_type: string;
}

export interface BatchDownloadProgress {
  total: number;
  completed: number;
  failed: number;
  isDownloading: boolean;
}

export interface AuditLog {
  id: string;
  event_id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ReviewQueueItem {
  match_id: string;
  photo_id: string;
  face_id: string;
  enrollment_id: string;
  guest_user_id: string;
  guest_name: string;
  guest_avatar_url: string | null;
  similarity: number;
  status: MatchStatus;
  created_at: string;
  storage_path: string;
  thumbnail_path: string;
  thumbnail_url?: string;
  original_url?: string;
  photo_width: number | null;
  photo_height: number | null;
  face_bbox: BoundingBox | null;
  face_quality: number | null;
}

export interface GetReviewQueueResult {
  items: ReviewQueueItem[];
  total_count: number;
  event_id: string;
  error?: string;
}

export interface ModerateMatchResult {
  success: boolean;
  match_id: string;
  status: MatchStatus;
  source: MatchSource;
  error?: string;
}

export interface WithdrawConsentResult {
  success: boolean;
  event_id: string;
  enrollment_id?: string;
  withdrawn_at: string;
  embeddings_deleted: number;
  matches_deleted: number;
  already_withdrawn?: boolean;
  error?: string;
}

export interface DeletionVerificationResult {
  is_clean: boolean;
  event_id: string;
  user_id: string;
  enrollment_id: string | null;
  embeddings_count: number;
  matches_count: number;
  consent_withdrawn: boolean;
  withdrawn_at: string | null;
  enrollment_status: EnrollmentStatus | null;
  error?: string;
}

export interface LeaveEventResult {
  success: boolean;
  event_id: string;
  status: 'left';
  biometrics_purged: boolean;
  error?: string;
}

export interface CloseEventResult {
  success: boolean;
  event_id: string;
  status: 'closed';
  error?: string;
}

export interface ReopenEventResult {
  success: boolean;
  event_id: string;
  status: 'active';
  error?: string;
}

export interface ArchiveEventResult {
  success: boolean;
  already_archived?: boolean;
  event_id: string;
  status: 'archived';
  job_id?: string;
  error?: string;
}

export interface PurgeEventDataResult {
  success: boolean;
  event_id: string;
  deleted_matches: number;
  deleted_embeddings: number;
  deleted_enrollments: number;
  deleted_faces: number;
  deleted_photos: number;
  error?: string;
}

export interface CheckExpiredEventsResult {
  archived_events_count: number;
  enqueued_jobs_count: number;
  timestamp: string;
  error?: string;
}

export interface AuditLogEntry {
  id: string;
  event_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_avatar: string | null;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GetAuditLogResult {
  entries: AuditLogEntry[];
  total_count: number;
  event_id: string;
  error?: string;
}

export interface EventComplianceSummary {
  event_id: string;
  event_name: string;
  status: EventStatus;
  retention_days: number;
  expires_at: string | null;
  created_at: string;
  days_remaining: number;
  hours_remaining: number;
  is_expired: boolean;
  total_members: number;
  consents_granted: number;
  consents_withdrawn: number;
  matches_auto: number;
  matches_accepted: number;
  matches_rejected: number;
  matches_review: number;
  photos_total: number;
  faces_total: number;
  audit_events_count: number;
  error?: string;
}

export interface UpcomingExpiryNotice {
  event_id: string;
  event_name: string;
  status: EventStatus;
  user_role: 'owner' | 'member';
  expires_at: string;
  retention_days: number;
  days_remaining: number;
  hours_remaining: number;
  is_expired: boolean;
}

export interface GetUpcomingExpiriesResult {
  upcoming_expiries: UpcomingExpiryNotice[];
  count: number;
  error?: string;
}

export interface SetRetentionPolicyResult {
  success: boolean;
  event_id: string;
  retention_days: number;
  expires_at: string;
  error?: string;
}

export interface ExportAuditTrailEntry {
  audit_id: string;
  timestamp: string;
  actor: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata: Record<string, unknown>;
}

export interface ExportAuditTrailResult {
  event_id: string;
  event_name: string;
  export_timestamp: string;
  exported_by: string;
  total_entries: number;
  audit_entries: ExportAuditTrailEntry[];
  error?: string;
}

export type BookingLeadStatus = 'new' | 'contacted' | 'booked' | 'archived';

export interface BookingLeadRecord {
  id: string;
  full_name: string;
  email: string | null;
  phone_country_code: string;
  phone_number: string;
  whatsapp_country_code: string | null;
  whatsapp_number: string | null;
  same_as_phone: boolean;
  event_location: string;
  event_date_text: string;
  event_type: string;
  price_range: string;
  status: BookingLeadStatus;
  created_at: string;
}

export interface SubmitBookingLeadParams {
  fullName: string;
  email?: string;
  phoneCountryCode: string;
  phoneNumber: string;
  sameAsPhone: boolean;
  whatsappCountryCode?: string;
  whatsappNumber?: string;
  eventLocation: string;
  eventDateText: string;
  eventType: string;
  priceRange: string;
}

export interface SubmitBookingLeadResult {
  success: boolean;
  lead_id: string;
  status: BookingLeadStatus;
}



