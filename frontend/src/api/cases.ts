/**
 * cases.ts — Case management API calls for DeepGuard AI.
 * Mirrors: POST/GET /cases  GET/PATCH /cases/{id}
 */
import { apiRequest } from "./client";

// ── Types ─────────────────────────────────────────────────────────────
export interface CaseCreate {
  content_type: "video" | "image" | "audio";
  platform_found: string;
  is_intimate: boolean;
  content_url?: string;
}

export interface CaseResponse {
  id: string;
  user_id: string;
  content_type: "video" | "image" | "audio";
  platform_found: string;
  is_intimate: boolean;
  status: "open" | "in_progress" | "resolved";
  content_url?: string;
  archived_url?: string;
  evidence_pdf_url?: string;
  dmca_text?: string;
  legal_sections?: string[];
  notification_sent: boolean;
  created_at: string;
  updated_at: string;
  verdict?: string;
  confidence?: number;
  file_hash?: string;
}

export interface CaseUpdate {
  status?: "open" | "in_progress" | "resolved";
  content_url?: string;
}

// ── API calls ─────────────────────────────────────────────────────────
export const createCase = (data: CaseCreate): Promise<CaseResponse> =>
  apiRequest("/cases", { method: "POST", body: data });

export const getCases = (): Promise<CaseResponse[]> =>
  apiRequest("/cases");

export const getCase = (id: string): Promise<CaseResponse> =>
  apiRequest(`/cases/${id}`);

export const updateCase = (
  id: string,
  data: CaseUpdate
): Promise<CaseResponse> =>
  apiRequest(`/cases/${id}`, { method: "PATCH", body: data });
