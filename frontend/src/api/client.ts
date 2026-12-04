/**
 * client.ts — Central API client for DeepGuard AI Frontend.
 *
 * Base URL from VITE_API_URL env var — never hardcoded.
 * JWT auto-attached from localStorage on every request.
 * Standard error handling: 401 → clear token, 403 → show consent gate.
 */

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

// ── Types ─────────────────────────────────────────────────────────────
export interface ApiError {
  detail: string;
  error_code?: string;
  status: number;
}

// ── Token helpers ─────────────────────────────────────────────────────
export const getStoredToken = (): string | null =>
  localStorage.getItem("dg_token") ?? localStorage.getItem("dg_guest");

export const clearStoredToken = (): void => {
  localStorage.removeItem("dg_token");
  localStorage.removeItem("dg_user");
  localStorage.removeItem("dg_guest");
};

// ── Core request function ─────────────────────────────────────────────
interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  /** When true the body is FormData — don't JSON.stringify it */
  isFormData?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, isFormData = false } = options;
  const token = options.token ?? getStoredToken();

  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    body: isFormData
      ? (body as FormData)
      : body !== undefined
      ? JSON.stringify(body)
      : undefined,
  });

  // ── 401: token invalid / expired ──────────────────────────────────
  if (response.status === 401) {
    clearStoredToken();
    // Dispatch a custom event so AuthContext can force logout in the UI
    window.dispatchEvent(new CustomEvent("dg:unauthorized"));
    throw { detail: "Session expired. Please log in again.", status: 401 } as ApiError;
  }

  // ── 403: consent required ─────────────────────────────────────────
  if (response.status === 403) {
    const data = await response.json().catch(() => ({}));
    window.dispatchEvent(
      new CustomEvent("dg:consent-required", { detail: data })
    );
    throw {
      detail: data.detail ?? "Consent required to perform this action.",
      error_code: data.error_code,
      status: 403,
    } as ApiError;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    let detailMsg = `Request failed with status ${response.status}`;
    if (data.detail) {
      if (Array.isArray(data.detail)) {
        detailMsg = data.detail.map((e: any) => `${e.msg}`).join(", ");
      } else if (typeof data.detail === "string") {
        detailMsg = data.detail;
      } else {
        detailMsg = JSON.stringify(data.detail);
      }
    }
    throw {
      detail: detailMsg,
      error_code: data.error_code,
      status: response.status,
    } as ApiError;
  }

  // ── 204 No Content ────────────────────────────────────────────────
  if (response.status === 204) return undefined as unknown as T;

  return response.json() as Promise<T>;
}

// ── Upload helper (multipart/form-data with progress) ─────────────────
export function uploadWithProgress(
  path: string,
  formData: FormData,
  token: string | null,
  onProgress: (percent: number) => void
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          resolve({});
        }
      } else {
        reject({ detail: xhr.responseText, status: xhr.status });
      }
    };

    xhr.onerror = () => reject({ detail: "Network error", status: 0 });
    xhr.send(formData);
  });
}

/** Build a full URL to a backend resource (e.g. PDF download link). */
export const resourceUrl = (path: string): string => `${API_BASE}${path}`;
