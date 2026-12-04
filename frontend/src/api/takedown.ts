/**
 * takedown.ts — Takedown System API Client
 * 
 * Connects frontend to the takedown backend endpoints for:
 * - Platform detection
 * - Report management
 * - StopNCII integration
 * - Progress tracking
 * - Decision engine & escalations
 */

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

// ============================================
// Types
// ============================================

export interface PlatformConfig {
  id: string;
  name: string;
  base_url_patterns: string[];
  removal_method: string;
  expected_response_hours: number;
  is_urgent: boolean;
  reporting_form_url: string | null;
  escalation_email: string | null;
  legal_escalation_url: string | null;
  navigation_steps: Array<{ step: number; en: string; hi: string }> | null;
  hindi_labels: Array<{ step: number; en: string; hi: string }> | null;
}

export interface TakedownReport {
  id: string;
  case_id: string;
  platform_id: string;
  platform_name: string | null;
  platform_color: string;
  content_url: string;
  status: 'pending' | 'submitted' | 'under_review' | 'resolved' | 'rejected';
  status_display: string;
  submitted_at: string | null;
  platform_response_at: string | null;
  platform_ticket_id: string | null;
  evidence_report_url: string | null;
  user_notes: string | null;
  report_template: any;
  created_at: string | null;
  updated_at: string | null;
}

export interface TrackerReport extends TakedownReport {
  filed_date: string | null;
  next_action: string | null;
  next_action_type: string | null;
  urgency: 'high' | 'normal' | 'low';
  deadline: string | null;
  description: string | null;
}

export interface StopNCIISubmission {
  id: string;
  case_id: string;
  image_hash: string;
  stopncii_case_id: string | null;
  status: string;
  status_display: string;
  submitted_at: string | null;
  verified_at: string | null;
  cross_platform_blocked: boolean;
  error_message: string | null;
  created_at: string | null;
}

export interface Escalation {
  id: string;
  takedown_report_id: string;
  escalation_type: string;
  status: string;
  escalated_to: string | null;
  escalation_date: string | null;
  resolved_at: string | null;
  notes: string | null;
  created_at: string | null;
}

export interface NavigationGuide {
  platform_id: string;
  platform_name: string;
  removal_method: string;
  expected_response_hours: number;
  language: string;
  steps: Array<{ step: number; en: string; hi: string }>;
}

// ============================================
// Helper Functions
// ============================================

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('access_token');
  
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new Error(error.detail || error.message || 'API request failed');
  }

  return response.json();
}

// ============================================
// Platform Detection
// ============================================

