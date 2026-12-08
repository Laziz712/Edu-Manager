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

const send = (path: string, opts: ApiOptions = {}) => {
  const token = get("at");
  return fetch("/api" + path, {
    method: opts.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
};

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  const rt = get("rt");
  if (!rt) return false;
  const r = await fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: rt }),
  });
  if (!r.ok) return false;
  const d = await r.json();
  setTokens(d.accessToken, d.refreshToken);
  return true;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(path: string, opts?: ApiOptions): Promise<T> {
  let r = await send(path, opts);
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
