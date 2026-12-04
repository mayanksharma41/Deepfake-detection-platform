/**
 * scans.ts — Deepfake scan API calls for DeepGuard AI.
 * Mirrors: POST /scans/upload  GET /scans/{scanId}
 */
import { apiRequest, uploadWithProgress, getStoredToken } from "./client";

// ── Types ─────────────────────────────────────────────────────────────
export interface ScanUploadResponse {
  scan_id: string;
  case_id: string;
  status: "running";
  file_hash: string;
}

export interface ScanResultResponse {
  scan_id: string;
  case_id: string;
  status: "pending" | "running" | "done" | "failed";
  confidence?: number;
  verdict?: "deepfake" | "authentic" | "uncertain";
  face_inconsistency_score?: number;
  gan_fingerprint_score?: number;
  temporal_score?: number;
  metadata_score?: number;
  heatmap_url?: string;
  file_hash?: string;
  reasoning?: string;
  detected_tool?: string | null;
  scanned_at?: string;
  error?: string;
}

// ── API calls ─────────────────────────────────────────────────────────
export const uploadFile = (
  file: File,
  caseId: string,
  onProgress: (percent: number) => void
): Promise<ScanUploadResponse> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("case_id", caseId);

  return uploadWithProgress(
    "/scans/upload",
    formData,
    getStoredToken(),
    onProgress
  ) as Promise<ScanUploadResponse>;
};

export const getScanResult = (scanId: string): Promise<ScanResultResponse> =>
  apiRequest(`/scans/${scanId}`);

/**
 * Poll until status is 'done' or 'failed', or until timeoutMs elapses.
 * Resolves with the final result (including status='failed' on timeout).
 */
export const pollScanResult = (
  scanId: string,
  intervalMs = 3000,
  onUpdate?: (result: ScanResultResponse) => void,
  timeoutMs = 300_000  // 5-minute hard timeout (ML models take time to load)
): Promise<ScanResultResponse> =>
  new Promise((resolve, reject) => {
    let done = false;

    const timeoutHandle = setTimeout(() => {
      if (!done) {
        done = true;
        clearInterval(timer);
        // Resolve (not reject) so the UI shows a proper "failed" message
        resolve({
          scan_id: scanId,
          case_id: "",
          status: "failed",
          error: "Analysis timed out after 5 minutes. The server may be loading ML models for the first time (this can take a few minutes). Please retry.",
        });
      }
    }, timeoutMs);

    const timer = setInterval(async () => {
      if (done) return;
      try {
        const result = await getScanResult(scanId);
        onUpdate?.(result);
        if (result.status === "done" || result.status === "failed") {
          done = true;
          clearInterval(timer);
          clearTimeout(timeoutHandle);
          resolve(result);
        }
      } catch (err) {
        done = true;
        clearInterval(timer);
        clearTimeout(timeoutHandle);
        reject(err);
      }
    }, intervalMs);
  });
