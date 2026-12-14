import { ApiError } from "./apiError";
import { handleLocalApi } from "./localApi";

export { ApiError };

const get = (k: string) => localStorage.getItem(k);

export const setTokens = (accessToken: string, refreshToken?: string | null) => {
  localStorage.setItem("at", accessToken);
  if (refreshToken) localStorage.setItem("rt", refreshToken);
};

export const clearTokens = () => {
  ["at", "rt", "backup"].forEach((k) => localStorage.removeItem(k));
};

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
}

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || "").replace(/\/+$/, "");

const apiUrl = (path: string) => `${API_BASE}/api${path}`;

const send = (path: string, opts: ApiOptions = {}) => {
  const token = get("at");
  return fetch(apiUrl(path), {
    method: opts.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
};

let refreshing: Promise<boolean> | null = null;
let useLocalBackend = false;

async function refresh(): Promise<boolean> {
  const rt = get("rt");
  if (!rt) return false;
  try {
    const r = await fetch(apiUrl("/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const ct = r.headers.get("content-type") || "";
    if (!ct.includes("application/json") || r.status === 405) {
      useLocalBackend = true;
      const d = await handleLocalApi<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
        method: "POST",
        body: { refreshToken: rt },
      });
      setTokens(d.accessToken, d.refreshToken);
      return true;
    }
    if (!r.ok) return false;
    const d = await r.json();
    setTokens(d.accessToken, d.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function api<T = unknown>(path: string, opts?: ApiOptions): Promise<T> {
  const token = get("at");
  // If we already detected static hosting (e.g. Vercel without Express) or a local token is active, use localApi directly.
  if (useLocalBackend || (token && token.startsWith("local."))) {
    try {
      return await handleLocalApi<T>(path, opts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && !path.startsWith("/auth/login")) {
        clearTokens();
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
      throw err;
    }
  }

  let r: Response;
  try {
    r = await send(path, opts);
    } catch {
    // Tarmoq xatosida demo rejimga O'TMAYMIZ, aks holda real akkauntlar "topilmay" qoladi.
    if (!import.meta.env.DEV) {
      throw new ApiError("Serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.", 0);
    }
    useLocalBackend = true;
    return handleLocalApi<T>(path, opts);
  }

  const ct = r.headers.get("content-type") || "";
  const isCoreMissing =
    r.status === 404 &&
    (path === "/auth/login" || path === "/public/settings" || path === "/auth/me");
  if (!ct.includes("application/json") || r.status === 405 || isCoreMissing) {
    useLocalBackend = true;
    try {
      return await handleLocalApi<T>(path, opts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && !path.startsWith("/auth/login")) {
        clearTokens();
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
      throw err;
    }
  }

  if (r.status === 401 && !path.startsWith("/auth/login") && get("rt")) {
    refreshing ||= refresh().finally(() => {
      refreshing = null;
    });
    if (await refreshing) {
      r = await send(path, opts);
    }
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith("/auth/login")) {
      clearTokens();
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    throw new ApiError(data.message || "Xatolik yuz berdi", r.status);
  }
  return data as T;
}

export const som = (n?: number | null) =>
  (n || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " so'm";

export const fmtDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("ru-RU") : "—";

export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString("ru-RU") : "—";
