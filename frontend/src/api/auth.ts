/**
 * auth.ts — Auth API calls for DeepGuard AI.
 * Mirrors: POST /auth/signup, /auth/login, /auth/guest-token
 *          GET /auth/me  PATCH /auth/me
 */
import { apiRequest } from "./client";

// ── Response types matching backend schemas ───────────────────────────
export interface SignupRequest {
  email: string;
  phone: string;
  password: string;
  full_name?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: {
    id: string;
    phone: string;
    email: string;
    full_name?: string;
    role: string;
  };
}

export interface GuestTokenResponse {
  guest_token: string;
  expires_at: string;
  max_scans: number;
}

export interface UserProfile {
  id: string;
  phone: string;
  email: string;
  full_name?: string;
  role: string;
}

// ── API calls ─────────────────────────────────────────────────────────
export const signup = (data: SignupRequest): Promise<TokenResponse> =>
  apiRequest("/auth/signup", { method: "POST", body: data });

export const login = (data: LoginRequest): Promise<TokenResponse> =>
  apiRequest("/auth/login", { method: "POST", body: data });

export const getGuestToken = (): Promise<GuestTokenResponse> =>
  apiRequest("/auth/guest-token", { method: "POST" });

export const getMe = (token: string): Promise<UserProfile> =>
  apiRequest("/auth/me", { token });

export const updateMe = (
  data: Partial<UserProfile>,
  token: string
): Promise<UserProfile> =>
  apiRequest("/auth/me", { method: "PATCH", body: data, token });

export const logout = (): Promise<{ message: string }> =>
  apiRequest("/auth/logout", { method: "POST" });
