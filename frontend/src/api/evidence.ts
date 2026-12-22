/**
 * evidence.ts — Evidence collection API calls for DeepGuard AI.
 * Mirrors: POST /evidence/archive  POST /evidence/pdf  GET /evidence/{caseId}/pdf
 */
import { apiRequest, getStoredToken, resourceUrl } from "./client";

// ── Types ─────────────────────────────────────────────────────────────
export interface ArchiveResponse {
  case_id: string;
  original_url: string;
  archived_url: string;
  archived_at: string;
}

export interface PdfResponse {
  case_id: string;
  pdf_url: string;
  pdf_hash: string;
  generated_at: string;
}

export interface EvidencePackage {
  case_id: string;
  archived_url?: string;
  pdf_url?: string;
  dmca_text?: string;
  pdf_hash?: string;
  created_at: string;
}

// ── API calls ─────────────────────────────────────────────────────────
export const archiveUrl = (
  caseId: string,
  contentUrl: string
): Promise<ArchiveResponse> =>
  apiRequest("/evidence/archive", {
    method: "POST",
    body: { case_id: caseId, content_url: contentUrl },
  });

export interface GeneratePdfRequest {
  case_id: string;
  content_url?: string;
  archived_url?: string;
  file_hash?: string;
  pdf_hash?: string;
  verdict?: string;
  confidence?: number;
  face_score?: number;
  gan_score?: number;
  temporal_score?: number;
  metadata_score?: number;
  platform?: string;
  victim_name?: string;
  victim_email?: string;
  heatmap_path?: string;
}

export const generatePdf = (data: GeneratePdfRequest): Promise<PdfResponse> =>
  apiRequest("/evidence/pdf", {
    method: "POST",
    body: data,
  });

export async function downloadEvidencePdf(caseId: string): Promise<void> {
  const token = getStoredToken();
  const response = await fetch(resourceUrl(`/evidence/${encodeURIComponent(caseId)}/pdf`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.detail || "Evidence PDF could not be downloaded.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `deepguard_evidence_${caseId}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const getEvidencePackage = (caseId: string): Promise<EvidencePackage> =>
  apiRequest(`/evidence/${caseId}`);

export interface DMCARequest {
  case_id: string;
  platform: string;
  content_url: string;
  archived_url?: string;
  file_hash?: string;
  pdf_hash?: string;
  verdict?: string;
  confidence?: number;
  victim_name: string;
  victim_email: string;
}

export interface DMCAResponse {
  case_id: string;
  dmca_text: string;
  generated_at: string;
}

export const generateDmca = (data: DMCARequest): Promise<DMCAResponse> =>
  apiRequest("/evidence/dmca", {
    method: "POST",
    body: data,
  });