export async function detectPlatform(url: string): Promise<PlatformConfig> {
  return apiRequest<PlatformConfig>('/api/v1/takedown/detect-platform', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export async function listPlatforms(): Promise<{ platforms: PlatformConfig[] }> {
  return apiRequest<{ platforms: PlatformConfig[] }>('/api/v1/takedown/platforms');
}

export async function getPlatformConfig(platformId: string): Promise<PlatformConfig> {
  return apiRequest<PlatformConfig>(`/api/v1/takedown/platforms/${platformId}`);
}

// ============================================
// Reporting
// ============================================

export async function createTakedownReport(data: {
  case_id: string;
  platform_id: string;
  content_url: string;
  user_notes?: string;
}): Promise<TakedownReport> {
  return apiRequest<TakedownReport>('/api/v1/takedown/reports', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getTakedownReport(reportId: string): Promise<TakedownReport> {
  return apiRequest<TakedownReport>(`/api/v1/takedown/reports/${reportId}`);
}

export async function getCaseReports(caseId: string): Promise<{ reports: TakedownReport[] }> {
  return apiRequest<{ reports: TakedownReport[] }>(`/api/v1/takedown/reports/case/${caseId}`);
}

export async function updateReportStatus(
  reportId: string,
  data: {
    status: string;
    platform_ticket_id?: string;
    notes?: string;
  }
): Promise<TakedownReport> {
  return apiRequest<TakedownReport>(`/api/v1/takedown/reports/${reportId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getNavigationGuide(
  platformId: string,
  language: 'en' | 'hi' = 'en'
): Promise<NavigationGuide> {
  return apiRequest<NavigationGuide>(
    `/api/v1/takedown/navigation/${platformId}?language=${language}`
  );
}

export async function getReportingTemplate(
  platformId: string,
  caseId: string
): Promise<any> {
  return apiRequest<any>(
    `/api/v1/takedown/template/${platformId}?case_id=${caseId}`
  );
}

// ============================================
// StopNCII
// ============================================

export async function submitStopNCIIHash(data: {
  case_id: string;
  image_url?: string;
}): Promise<{
  id: string;
  case_id: string;
  image_hash: string;
  status: string;
  stopncii_url: string;
  submission_guidance: any;
  participating_platforms: string[];
  cross_platform_blocked: boolean;
  created_at: string | null;
}> {
  return apiRequest('/api/v1/takedown/stopncii/submit', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getStopNCIIStatus(submissionId: string): Promise<StopNCIISubmission> {
  return apiRequest<StopNCIISubmission>(`/api/v1/takedown/stopncii/status/${submissionId}`);
}

export async function getCaseStopNCIISubmissions(caseId: string): Promise<{
  submissions: StopNCIISubmission[];
}> {
  return apiRequest<{ submissions: StopNCIISubmission[] }>(
    `/api/v1/takedown/stopncii/case/${caseId}`
  );
}

export async function updateStopNCIIStatus(
  submissionId: string,
  data: {
    status: string;
    stopncii_case_id?: string;
    cross_platform_blocked?: boolean;
    error_message?: string;
  }
): Promise<StopNCIISubmission> {
  return apiRequest<StopNCIISubmission>(
    `/api/v1/takedown/stopncii/status/${submissionId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(data),
    }
  );
}

// ============================================
// Tracker
// ============================================

export async function getTrackerReports(userId?: string): Promise<{
  reports: TrackerReport[];
}> {
  const params = userId ? `?user_id=${userId}` : '';
  return apiRequest<{ reports: TrackerReport[] }>(
    `/api/v1/takedown/tracker/reports${params}`
  );
}

export async function getTrackerReportStatus(reportId: string): Promise<TrackerReport> {
  return apiRequest<TrackerReport>(`/api/v1/takedown/tracker/reports/${reportId}`);
}

export async function getCaseTrackerReports(caseId: string): Promise<{
  reports: TrackerReport[];
}> {
  return apiRequest<{ reports: TrackerReport[] }>(
    `/api/v1/takedown/tracker/case/${caseId}`
  );
}

// ============================================
// Decision Engine & Escalations
// ============================================

export async function evaluatePlatformResponse(data: {
  report_id: string;
  response_type: 'removed' | 'no_response' | 'rejected';
  response_text?: string;
}): Promise<{
  report_id: string;
  response_type: string;
  decision: string;
  action_taken: string;
  message: string;
  next_steps: string[];
  escalation_created: boolean;
}> {
  return apiRequest('/api/v1/takedown/decision/evaluate', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function createEscalation(data: {
  report_id: string;
  escalation_type: 'internal_escalation' | 'legal_escalation';
  notes?: string;
}): Promise<Escalation> {
  return apiRequest<Escalation>('/api/v1/takedown/escalate', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getEscalation(escalationId: string): Promise<Escalation> {
  return apiRequest<Escalation>(`/api/v1/takedown/escalations/${escalationId}`);
}

export async function updateEscalationStatus(
  escalationId: string,
  data: {
    status: string;
    notes?: string;
  }
): Promise<Escalation> {
  return apiRequest<Escalation>(`/api/v1/takedown/escalations/${escalationId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getReportEscalations(reportId: string): Promise<{
  escalations: Escalation[];
}> {
  return apiRequest<{ escalations: Escalation[] }>(
    `/api/v1/takedown/escalations/report/${reportId}`
  );
}

export async function getAppealGuide(platformId: string): Promise<{
  platform_id: string;
  appeal_steps: any[];
  legal_escalation_url: string | null;
  additional_resources: string[];
}> {
  return apiRequest(`/api/v1/takedown/appeal-guide/${platformId}`);
}
