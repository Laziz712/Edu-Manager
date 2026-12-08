import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, clearTokens, setTokens } from "../lib/api";
import type { AuthCenterSummary, AuthUser, MeResponse } from "../types/edumanager";

interface AuthContextValue {
  me: MeResponse | null;
  user: AuthUser | undefined;
  impersonating: boolean | undefined;
  center: AuthCenterSummary | null | undefined;
  loading: boolean;
  login: (login: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  impersonate: (centerId: string) => Promise<void>;
  stopImpersonate: () => Promise<void>;
  reloadMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!localStorage.getItem("at")) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api<MeResponse>("/auth/me");
      setMe(data);
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const login = async (loginValue: string, password: string) => {
    const d = await api<{ accessToken: string; refreshToken: string }>("/auth/login", {
      method: "POST",
      body: { login: loginValue, password },
    });
    setTokens(d.accessToken, d.refreshToken);
    await load();
  };

  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout API failure when clearing local session
    }
    clearTokens();
    setMe(null);
  };

  const impersonate = async (centerId: string) => {
    const d = await api<{ accessToken: string }>(`/super/centers/${centerId}/impersonate`, {
      method: "POST",
    });
    localStorage.setItem(
      "backup",
      JSON.stringify({ at: localStorage.getItem("at"), rt: localStorage.getItem("rt") })
    );
    localStorage.removeItem("rt");
    setTokens(d.accessToken);
    await load();
  };

  const stopImpersonate = async () => {
    const b = JSON.parse(localStorage.getItem("backup") || "{}") as { at?: string; rt?: string };
    localStorage.removeItem("backup");
    if (b.at) setTokens(b.at, b.rt);
    else clearTokens();
    await load();
  };

  return (
    <AuthContext.Provider
      value={{
        me,
        user: me?.user,
        impersonating: me?.impersonating,
        center: me?.center,
        loading,
        login,
        logout,
        impersonate,
        stopImpersonate,
        reloadMe: load,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
