/**
 * Typed client for the administrative API.
 *
 * One place where every administrative request is described, so a page never
 * hand-builds a URL. Responses mirror the backend exactly: where the API returns
 * a paginated envelope, the type says so, and there is no client-side filtering
 * or aggregation pretending to be server work.
 *
 * Nothing here decides authority. The backend re-checks every permission on
 * every request; the types simply describe what comes back.
 */

import { api } from "./api";

/* ------------------------------------------------------------------ */
/* Shared shapes                                                       */
/* ------------------------------------------------------------------ */

export interface Page<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_previous: boolean;
}

export type AdminRole =
  | "super_admin"
  | "admin"
  | "verification_officer"
  | "marketplace_ops"
  | "support_officer"
  | "analyst";

export type UserRole = "farmer" | "trader" | "admin";

/** Build a query string, dropping empty values so URLs stay clean and shareable. */
export function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const rendered = search.toString();
  return rendered ? `?${rendered}` : "";
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export interface AdminStats {
  total_users: number;
  active_farmers: number;
  active_traders: number;
  total_trades: number;
  verified_traders: number;
  pending_verifications: number;
  suspended_accounts: number;
  active_bids: number;
  open_expressions: number;
  open_reports: number;
  deltas: {
    window_days: number;
    new_users: number;
    new_farmers: number;
    new_traders: number;
    new_bids: number;
    new_expressions: number;
    traders_verified: number;
  };
  recent_users: RecentUser[];
  generated_at: string;
}

export interface RecentUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
  is_active: boolean;
  suspended: boolean;
}

export interface SystemHealth {
  database: string;
  database_healthy: boolean;
  database_error: string | null;
  last_scrape: string | null;
  scrape_stale: boolean;
  hours_since_scrape: number | null;
  rates_tracked: number;
  api: string;
  api_healthy: boolean;
  checked_at: string;
}

export type AttentionSeverity = "critical" | "high" | "normal" | "low";

export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  title: string;
  description: string;
  count: number | null;
  href: string;
  action: string;
}

export interface ActivityEntry {
  id: string;
  created_at: string;
  action: string;
  actor_email: string | null;
  actor_role: string | null;
  entity_type: string | null;
  entity_id: string | null;
  outcome: string;
  reason: string | null;
}

export interface ActivitySeries {
  days: string[];
  series: {
    farmers: number[];
    traders: number[];
    bids: number[];
    expressions: number[];
  };
  labels: Record<"farmers" | "traders" | "bids" | "expressions", string>;
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export interface TraderSummary {
  id: string;
  store_name: string;
  verified: boolean;
  verification_status: VerificationStatus;
  zone: string | null;
  /** Only present on the detail response. */
  bid_count?: number;
}

export interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
  admin_role: AdminRole | null;
  admin_role_label: string | null;
  is_active: boolean;
  suspended: boolean;
  suspended_at: string | null;
  suspension_reason: string | null;
  suspension_expires_at: string | null;
  two_factor_enabled: boolean;
  created_at: string;
  avatar_url: string | null;
  trader: TraderSummary | null;
}

export interface AdminUserDetail extends AdminUser {
  expression_count: number;
  history: {
    id: string;
    created_at: string;
    action: string;
    actor_email: string | null;
    outcome: string;
    reason: string | null;
  }[];
}

