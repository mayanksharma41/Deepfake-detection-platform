import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import * as authApi from "../../api/auth";

export interface User {
  id: string;
  email: string;
  phone: string;
  full_name?: string;
  role: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  guestToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  signup: (email: string, phone: string, password: string, full_name?: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  fetchGuestToken: () => Promise<string>;
  logout: () => Promise<void>;
  verifyAuth: () => Promise<void>;
  setGuestToken: (token: string) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

const USE_MOCK = import.meta.env.VITE_USE_MOCK_DATA === "true";

// ── Mock user kept for mock mode ──────────────────────────────────────
const MOCK_USER: User = {
  id: "mock-user-001",
  email: "mock@deepguard.ai",
  phone: "+919876543210",
  full_name: "Mock User",
  role: "user",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [guestToken, setGuestTokenState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Restore from localStorage on mount ────────────────────────────
  useEffect(() => {
    const stored = localStorage.getItem("dg_token");
    const storedUser = localStorage.getItem("dg_user");
    if (stored && storedUser) {
      try {
        setToken(stored);
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem("dg_token");
        localStorage.removeItem("dg_user");
      }
    }
    const storedGuest = localStorage.getItem("dg_guest");
    if (storedGuest) setGuestTokenState(storedGuest);
  }, []);

  // ── Listen for 401 events from API client ─────────────────────────
  useEffect(() => {
    const handler = () => {
      setUser(null);
      setToken(null);
    };
    window.addEventListener("dg:unauthorized", handler);
    return () => window.removeEventListener("dg:unauthorized", handler);
  }, []);

  // ── Actions ───────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      console.error("Logout error:", err);
    }
    setUser(null);
    setToken(null);
    localStorage.removeItem("dg_token");
    localStorage.removeItem("dg_user");
  }, []);

  const verifyAuth = useCallback(async () => {
    console.log("verifyAuth called, USE_MOCK:", USE_MOCK);
    if (USE_MOCK) {
      const stored = localStorage.getItem("dg_token");
      const storedUser = localStorage.getItem("dg_user");
      if (stored && storedUser) {
        try {
          setToken(stored);
          setUser(JSON.parse(storedUser));
        } catch {
          localStorage.removeItem("dg_token");
          localStorage.removeItem("dg_user");
        }
      }
      return;
    }
    try {
      const apiUrl = (import.meta.env as any).VITE_API_URL || "http://localhost:8000/api/v1";
      console.log("Calling verify endpoint at:", `${apiUrl}/auth/verify`);
      const stored = localStorage.getItem("dg_token");
      const res = await fetch(`${apiUrl}/auth/verify`, {
        headers: stored ? { Authorization: `Bearer ${stored}` } : {},
        credentials: "include",
      });
      console.log("Verify response status:", res.status);
      const data = await res.json();
      if (data.authenticated && data.user) {
        setUser(data.user as User);
        setToken(stored ?? "cookie-based");
      } else {
        setUser(null);
        setToken(null);
        console.log("User not authenticated");
      }
    } catch (err) {
      console.error("Auth verification failed:", err);
      setUser(null);
      setToken(null);
    }
  }, []);

  const setGuestToken = useCallback((t: string) => {
    setGuestTokenState(t);
    localStorage.setItem("dg_guest", t);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const _setAuth = useCallback((u: User, t: string) => {
    setUser(u);
    setToken(t);
    localStorage.setItem("dg_token", t);
    localStorage.setItem("dg_user", JSON.stringify(u));
  }, []);

  // ── signup ────────────────────────────────────────────────────────
  const signup = useCallback(async (email: string, phone: string, password: string, full_name?: string) => {
    if (USE_MOCK) {
      _setAuth({ ...MOCK_USER, email, phone, full_name }, "mock-jwt-token");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await authApi.signup({ email, phone, password, full_name });
      _setAuth(res.user as User, res.access_token);
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "Signup failed. Please try again.";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [_setAuth]);

  // ── login ─────────────────────────────────────────────────────────
  const loginFn = useCallback(async (email: string, password: string) => {
    if (USE_MOCK) {
      _setAuth(MOCK_USER, "mock-jwt-token");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await authApi.login({ email, password });
      _setAuth(res.user as User, res.access_token);
    } catch (err: unknown) {
      const msg = (err as { detail?: string })?.detail ?? "Invalid email or password.";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [_setAuth]);

  // ── fetchGuestToken ───────────────────────────────────────────────
  const fetchGuestToken = useCallback(async (): Promise<string> => {
    if (USE_MOCK) {
      const mockGuest = "mock-guest-token";
      setGuestToken(mockGuest);
      return mockGuest;
    }
    const existing = localStorage.getItem("dg_guest");
    if (existing) {
      setGuestTokenState(existing);
      return existing;
    }
    try {
      const res = await authApi.getGuestToken();
      setGuestToken(res.guest_token);
      return res.guest_token;
    } catch (err: unknown) {
      const msg =
        (err as { detail?: string })?.detail ?? "Failed to get guest token";
      setError(msg);
      throw err;
    }
  }, [setGuestToken]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        guestToken,
        isAuthenticated: !!user,
        isLoading,
        error,
        signup,
        login: loginFn,
        fetchGuestToken,
        logout,
        verifyAuth,
        setGuestToken,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export { MOCK_USER };
