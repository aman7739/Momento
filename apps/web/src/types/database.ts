export type UserRole = 'photographer' | 'guest';

export type EventStatus = 'active' | 'closed' | 'archived';
export type MemberStatus = 'pending' | 'active' | 'revoked' | 'left';
export type PhotoProcStatus = 'uploaded' | 'queued' | 'processing' | 'done' | 'failed';
export type MatchStatus = 'auto' | 'review' | 'accepted' | 'rejected';
export type MatchSource = 'automatic' | 'photographer' | 'guest_report';
export type JobType = 'detect' | 'enroll' | 'match' | 'cleanup';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface Profile {
  id: string; // matches auth.users.id
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface Event {
  id: string;
  owner_id: string;
  name: string;
  event_date: string | null;
  code_expires_at: string | null;
  status: EventStatus;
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
