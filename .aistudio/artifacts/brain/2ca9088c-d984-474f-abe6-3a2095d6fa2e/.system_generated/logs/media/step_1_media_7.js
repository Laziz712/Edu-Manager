const get = (k) => localStorage.getItem(k);
export const setTokens = (a, r) => { localStorage.setItem("at", a); if (r) localStorage.setItem("rt", r); };
export const clearTokens = () => ["at", "rt", "backup"].forEach((k) => localStorage.removeItem(k));

const send = (path, opts = {}) =>
  fetch("/api" + path, {
    method: opts.method || "GET",
    headers: { "Content-Type": "application/json", ...(get("at") ? { Authorization: "Bearer " + get("at") } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

let refreshing = null;
async function refresh() {
  const rt = get("rt");
  if (!rt) return false;
  const r = await fetch("/api/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) });
  if (!r.ok) return false;
  const d = await r.json();
  setTokens(d.accessToken, d.refreshToken);
  return true;
}

export async function api(path, opts) {
  let r = await send(path, opts);
  if (r.status === 401 && !path.startsWith("/auth/login") && get("rt")) {
    refreshing ||= refresh().finally(() => (refreshing = null));
    if (await refreshing) r = await send(path, opts);
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith("/auth/login")) { clearTokens(); location.href = "/login"; }
    throw Object.assign(new Error(data.message || "Xatolik yuz berdi"), { status: r.status });
  }
  return data;
}

export const som = (n) => (n || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ") + " so'm";
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("ru-RU") : "—");
