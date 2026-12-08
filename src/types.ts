export type RegistrationStatus = 'قيد المراجعة' | 'مقبول' | 'مرفوض';
export type RegistrationType = 'INDIVIDUAL' | 'TEAM';
export type ArtifactStatus = 'NOT_GENERATED' | 'GENERATED';

export interface SiteSettings {
  id: string;
  registration_open_at: string;
  registration_close_at: string;
  registration_enabled: boolean;
  competition_start_at: string;
  competition_end_at: string;
  countdown_enabled: boolean;
  team_min_members: number;
  team_max_members: number;
  updated_at: string;
}

export interface Participant {
  id: string;
  registration_number: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  age: number;
  gender: string;
  wilaya: string;
  municipality: string;
  phone: string;
  email: string | null;
  education_level: string | null;
  institution: string | null;
  specialty: string | null;
  professional_status: string | null;
  cybersecurity_experience: boolean;
  skill_level: string | null;
  previous_competitions: boolean;
  interests: string[];
  technical_skills: string | null;
  personal_bio: string | null;
  identity_document_type: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_authorization_url: string | null;
  photography_consent: boolean;
  privacy_consent: boolean;
  registration_status: RegistrationStatus;
  registration_type: RegistrationType;
  team_id: string | null;
  is_team_leader: boolean;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  team_registration_number: string;
  team_name: string;
  team_description: string | null;
  leader_id: string | null;
  registration_status: RegistrationStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParticipantDocument {
  id: string;
  participant_id: string;
  document_type: string;
  storage_path: string;
  status: 'RECEIVED' | 'VERIFIED' | 'REJECTED';
  created_at: string;
  updated_at: string;
}

export interface CertificateRecord {
  id: string;
  participant_id: string;
  certificate_number: string;
  status: ArtifactStatus;
  storage_path: string | null;
  template_version: string | null;
  generated_at: string | null;
  generated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BadgeRecord {
  id: string;
  participant_id: string;
  badge_number: string;
  status: ArtifactStatus;
  storage_path: string | null;
  template_version: string | null;
  generated_at: string | null;
  generated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlacementField {
  x: number;
  y: number;
  size: number;
}

export interface DesignTemplate {
  id: string;
  template_type: 'CERTIFICATE' | 'BADGE';
  template_name: string;
  storage_path: string;
  placement_config: Record<string, PlacementField>;
  is_active: boolean;
  version: string;
  created_at: string;
  updated_at: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  display_order: number;
  is_active: boolean;
}

export interface ProgramItem {
  id: string;
  event_date: string;
  event_time: string;
  title: string;
  description: string;
  display_order: number;
  is_active: boolean;
}

export interface ContentItem {
  content_key: string;
  content_value: { title?: string; body?: string; items?: string[]; email?: string; phone?: string; note?: string };
}

export interface MemberForm {
  first_name: string;
  last_name: string;
  birth_date: string;
  gender: string;
  phone: string;
  guardian_name: string;
  guardian_phone: string;
}
