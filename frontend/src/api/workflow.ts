/**
 * workflow.ts — Workflow state and interrupt API calls for DeepGuard AI.
 * Mirrors: GET /workflow/{caseId}/state  POST /workflow/{caseId}/resume
 */
import { apiRequest } from "./client";

// ── Types ─────────────────────────────────────────────────────────────
export type InterruptType =
  | "consent"      // Step 1 — ConsentGate
  | "review"       // Step 2 — DetectionReview
  | "approval"     // Step 3 — LegalApproval
  | "escalate"     // Step 4 — EscalationChoice
  | null;

export interface WorkflowState {
  case_id: string;
  status: string;
  platform?: string;
  content_url?: string;
  is_intimate?: boolean;
  is_minor?: boolean;
  verdict?: string;
  confidence?: number;
  evidence_collected?: boolean;
  legal_reviewed?: boolean;
  applicable_sections?: string[];
  legal_descriptions?: string[];
  severity?: string;
  awaiting_interrupt: string | null;
  interrupt_reason?: string;
  takedown_initiated?: boolean;
  notification_sent?: boolean;
  messages?: Array<{ role: string; content: string }>;
}

export interface ResumePayload {
  // Consent gate (step 1)
  consent_given?: boolean;
  // Detection review (step 2)
  detection_approved?: boolean;
  user_context?: string;
  // Legal approval (step 3)
  legal_approved?: boolean;
  legal_sections?: string[];
  // Escalation (step 4)
  escalation_choice?: "dmca" | "lawyer" | "fir";
}

export interface WorkflowStartResponse {
  case_id: string;
  status: string;
  awaiting_interrupt?: string | null;
  messages?: Array<{ role: string; content: string }>;
}

// ── API calls ─────────────────────────────────────────────────────────
export interface StartWorkflowPayload {
  platform?: string;
  content_url?: string;
  is_intimate?: boolean;
  is_minor?: boolean;
  verdict?: string;
  confidence?: number;
}

export const startWorkflow = (
  caseId: string,
  payload: StartWorkflowPayload = {}
): Promise<WorkflowStartResponse> =>
  apiRequest(`/workflow/${caseId}/start`, {
    method: "POST",
    body: payload,
  });

export const getWorkflowState = (caseId: string): Promise<WorkflowState> =>
  apiRequest(`/workflow/${caseId}/state`);

export const resumeWorkflow = (
  caseId: string,
  payload: ResumePayload
): Promise<WorkflowState> =>
  apiRequest(`/workflow/${caseId}/resume`, { method: "POST", body: payload });
