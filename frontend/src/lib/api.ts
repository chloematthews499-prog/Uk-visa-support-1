/**
 * API client for UK Visas backend.
 */
import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

const TOKEN_KEY = "uk_visas_auth_token";

export async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, "");
}

export async function setToken(token: string): Promise<void> {
  await storage.secureSet(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await storage.secureRemove(TOKEN_KEY);
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { ...opts, headers });
  if (!res.ok) {
    let detail = `Request failed: ${res.status}`;
    try {
      const json = await res.json();
      detail = json.detail || detail;
    } catch {}
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export type VisaType = "skilled_worker" | "spouse" | "graduate" | "global_talent" | "student" | "other";
export type VisaTrack = "exceptional_talent" | "exceptional_promise";

export interface User {
  id: string;
  email: string;
  name?: string | null;
  is_premium: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Visa {
  id: string;
  visa_type: VisaType;
  visa_name?: string | null;
  visa_track?: VisaTrack | null;
  person?: string | null;
  country?: string | null;
  start_date: string;
  expiry_date: string;
  application_date?: string | null;
  grant_date?: string | null;
  visa_number?: string | null;
  notes?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface VisaStatus {
  days_remaining: number;
  progress: number;
  renewal_window_opens: string;
  renewal_window_open: boolean;
  renewal_days_until_open: number;
  risk: "low" | "medium" | "high" | "critical" | "expired";
  risk_label: string;
  is_expired: boolean;
}

export interface Trip {
  id: string;
  country: string;
  departure_date: string;
  return_date?: string | null;
  days_absent: number;
  reason?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  doc_type: string;
  file_base64?: string | null;
  notes?: string | null;
  expiry_date?: string | null;
  created_at: string;
}

export interface AbsenceStats {
  total_days_absent: number;
  last_12_months_days: number;
  last_5_years_days: number;
  max_rolling_12_months_days: number;
  worst_rolling_window?: {
    start: string | null;
    end: string | null;
    days: number;
  };
  ilr: {
    max_per_year: number;
    used: number;
    used_last_12_months?: number;
    remaining: number;
    on_track: boolean;
    worst_window_start?: string | null;
    worst_window_end?: string | null;
  };
  citizenship: {
    max_12_months: number;
    used_12_months: number;
    remaining_12_months: number;
    max_5_years: number;
    used_5_years: number;
    remaining_5_years: number;
    on_track: boolean;
  };
}

export interface EligibilityStats {
  has_visa: boolean;
  active_visa_type?: VisaType;
  active_visa_track?: VisaTrack | null;
  ilr_required_years?: number;
  uk_residence_start?: string;
  ilr_eligible_date?: string | null;
  ilr_days_remaining?: number | null;
  citizenship_eligible_date?: string | null;
  citizenship_days_remaining?: number | null;
}

export interface TimelineEvent {
  id: string;
  type: string;
  title: string;
  date: string;
  icon: string;
  completed: boolean;
  next_up?: boolean;
  person?: string | null;
  description?: string;
}

export interface Reminder {
  id: string;
  severity: "urgent" | "critical" | "high" | "info";
  title: string;
  body: string;
  date: string;
}

export interface ImmigrationGroupItem extends Visa {
  status: VisaStatus;
}

export interface ImmigrationGroup {
  person: string;
  visas: ImmigrationGroupItem[];
}

export interface ImmigrationSummary {
  plan?: {
    is_premium: boolean;
    max_visas: number | null;
    visa_count: number;
    can_add_visa: boolean;
  };
  status: { key: "on_track" | "warn" | "attention" | "no_visa"; label: string; next_action: string };
  current_visa: null | {
    id: string;
    visa_type: VisaType;
    visa_name?: string | null;
    expiry_date: string;
    start_date: string;
    days_remaining: number;
  };
  next_milestone: null | {
    type: "ilr";
    label: string;
    date: string;
    days_remaining: number | null;
  };
  travel: {
    total_days: number;
    last_12_months_days: number;
    max_rolling_12_months_days: number;
    ilr_on_track: boolean;
  };
  groups: ImmigrationGroup[];
  eligibility: EligibilityStats;
  today: string;
}

export interface PlannedTripResult {
  verdict: "ok" | "warn" | "danger";
  headline: string;
  trip_days: number;
  peak_12_month_days_with_trip: number;
  peak_window_start: string | null;
  peak_window_end: string | null;
  limit: number;
  remaining_after_trip: number;
  advisory: string;
}

export interface InfoCatalogItem {
  key: string;
  slug: string;
  title: string;
  category: "visa" | "settlement" | "citizenship" | "fees";
  visa_type: VisaType | null;
}

export interface InfoSection {
  id: string;
  title: string;
  body_md: string;
}

export interface InfoTopic {
  slug: string;
  title: string;
  description: string;
  source_url: string;
  updated_at: string | null;
  attribution: string;
  sections: InfoSection[];
}

export const api = {
  // Auth
  register: (email: string, password: string, name?: string) =>
    request<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify({ email, password, name }) }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request<User>("/auth/me"),
  deleteAccount: () => request<{ status: string }>("/auth/me", { method: "DELETE" }),

  // Support
  contactSupport: (data: { name: string; email: string; message: string; topic?: string }) =>
    request<{ status: string; email_id?: string }>("/support/contact", { method: "POST", body: JSON.stringify(data) }),
  requestDeletion: (data: { email: string; name?: string; reason?: string; confirm: boolean }) =>
    request<{ status: string; email_id?: string }>("/support/deletion-request", { method: "POST", body: JSON.stringify(data) }),

  // Preferences
  getPreferences: () =>
    request<{ reminder_days_advance: number[]; push_expiry_alerts: boolean; push_ilr_alerts: boolean }>("/preferences"),
  updatePreferences: (data: { reminder_days_advance?: number[]; push_expiry_alerts?: boolean; push_ilr_alerts?: boolean }) =>
    request<{ reminder_days_advance: number[]; push_expiry_alerts: boolean; push_ilr_alerts: boolean }>("/preferences", { method: "PATCH", body: JSON.stringify(data) }),

  // Visas
  listVisas: () => request<Visa[]>("/visas"),
  createVisa: (data: Partial<Visa>) => request<Visa>("/visas", { method: "POST", body: JSON.stringify(data) }),
  updateVisa: (id: string, data: Partial<Visa>) =>
    request<Visa>(`/visas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteVisa: (id: string) => request<{ status: string }>(`/visas/${id}`, { method: "DELETE" }),
  visaStatus: (id: string) => request<Visa & { status: VisaStatus }>(`/visas/${id}/status`),

  // Trips
  listTrips: () => request<Trip[]>("/trips"),
  createTrip: (data: Partial<Trip>) => request<Trip>("/trips", { method: "POST", body: JSON.stringify(data) }),
  updateTrip: (id: string, data: Partial<Trip>) =>
    request<Trip>(`/trips/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteTrip: (id: string) => request<{ status: string }>(`/trips/${id}`, { method: "DELETE" }),

  // Documents
  listDocs: () => request<DocumentItem[]>("/documents"),
  createDoc: (data: Partial<DocumentItem>) =>
    request<DocumentItem>("/documents", { method: "POST", body: JSON.stringify(data) }),
  deleteDoc: (id: string) => request<{ status: string }>(`/documents/${id}`, { method: "DELETE" }),

  // Stats
  absence: () => request<AbsenceStats>("/stats/absence"),
  eligibility: () => request<EligibilityStats>("/stats/eligibility"),
  immigrationSummary: () => request<ImmigrationSummary>("/immigration/summary"),
  simulateTrip: (data: { country: string; departure_date: string; return_date: string }) =>
    request<PlannedTripResult>("/stats/absence/simulate", { method: "POST", body: JSON.stringify(data) }),
  timeline: () => request<{ events: TimelineEvent[] }>("/stats/timeline"),
  reminders: () => request<{ reminders: Reminder[] }>("/reminders"),
  exportCsv: async (): Promise<Response> => {
    const token = await getToken();
    return fetch(`${BASE}/api/stats/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },

  // Info (gov.uk)
  infoCatalog: () => request<{ items: InfoCatalogItem[] }>("/info/catalog"),
  infoTopic: (slug: string) => request<InfoTopic>(`/info/topic/${slug}`),

  // Push
  registerPush: (platform: string, device_token: string) =>
    request<{ status: string }>("/register-push", { method: "POST", body: JSON.stringify({ platform, device_token }) }),

  // Billing
  createCheckoutSession: (plan: "monthly" | "yearly" = "monthly") =>
    request<{ checkout_url: string; session_id: string }>("/billing/create-checkout-session", {
      method: "POST",
      body: JSON.stringify({ plan }),
    }),
  checkSessionStatus: (sessionId: string) =>
    request<{ payment_status: string; status: string; is_premium: boolean }>(`/billing/session/${sessionId}`),
  devTogglePremium: () =>
    request<{ is_premium: boolean; preview_mode: boolean }>("/billing/dev-toggle-premium", { method: "POST" }),
  config: () =>
    request<{
      premium_price_amount: number;
      premium_price_currency: string;
      plans: {
        monthly: { amount: number; interval: "month"; currency: string };
        yearly: {
          amount: number;
          interval: "year";
          currency: string;
          savings_amount: number;
          savings_percent: number;
          equivalent_monthly: number;
        };
      };
    }>("/config"),
};

export const visaTypeLabel = (t: VisaType, customName?: string | null): string => {
  if (t === "other" && customName) return customName;
  return {
    skilled_worker: "Skilled Worker",
    spouse: "Spouse",
    graduate: "Graduate",
    global_talent: "Global Talent",
    student: "Student",
    other: "Other",
  }[t];
};
