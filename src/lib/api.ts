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

export const isUsingLocalToken = () => Boolean(get("at")?.startsWith("local."));

export interface ServerHealth {
  ok: boolean;
  database: "mongodb" | "memory" | "local";
  error?: string;
}

export async function checkServerHealth(): Promise<ServerHealth> {
  try {
    const r = await fetch(apiUrl("/health"));
    const ct = r.headers.get("content-type") || "";
    if (!r.ok || !ct.includes("application/json")) {
      return { ok: false, database: "local" };
    }
    const d = (await r.json()) as { ok?: boolean; database?: "mongodb" | "memory"; error?: string };
    useLocalBackend = false;
    return {
      ok: Boolean(d.ok),
      database: d.database || "memory",
      error: d.error,
    };
  } catch {
    return { ok: false, database: "local" };
  }
}

async function refresh(): Promise<boolean> {
  const rt = get("rt");
  if (!rt) return false;
  if (rt.startsWith("local.")) {
    const d = await handleLocalApi<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
      method: "POST",
      body: { refreshToken: rt },
    });
    setTokens(d.accessToken, d.refreshToken);
    return true;
  }
  try {
    const r = await fetch(apiUrl("/auth/refresh"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const ct = r.headers.get("content-type") || "";
    if ((!ct.includes("application/json") && (r.status === 404 || r.status === 405)) || r.status === 405) {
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
  const alwaysTryRemote =
    path === "/auth/login" ||
    path === "/auth/refresh" ||
    path === "/health" ||
    path.startsWith("/public/");

  if (alwaysTryRemote) {
    useLocalBackend = false;
  }

  // Only route to browser-local storage if the active session itself is a legacy local.* token (for non-auth routes)
  // or if we already confirmed static-only hosting.
  if (!alwaysTryRemote && (useLocalBackend || (token && token.startsWith("local.")))) {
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
    useLocalBackend = true;
    return handleLocalApi<T>(path, opts);
  }

  const ct = r.headers.get("content-type") || "";
  const isStaticMissing =
    (!ct.includes("application/json") && (r.status === 404 || r.status === 405 || r.status === 200)) ||
    r.status === 405 ||
    (r.status === 404 &&
      (path === "/auth/login" || path === "/public/settings" || path === "/auth/me"));

  if (isStaticMissing) {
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
    throw new ApiError(data.message || `Server xatoligi (${r.status})`, r.status);
  }
  return data as T;
}

export const som = (n?: number | null) =>
  (n || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " so'm";

export const fmtDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("ru-RU") : "—";

export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString("ru-RU") : "—";
