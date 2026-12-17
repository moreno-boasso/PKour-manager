export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type CommunityItemStatus = 'pending' | 'approved' | 'ended' | 'rejected';

export interface AdminUser {
  userId: string;
  email: string;
}

export interface Pagination {
  total: number;
  limit: number;
  offset: number;
}

export interface PaginatedResponse<T> {
  pagination: Pagination;
  data: T[];
}

export interface AdminSpot {
  id: number;
  nome: string;
  posizione: { lat: number; lon: number };
  status: ModerationStatus;
  rejection_reason?: string | null;
  tipo: string | null;
  foto_principale_url: string | null;
}

export interface AdminSpotDetail {
  id: number;
  nome: string;
  posizione: { lat: number; lon: number };
  descrizione: string | null;
  tipo: string | null;
  status: ModerationStatus;
  rejection_reason?: string | null;
  features: string[];
  created_at?: string | null;
  visitatori_count: number;
  foto: SpotPhoto[];
  aggiunto_da: SpotUser | null;
  recensioni: SpotReview[];
  segnalazioni: SpotReport[];
  rating: { qualita_avg: number | null; sicurezza_avg: number | null; count?: number } | null;
}

export interface SpotPhoto {
  id: number;
  url: string;
  descrizione?: string | null;
  status?: 'pending' | 'approved';
  created_at: string;
}

export interface SpotUser {
  user_id: string;
  nome: string | null;
  username: string | null;
  avatar_url?: string | null;
}

export interface SpotReview {
  user: SpotUser;
  qualita: number;
  sicurezza: number;
  commento: string | null;
  status: ModerationStatus;
  created_at: string;
}

export interface SpotReport {
  user: SpotUser;
  motivo: string;
  descrizione: string | null;
  created_at: string;
}

export interface Trick {
  id: string;
  nome: string;
  difficolta: string;
  video_url: string | null;
  thumbnail_url: string | null;
  tags: string[];
  required: string[];
  /** Media utilità tutorial (1–5), da TrickRating */
  utilita_tutorial_avg?: number | null;
  /** Media difficoltà percepita (1–5) */
  difficolta_percepita_avg?: number | null;
  rating_count?: number;
  /** true se utilita_tutorial_avg ≤ 3 con almeno 1 voto */
  low_utilita?: boolean;
  /** valorizzato solo dopo PATCH manager */
  ratings_cleared?: number;
}

export interface ManagerReview {
  spot_id: number;
  spot_nome: string;
  user_id: string;
  user_nome: string | null;
  user_username: string | null;
  user_avatar_url: string | null;
  qualita: number;
  sicurezza: number;
  commento: string | null;
  status: ModerationStatus;
  created_at: string;
}

export interface ManagerReport {
  id: number;
  spot_id: number;
  spot_nome: string;
  reported_by_user_id: string;
  user_nome: string | null;
  user_username: string | null;
  motivo: string;
  descrizione: string | null;
  status: string;
  created_at: string;
}

export interface ManagerPhoto {
  id: number;
  spot_id: number;
  spot_nome: string;
  url: string;
  uploaded_by_user_id: string | null;
  user_nome: string | null;
  user_username: string | null;
  status: ModerationStatus;
  created_at: string;
}

export interface ManagerStats {
  pending_spots: number;
  pending_reviews: number;
  pending_photos: number;
  pending_reports: number;
  pending_events: number;
  pending_jams?: number;
  pending_abuse_reports: number;
  open_bug_reports?: number;
}

export type BugReportArea =
  | 'add_spot'
  | 'auth'
  | 'community'
  | 'created_spots'
  | 'donate'
  | 'edit_spot'
  | 'events'
  | 'generic'
  | 'home'
  | 'jams'
  | 'map'
  | 'onboarding'
  | 'profile'
  | 'reported_spots'
  | 'settings'
  | 'spot_detail'
  | 'spots'
  | 'trick_attempts'
  | 'trick_detail'
  | 'tricks'
  | 'visited_spots';

export interface BugReport {
  id: number;
  message: string;
  area: BugReportArea | string;
  device_info: string;
  app_version: string;
  reporter_name: string;
  reporter_user_id: string | null;
  reporter: {
    id: string | null;
    username: string | null;
    nome: string | null;
    avatar_url: string | null;
  };
  status: 'open' | 'resolved' | string;
  created_at: string;
}

export interface AdminCommunityCreator {
  id: string;
  username: string | null;
  nome: string | null;
  avatar_url: string | null;
}