export interface UserListParams {
  search?: string;
  role?: UserRole;
  status?: "active" | "suspended" | "deactivated";
  admin_role?: AdminRole;
  registered_from?: string;
  registered_to?: string;
  sort?: "created_at" | "email" | "role" | "name";
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

/* ------------------------------------------------------------------ */
/* Traders / verification                                              */
/* ------------------------------------------------------------------ */

export type VerificationStatus = "pending" | "in_review" | "needs_info" | "approved" | "rejected";

export interface AdminTrader {
  id: string;
  user_id: string;
  store_name: string;
  verified: boolean;
  verification_status: VerificationStatus;
  verification_note: string | null;
  verified_at: string | null;
  zone: string | null;
  address: string | null;
  business_type: string | null;
  created_at: string;
  account: {
    name: string | null;
    email: string;
    is_active: boolean;
    suspended: boolean;
    created_at: string;
  } | null;
}

export interface AdminTraderDetail extends AdminTrader {
  bid_count: number;
  decisions: {
    id: string;
    created_at: string;
    action: string;
    actor_email: string | null;
    reason: string | null;
  }[];
}

/* ------------------------------------------------------------------ */
/* Listings & trading                                                  */
/* ------------------------------------------------------------------ */

export interface AdminListing {
  id: string;
  public_id: string;
  commodity: string;
  bid_price_per_kg: number;
  image_url: string | null;
  created_at: string;
  active_until: string | null;
  is_active: boolean;
  expression_count: number;
  trader: {
    id: string;
    store_name: string;
    verified: boolean;
    zone: string | null;
    email: string | null;
    user_id: string | null;
  } | null;
}

export interface AdminListingDetail extends AdminListing {
  moderation_history: {
    id: string;
    created_at: string;
    action: string;
    actor_email: string | null;
    reason: string | null;
  }[];
}

export interface AdminExpression {
  id: string;
  created_at: string;
  status: "pending" | "contacted" | "transacted" | "declined";
  yield_qty_kg: number;
  message_count: number;
  farmer: { id: string; email: string; name: string | null; suspended: boolean } | null;
  bid: {
    id: string;
    public_id: string;
    commodity: string;
    bid_price_per_kg: number;
  } | null;
}

export interface AdminExpressionDetail extends AdminExpression {
  message_count_note: string;
  moderation_history: {
    id: string;
    created_at: string;
    action: string;
    actor_email: string | null;
    reason: string | null;
  }[];
}

export interface MarketplaceCategory {
  commodity: string;
  bid_count: number;
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export type ReportStatus = "open" | "investigating" | "awaiting_info" | "resolved" | "closed";
export type ReportSeverity = "low" | "normal" | "high" | "critical";

export interface AdminReport {
  id: string;
  created_at: string;
  updated_at: string;
  category: string;
  subject_type: string;
  subject_id: string;
  description: string;
  status: ReportStatus;
  severity: ReportSeverity;
  resolution: string | null;
  resolved_at: string | null;
  reporter: { id: string; email: string } | null;
  assigned_to: { id: string; email: string } | null;
}

export interface ReportSubject {
  type: string;
  id: string;
  label: string;
  href: string | null;
  email?: string;
  role?: string;
  suspended?: boolean;
  verified?: boolean;
  verification_status?: string;
  commodity?: string;
  price_per_kg?: number;
  active_until?: string | null;
  status?: string;
  quantity_kg?: number;
}

export interface AdminReportDetail extends AdminReport {
  subject: ReportSubject | null;
  notes: {
    id: string;
    body: string;
    is_internal: boolean;
    created_at: string;
    author_id: string | null;
  }[];
  allowed_transitions: ReportStatus[];
}

/* ------------------------------------------------------------------ */
/* Support (help-widget inbox)                                         */
/* ------------------------------------------------------------------ */

export type SupportStatus = "open" | "answered" | "closed";

export type SupportTopic =
  | "cannot_sign_in"
  | "lost_data"
  | "two_factor_problem"
  | "listing_or_trade_problem"
  | "other";

export const SUPPORT_TOPIC_LABELS: Record<SupportTopic, string> = {
  cannot_sign_in: "I can't sign in to my account",
  lost_data: "I lost my app data",
  two_factor_problem: "My 2FA / recovery code isn't working",
  listing_or_trade_problem: "Problem with a listing or trade",
  other: "Something else",
};

export interface SupportReply {
  id: string;
  body: string;
  email_sent: boolean;
  created_at: string;
  author_id: string | null;
}

export interface SupportTicketSummary {
  id: string;
  created_at: string;
  updated_at: string;
  contact_email: string;
  topic: SupportTopic;
  message: string;
  status: SupportStatus;
  /** True when the contact address resolved to a real account. */
  linked: boolean;
  replies_count: number;
}

export interface SupportAccountSummary {
  id: string;
  email: string;
  name: string | null;
  role: string;
  two_factor_enabled: boolean;
  suspended: boolean;
  deleted: boolean;
  href: string | null;
}

export interface SupportTicketDetail extends SupportTicketSummary {
  replies: SupportReply[];
  allowed_status_transitions: SupportStatus[];
  account: SupportAccountSummary | null;
}

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

export interface PlatformSetting {
  key: string;
  value: unknown;
  value_type: "string" | "integer" | "boolean" | "json";
  category: string;
  description: string;
  is_public: boolean;
  version: number;
  updated_at: string;
  updated_by: string | null;
}

export interface FeatureFlag {
  key: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  updated_at: string;
  updated_by: string | null;
}

export interface EmergencyControl {
  key: string;
  label: string;
  effect: string;
  active: boolean;
  activated_at: string | null;
  expires_at: string | null;
  reason: string | null;
}

/* ------------------------------------------------------------------ */
/* Staff                                                               */
/* ------------------------------------------------------------------ */

export interface StaffMember {
  user_id: string;
  email: string;
  name: string | null;
  is_active: boolean;
  suspended: boolean;
  admin_role: AdminRole | null;
  admin_role_label: string | null;
  granted_at: string | null;
  note: string | null;
  permissions: string[];
}

export interface StaffRole {
  value: AdminRole;
  label: string;
  permissions: string[];
  permission_count: number;
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export interface AuditEntry {
  id: string;
  created_at: string;
  action: string;
  outcome: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  entity_type: string | null;
  entity_id: string | null;
  reason: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  context: Record<string, unknown> | null;
  request_id: string | null;
  ip_address: string | null;
}

export interface AuditParams {
  action?: string;
  actor?: string;
  entity_type?: string;
  entity_id?: string;
  outcome?: "success" | "failure" | "denied";
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

/* ------------------------------------------------------------------ */
/* Announcements                                                       */
/* ------------------------------------------------------------------ */

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: "all" | "farmers" | "traders" | "admins";
  audience_label: string;
  severity: "info" | "warning" | "critical";
  published: boolean;
  published_at: string | null;
  recipient_count: number;
  created_at: string;
  created_by: string | null;
}

export interface AudienceOption {
  audience: Announcement["audience"];
  label: string;
  recipient_count: number;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  status?: string;
  created_at?: string;
  href: string;
}

export interface SearchGroup {
  type: "user" | "trader" | "listing" | "audit_log";
  label: string;
  items: SearchItem[];
}

export interface SearchResults {
  query: string;
  groups: SearchGroup[];
  total: number;
}

/* ------------------------------------------------------------------ */
/* Scraper health                                                      */
/* ------------------------------------------------------------------ */

export interface ScraperState {
  last_success_at: string | null;
  last_failure_at: string | null;
  consecutive_failures: number;
  total_successes: number;
  total_failures: number;
  circuit_breaker: {
    state: "closed" | "open" | "half_open" | string;
    failure_count: number;
    failure_threshold: number;
    reset_timeout: number;
    last_failure_at: string | null;
  };
}

export interface CommodityFreshness {
  status: "fresh" | "stale" | "no_data" | string;
  scraped_at: string | null;
  hours_since?: number;
  is_stale: boolean;
}

export interface ScraperHealth {
  scrapers: Record<string, ScraperState>;
  data_freshness: Record<string, CommodityFreshness>;
}

/* ------------------------------------------------------------------ */
/* App reviews & ratings                                               */
/* ------------------------------------------------------------------ */

export interface ReviewAuthor {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
}

/** One element of the recent list on the summary endpoint. */
export interface ReviewComment {
  id: string;
  overall_rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
  user: ReviewAuthor;
}

export interface ReviewsSummary {
  total: number;
  /** Mean of all ratings, rounded to 2dp; null when nobody has rated yet. */
  average: number | null;
  distribution: { 1: number; 2: number; 3: number; 4: number; 5: number };
  recent: ReviewComment[];
  generated_at: string;
}

/* ------------------------------------------------------------------ */
/* Client                                                              */
/* ------------------------------------------------------------------ */

export const adminApi = {
  /* ---- overview ---- */
  getStats: () => api.get<AdminStats>("/admin/stats"),
  getHealth: () => api.get<SystemHealth>("/admin/health"),
  getAttention: () => api.get<{ items: AttentionItem[]; generated_at: string }>("/admin/attention"),
  getActivity: (limit = 25) =>
    api.get<{ items: ActivityEntry[]; total: number }>(`/admin/activity${query({ limit })}`),
  getActivitySeries: (days = 30) =>
    api.get<ActivitySeries>(`/admin/activity-series${query({ days })}`),
  getScraperHealth: () => api.get<ScraperHealth>("/admin/scraper-health"),

  /* ---- users ---- */
  listUsers: (params: UserListParams = {}) =>
    api.get<Page<AdminUser>>(`/admin/users${query(params as Record<string, string | number>)}`),
  getUser: (id: string) => api.get<AdminUserDetail>(`/admin/users/${id}`),
  suspendUser: (id: string, body: { reason: string; duration_days?: number | null }) =>
    api.post<{ id: string; suspended: boolean; suspended_at: string; suspension_expires_at: string | null; reason: string }>(
      `/admin/users/${id}/suspend`,
      body,
    ),
  restoreUser: (id: string, body: { reason?: string } = {}) =>
    api.post<{ id: string; suspended: boolean; is_active: boolean }>(`/admin/users/${id}/restore`, body),
  deactivateUser: (id: string, body: { reason: string }) =>
    api.post<{ id: string; is_active: boolean; suspended: boolean }>(`/admin/users/${id}/deactivate`, body),
  sendRecoveryCode: (id: string) =>
    api.post<{ message: string; expires_at: string }>(`/admin/users/${id}/send-recovery-code`),
  userExportUrl: (id: string) => `/api/admin/users/${id}/export`,

  /* ---- traders ---- */
  listTraders: (
    params: {
      verified?: boolean;
      verification_status?: VerificationStatus;
      zone?: string;
      search?: string;
      sort?: "created_at" | "store_name" | "zone";
      order?: "asc" | "desc";
      page?: number;
      page_size?: number;
    } = {},
  ) => api.get<Page<AdminTrader>>(`/admin/traders${query(params as Record<string, string | number | boolean>)}`),
  getTrader: (id: string) => api.get<AdminTraderDetail>(`/admin/traders/${id}`),
  listZones: () => api.get<{ zones: { zone: string; count: number }[] }>("/admin/traders/zones"),
  verifyTrader: (id: string, body: { note?: string } = {}) =>
    api.patch<AdminTrader>(`/admin/traders/${id}/verify`, body),
  rejectTrader: (id: string, body: { reason: string }) =>
    api.patch<AdminTrader>(`/admin/traders/${id}/reject`, body),
  requestTraderInfo: (id: string, body: { note: string }) =>
    api.patch<AdminTrader>(`/admin/traders/${id}/request-info`, body),
  unverifyTrader: (id: string, body: { reason: string }) =>
    api.patch<AdminTrader>(`/admin/traders/${id}/unverify`, body),
  updateTrader: (id: string, body: { store_name?: string; zone?: string; address?: string; reason?: string }) =>
    api.patch<AdminTrader>(`/admin/traders/${id}`, body),

  /* ---- listings ---- */
  listListings: (
    params: {
      commodity?: string;
      state?: "active" | "expired" | "all";
      verified_only?: boolean;
      search?: string;
      sort?: "created_at" | "bid_price_per_kg" | "active_until";
      order?: "asc" | "desc";
      page?: number;
      page_size?: number;
    } = {},
  ) => api.get<Page<AdminListing>>(`/admin/listings${query(params as Record<string, string | number | boolean>)}`),
  getListing: (id: string) => api.get<AdminListingDetail>(`/admin/listings/${id}`),
  deactivateListing: (id: string, body: { reason: string }) =>
    api.post<{ id: string; is_active: boolean; active_until: string }>(`/admin/listings/${id}/deactivate`, body),
  restoreListing: (id: string, body: { days?: number; reason?: string }) =>
    api.post<{ id: string; is_active: boolean; active_until: string }>(`/admin/listings/${id}/restore`, body),
  marketplaceCategories: () =>
    api.get<{ categories: MarketplaceCategory[]; note: string }>("/admin/marketplace/categories"),

  /* ---- trading ---- */
  listTrading: (
    params: {
      status?: AdminExpression["status"];
      commodity?: string;
      sort?: "created_at" | "yield_qty_kg";
      order?: "asc" | "desc";
      page?: number;
      page_size?: number;
    } = {},
  ) => api.get<Page<AdminExpression>>(`/admin/trading${query(params as Record<string, string | number>)}`),
  getTradingRecord: (id: string) => api.get<AdminExpressionDetail>(`/admin/trading/${id}`),
  declineExpression: (id: string, body: { reason: string }) =>
    api.post<{ id: string; status: string }>(`/admin/trading/${id}/decline`, body),

  /* ---- reports ---- */
  listReports: (
    params: {
      status?: ReportStatus;
      category?: string;
      severity?: ReportSeverity;
      assigned_to_me?: boolean;
      page?: number;
      page_size?: number;
    } = {},
  ) => api.get<Page<AdminReport>>(`/admin/reports${query(params as Record<string, string | number | boolean>)}`),
  reportsSummary: () =>
    api.get<{ by_status: Record<string, number>; open_by_severity: Record<string, number> }>(
      "/admin/reports/summary",
    ),
  getReport: (id: string) => api.get<AdminReportDetail>(`/admin/reports/${id}`),
  updateReportStatus: (id: string, body: { status: ReportStatus; resolution?: string; reason?: string }) =>
    api.post<{ id: string; status: ReportStatus; resolution: string | null }>(
      `/admin/reports/${id}/status`,
      body,
    ),
  assignReport: (id: string, body: { assigned_to?: string | null; reason?: string }) =>
    api.post<{ id: string; assigned_to: string | null }>(`/admin/reports/${id}/assign`, body),
  addReportNote: (id: string, body: { body: string }) =>
    api.post<{ id: string; report_id: string; created_at: string }>(`/admin/reports/${id}/notes`, body),

  /* ---- support (help-widget inbox) ---- */
  listSupportTickets: (
    params: {
      status?: SupportStatus;
      search?: string;
      page?: number;
      page_size?: number;
    } = {},
  ) => api.get<Page<SupportTicketSummary>>(`/admin/support${query(params as Record<string, string | number | boolean>)}`),
  supportSummary: () => api.get<{ by_status: Record<string, number> }>("/admin/support/summary"),
  getSupportTicket: (id: string) => api.get<SupportTicketDetail>(`/admin/support/${id}`),
  replySupportTicket: (
    id: string,
    body: { body: string; email_copy: boolean },
  ) =>
    api.post<{ id: string; ticket_id: string; status: SupportStatus; email_sent: boolean; created_at: string }>(
      `/admin/support/${id}/reply`,
      body,
    ),
  setSupportTicketStatus: (id: string, body: { status: SupportStatus; reason: string }) =>
    api.post<{ id: string; status: SupportStatus }>(`/admin/support/${id}/status`, body),

  /* ---- app reviews & ratings ---- */
  reviewsSummary: () => api.get<ReviewsSummary>("/reviews/summary"),

  /* ---- settings & flags ---- */
  listSettings: () => api.get<{ items: PlatformSetting[] }>("/admin/settings"),
  updateSetting: (key: string, body: { value: unknown; expected_version?: number; reason?: string }) =>
    api.patch<{ key: string; value: unknown; version: number; updated_at: string }>(
      `/admin/settings/${encodeURIComponent(key)}`,
      body,
    ),
  listFeatures: () => api.get<{ items: FeatureFlag[] }>("/admin/features"),
  updateFeature: (key: string, body: { enabled: boolean; reason?: string }) =>
    api.patch<{ key: string; enabled: boolean; updated_at: string }>(
      `/admin/features/${encodeURIComponent(key)}`,
      body,
    ),

  /* ---- emergency ---- */
  listEmergency: () => api.get<{ items: EmergencyControl[] }>("/admin/emergency"),
  setEmergency: (key: string, body: { active: boolean; reason?: string; expires_in_minutes?: number }) =>
    api.post<{
      key: string;
      active: boolean;
      reason: string | null;
      activated_at: string | null;
      expires_at: string | null;
    }>(`/admin/emergency/${encodeURIComponent(key)}`, body),

  /* ---- staff ---- */
  listStaff: () =>
    api.get<{ items: StaffMember[]; usable_super_admins: number; current_user_id: string }>("/admin/staff"),
  listStaffRoles: () => api.get<{ roles: StaffRole[] }>("/admin/staff/roles"),
  listStaffCandidates: (search = "") =>
    api.get<{ items: { id: string; email: string; name: string | null }[] }>(
      `/admin/staff/candidates${query({ search })}`,
    ),
  grantRole: (userId: string, body: { admin_role: AdminRole; note?: string }) =>
    api.post<{ user_id: string; admin_role: AdminRole; changed: boolean }>(`/admin/staff/${userId}`, body),
  revokeRole: (userId: string, body: { reason: string }) =>
    api.post<{ user_id: string; revoked: boolean }>(`/admin/staff/${userId}/revoke`, body),

  /* ---- reports → assignment ---- */
  /** Assignee options live under /admin/reports on reports.manage (see
   *  routers/admin/reports.py): roles without admins.manage must still be able
   *  to populate the assignment dropdown. */
  listReportAssignees: () =>
    api.get<{
      items: { id: string; email: string; name: string | null; admin_role: AdminRole }[];
      current_user_id: string;
    }>("/admin/reports/assignee-options"),

  /* ---- audit ---- */
  listAudit: (params: AuditParams = {}) =>
    api.get<Page<AuditEntry>>(`/admin/audit${query(params as Record<string, string | number>)}`),
  listAuditActions: () => api.get<{ actions: string[] }>("/admin/audit/actions"),
  auditExportUrl: (params: AuditParams = {}) =>
    `/api/admin/audit/export${query(params as Record<string, string | number>)}`,

  /* ---- announcements ---- */
  listAnnouncements: (params: { status?: "all" | "draft" | "published"; page?: number; page_size?: number } = {}) =>
    api.get<Page<Announcement>>(`/admin/announcements${query(params as Record<string, string | number>)}`),
  listAudiences: () => api.get<{ items: AudienceOption[] }>("/admin/announcements/audiences"),
  createAnnouncement: (body: {
    title: string;
    body: string;
    audience: Announcement["audience"];
    severity: Announcement["severity"];
  }) => api.post<Announcement>("/admin/announcements", body),
  publishAnnouncement: (id: string) => api.post<Announcement>(`/admin/announcements/${id}/publish`),
  deleteAnnouncement: (id: string) => api.delete<{ id: string; deleted: boolean }>(`/admin/announcements/${id}`),

  /* ---- search ---- */
  search: (q: string, signal?: AbortSignal) =>
    api.get<SearchResults>(`/admin/search${query({ q })}`, undefined, signal),
};

export type AdminApi = typeof adminApi;
