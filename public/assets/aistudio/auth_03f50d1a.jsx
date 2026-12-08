import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, setTokens, clearTokens } from "./api.js";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!localStorage.getItem("at")) { setMe(null); setLoading(false); return; }
    try { setMe(await api("/auth/me")); } catch { setMe(null); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const login = async (login, password) => {
    const d = await api("/auth/login", { method: "POST", body: { login, password } });
    setTokens(d.accessToken, d.refreshToken);
    await load();
  };
  const logout = async () => {
    try { await api("/auth/logout", { method: "POST" }); } catch {}
    clearTokens(); setMe(null);
  };
  const impersonate = async (centerId) => {
    const d = await api(`/super/centers/${centerId}/impersonate`, { method: "POST" });
    localStorage.setItem("backup", JSON.stringify({ at: localStorage.getItem("at"), rt: localStorage.getItem("rt") }));
    localStorage.removeItem("rt");
    setTokens(d.accessToken);
    await load();
  };
  const stopImpersonate = async () => {
    const b = JSON.parse(localStorage.getItem("backup") || "{}");
    localStorage.removeItem("backup");
    setTokens(b.at, b.rt);
    await load();
  };

  return (
    <Ctx.Provider value={{ me, user: me?.user, impersonating: me?.impersonating, center: me?.center, loading, login, logout, impersonate, stopImpersonate }}>
      {children}
    </Ctx.Provider>
  );
}