export type AbuseReportTargetType = 'spot' | 'event' | 'jam' | 'user';
export type AbuseReportStatus = 'pending' | 'reviewed';

export interface AbuseReportSnapshot {
  nome?: string | null;
  label?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  creator?: AdminCommunityCreator | null;
  creator_user_id?: string | null;
}

export interface AbuseReport {
  id: number;
  target_type: AbuseReportTargetType;
  target_id: string;
  reason: string;
  description: string | null;
  snapshot: AbuseReportSnapshot;
  reporter_user_id: string;
  reporter: AdminCommunityCreator;
  status: AbuseReportStatus;
  created_at: string;
  reviewed_at: string | null;
}

export interface TopReportedUser {
  user_id: string;
  username: string | null;
  nome: string | null;
  avatar_url: string | null;
  report_count: number;
  pending_count: number;
}

export type CommunityBanSeverity = 'light' | 'medium' | 'permanent';

export interface AdminUserSearchHit {
  id: string;
  username: string | null;
  nome: string | null;
  avatar_url: string | null;
}

export interface CommunityBan {
  id: number;
  user_id: string;
  severity: CommunityBanSeverity;
  reason: string | null;
  starts_at: string;
  ends_at: string | null;
  created_by_admin_id: string;
  created_at: string;
  revoked_at: string | null;
  is_active: boolean;
  user: AdminCommunityCreator;
}

export interface AdminCommunityLocation {
  id: number | null;
  spot_id: number | null;
  nome: string | null;
  address?: string | null;
  lat: number;
  lon: number;
  is_primary?: boolean;
  sort_order?: number;
  /** Linked spot info (detail only). */
  tipo?: string | null;
  foto_principale_url?: string | null;
}

/** Optional event category API values. */
export type AdminEventCategory =
  | 'competition'
  | 'training'
  | 'workshop'
  | 'show'
  | 'open_gym'
  | 'jam';

export interface AdminEvent {
  id: number;
  nome: string;
  note: string | null;
  starts_at: string;
  ends_at: string;
  status: CommunityItemStatus;
  rejection_reason?: string | null;
  link_evento: string | null;
  banner_url: string | null;
  contatto: string | null;
  costo_amount: number | null;
  costo_currency: string | null;
  costo_label: string | null;
  category?: AdminEventCategory | string | null;
  created_at: string;
  updated_at?: string;
  creator: AdminCommunityCreator;
  location_primary: AdminCommunityLocation | null;
  interested_count: number;
  locations?: AdminCommunityLocation[];
}

export interface AdminJam {
  id: number;
  nome: string;
  note: string | null;
  starts_at: string;
  ends_at: string;
  status: CommunityItemStatus;
  rejection_reason?: string | null;
  created_at: string;
  updated_at?: string;
  creator: AdminCommunityCreator;
  location_primary: AdminCommunityLocation | null;
  participants_count: number;
  locations?: AdminCommunityLocation[];
}

// ── Crescita utenti ─────────────────────────────────────────────
export type UserGrowthGranularity = 'day' | 'week' | 'month' | 'year';

export interface UserGrowthPeriod {
  current: number;
  previous: number;
}

export interface UserGrowthPoint {
  bucket: string;
  new_users: number;
  cumulative: number;
}

export interface UserGrowthResponse {
  granularity: UserGrowthGranularity;
  summary: {
    total: number;
    periods: Record<UserGrowthGranularity, UserGrowthPeriod>;
  };
  series: UserGrowthPoint[];
}

// ── Creazione evento (manager) ──────────────────────────────────
export interface CreateEventLocationInput {
  spot_id?: number | null;
  nome?: string | null;
  address?: string | null;
  lat?: number;
  lon?: number;
  is_primary: boolean;
}

export interface CreateEventBody {
  nome: string;
  note?: string | null;
  starts_at: string;
  ends_at: string;
  link_evento?: string | null;
  contatto: string;
  costo_amount?: number | null;
  costo_currency?: string | null;
  costo_label?: 'FREE' | 'PAID' | null;
  category?: AdminEventCategory | null;
  locations: CreateEventLocationInput[];
}

// ── Spot nella viewport della mappa (payload minimo) ────────────
export interface MapSpot {
  id: number;
  nome: string;
  tipo: string | null;
  lat: number;
  lon: number;
}

export interface MapBounds {
  sw_lat: number;
  sw_lon: number;
  ne_lat: number;
  ne_lon: number;
}
