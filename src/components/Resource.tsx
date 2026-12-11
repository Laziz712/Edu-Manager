import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../lib/api";
import { ConfirmModal, Modal } from "./Modal";
import { PasswordInput } from "./PasswordInput";

export const DAYS = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"] as const;

const idOf = (v: unknown): string => {
  if (v && typeof v === "object" && "_id" in v) return String((v as { _id: unknown })._id);
  return v == null ? "" : String(v);
};

export interface ColumnDef<T> {
  label: string;
  key?: keyof T;
  align?: "left" | "right";
  render?: (row: T) => ReactNode;
}

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "number" | "password" | "date" | "time" | "textarea" | "select" | "multi" | "days" | "bool";
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  default?: unknown;
  createOnly?: boolean;
  options?: Array<[string, string]>;
  optionsFrom?: {
    endpoint: string;
    label: (item: Record<string, unknown>) => string;
  };
}

export interface FilterTab {
  value: string;
  label: string;
}

interface ResourceProps<T extends { _id?: string }> {
  title: string;
  subtitle?: string;
  endpoint: string;
  columns: Array<ColumnDef<T>>;
  fields?: FieldDef[];
  actions?: (row: T, reload: () => void) => ReactNode;
  canWrite?: boolean;
  canDelete?: boolean;
  reloadKey?: number;
  query?: Record<string, string>;
  addLabel?: string;
  search?: boolean;
  statusFilter?: {
    key: string;
    tabs: FilterTab[];
  };
  emptyText?: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10";

export default function Resource<T extends { _id?: string }>({
  title,
  subtitle,
  endpoint,
  columns,
  fields = [],
  actions,
  canWrite = true,
  canDelete = true,
  reloadKey = 0,
  query = {},
  addLabel = "Qo'shish",
  search = true,
  statusFilter,
  emptyText = "Hozircha ma'lumot yo'q",
}: ResourceProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [filterVal, setFilterVal] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Partial<T> | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [multiSearch, setMultiSearch] = useState("");
  const [opts, setOpts] = useState<Record<string, Array<[string, string]>>>({});
  const [saving, setSaving] = useState(false);
  const [ferr, setFerr] = useState("");
  const [confirmRow, setConfirmRow] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);

  const queryKey = JSON.stringify(query);
  const filterParamKey = statusFilter?.key || "";

  const load = useCallback(async () => {
    const baseQuery = JSON.parse(queryKey) as Record<string, string>;
    const params: Record<string, string> = { ...baseQuery };
    if (q) params.q = q;
    if (filterParamKey && filterVal) params[filterParamKey] = filterVal;
    const qs = new URLSearchParams(params).toString();
    try {
      const d = await api<{ items: T[]; total?: number }>(`${endpoint}${qs ? `?${qs}` : ""}`);
      setItems(d.items);
      setTotal(d.total ?? d.items.length);
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ma'lumotlarni yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  }, [endpoint, queryKey, q, filterParamKey, filterVal]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, reloadKey, q]);

  useEffect(() => {
    fields
      .filter((f) => f.optionsFrom)
      .forEach(async (f) => {
        if (!f.optionsFrom) return;
        try {
          const d = await api<{ items: Array<Record<string, unknown>> }>(f.optionsFrom.endpoint);
          setOpts((o) => ({
            ...o,
            [f.key]: d.items.map((i) => [String(i._id), f.optionsFrom!.label(i)]),
          }));
        } catch {
          // Ignore options preload errors
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);

  const open = (row: T | null) => {
    const v: Record<string, unknown> = {};
    for (const f of fields) {
      let x: unknown = row ? (row as Record<string, unknown>)[f.key] : f.default;
      if (f.type === "multi") x = Array.isArray(x) ? x.map(idOf) : [];
      else if (f.type === "days") x = Array.isArray(x) ? x : [];
      else if (f.type === "bool") x = !!x;
      else if (f.type === "date") x = x ? String(x).slice(0, 10) : "";
      else x = idOf(x) ?? "";
      v[f.key] = x;
    }
    setForm(v);
    setMultiSearch("");
    setFerr("");
    setEdit(row || {});
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setSaving(true);
    setFerr("");
    const body: Record<string, unknown> = {};
    for (const f of fields) {
      if (edit._id && f.createOnly) continue;
      let x = form[f.key];
      if (f.type === "number") {
        if (x === "" || x === undefined) continue;
        x = Number(x);
      }
      if ((f.type === "select" || f.type === "date") && x === "") continue;
      if (f.type === "password" && edit._id && !x) continue;
      body[f.key] = x;
    }
    try {
      await api(edit._id ? `${endpoint}/${edit._id}` : endpoint, {
        method: edit._id ? "PUT" : "POST",
        body,
      });
      setEdit(null);
      load();
    } catch (e2) {
      setFerr(e2 instanceof Error ? e2.message : "Saqlashda xatolik");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!confirmRow?._id) return;
    setDeleting(true);
    try {
      await api(`${endpoint}/${confirmRow._id}`, { method: "DELETE" });
      setConfirmRow(null);
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "O'chirishda xatolik");
      setConfirmRow(null);
    } finally {
      setDeleting(false);
    }
  };

  const renderField = (f: FieldDef) => {
    const set = (v: unknown) => setForm((s) => ({ ...s, [f.key]: v }));
    const val = form[f.key];

    if (f.type === "bool") {
      return (
        <label key={f.key} className="flex items-center gap-2.5 py-1 text-sm text-[#0a1330] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(val)}
            onChange={(e) => set(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-[#0a1330]"
          />
          <span>{f.label}</span>
        </label>
      );
    }

    if (f.type === "days") {
      const selectedDays = Array.isArray(val) ? (val as string[]) : [];
      return (
        <div key={f.key}>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">{f.label}</span>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d) => {
              const active = selectedDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    set(active ? selectedDays.filter((x) => x !== d) : [...selectedDays, d])
                  }
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#0a1330] bg-[#0a1330] text-white"
                      : "border-slate-300 bg-white text-[#0a1330] hover:bg-slate-100"
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (f.type === "multi") {
      const list = f.options || opts[f.key] || [];
      const selectedIds = Array.isArray(val) ? (val as string[]) : [];
      const filteredList = list.filter(([, label]) =>
        label.toLowerCase().includes(multiSearch.toLowerCase())
      );
      return (
        <div key={f.key}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-600">{f.label}</span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Tanlandi: {selectedIds.length}
            </span>
          </div>
          <input
            type="text"
            placeholder="Ro'yxatdan izlash…"
            value={multiSearch}
            onChange={(e) => setMultiSearch(e.target.value)}
            className="mb-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-[#0a1330] focus:border-[#0a1330] focus:bg-white focus:outline-none"
          />
          <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-white">
            {filteredList.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">Topilmadi</div>
            ) : (
              filteredList.map(([optVal, optLabel]) => {
                const checked = selectedIds.includes(optVal);
                return (
                  <label
                    key={optVal}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-[#0a1330] hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        set(
                          e.target.checked
                            ? [...selectedIds, optVal]
                            : selectedIds.filter((x) => x !== optVal)
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-[#0a1330]"
                    />
                    <span className="truncate">{optLabel}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      );
    }

    if (f.type === "select") {
      const list = f.options || opts[f.key] || [];
      return (
        <label key={f.key} className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            {f.label}
            {f.required && <span className="text-rose-600 ml-0.5">*</span>}
          </span>
          <select
            value={String(val ?? "")}
            onChange={(e) => set(e.target.value)}
            required={f.required}
            className={INPUT_CLASS}
          >
            <option value="">— tanlang —</option>
            {list.map(([optVal, optLabel]) => (
              <option key={optVal} value={optVal}>
                {optLabel}
              </option>
            ))}
          </select>
        </label>
      );
    }

    if (f.type === "textarea") {
      return (
        <label key={f.key} className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">{f.label}</span>
          <textarea
            rows={3}
            value={String(val ?? "")}
            onChange={(e) => set(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      );
    }

    if (f.type === "password") {
      return (
        <label key={f.key} className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            {f.label}
            {f.required && <span className="text-rose-600 ml-0.5">*</span>}
          </span>
          <PasswordInput
            value={String(val ?? "")}
            required={f.required}
            minLength={!edit?._id || String(val || "").length > 0 ? (f.minLength ?? 8) : undefined}
            placeholder={f.placeholder}
            onChange={(e) => set(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
      );
    }

    return (
      <label key={f.key} className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">
          {f.label}
          {f.required && <span className="text-rose-600 ml-0.5">*</span>}
        </span>
        <input
          type={f.type || "text"}
          value={String(val ?? "")}
          required={f.required}
          placeholder={f.placeholder}
          onChange={(e) => set(e.target.value)}
          className={INPUT_CLASS}
        />
      </label>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {canWrite && fields.length > 0 && (
          <button
            type="button"
            onClick={() => open(null)}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md active:translate-y-0 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {addLabel}
          </button>
        )}
      </div>

      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {err}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow duration-200 hover:shadow-md">
        {(search || statusFilter) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              {search && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Qidirish…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    className="w-80 max-w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0a1330] placeholder:text-slate-400 focus:border-[#0a1330] focus:bg-white focus:outline-none"
                  />
                </div>
              )}
              {statusFilter && (
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {statusFilter.tabs.map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setFilterVal(tab.value)}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        filterVal === tab.value
                          ? "bg-[#0a1330] text-white font-semibold"
                          : "text-slate-600 hover:text-[#0a1330]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="text-xs font-medium text-slate-500 font-mono tabular-nums">
              Jami: {total}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {columns.map((c) => (
                  <th
                    key={c.label}
                    className={`px-5 py-3 text-xs font-semibold text-slate-500 whitespace-nowrap ${
                      c.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
                <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading
                ? Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={idx} className="h-12">
                      {columns.map((c) => (
                        <td key={c.label} className="px-5 py-3.5">
                          <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                        </td>
                      ))}
                      <td className="px-5 py-3.5" />
                    </tr>
                  ))
                : items.map((row, i) => (
                    <tr key={row._id ?? i} className="min-h-[48px] transition-colors hover:bg-slate-50">
                      {columns.map((c) => (
                        <td
                          key={c.label}
                          className={`px-5 py-3.5 text-slate-800 ${
                            c.align === "right" ? "text-right tabular-nums" : "text-left"
                          }`}
                        >
                          {c.render
                            ? c.render(row)
                            : String((c.key ? row[c.key] : undefined) ?? "—")}
                        </td>
                      ))}
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {actions?.(row, load)}
                          {canWrite && fields.length > 0 && (
                            <button
                              type="button"
                              onClick={() => open(row)}
                              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                            >
                              Tahrirlash
                            </button>
                          )}
                          {canWrite && canDelete && (
                            <button
                              type="button"
                              onClick={() => setConfirmRow(row)}
                              className="rounded-md border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
                            >
                              O'chirish
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {!loading && items.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-500">{emptyText}</p>
            {canWrite && fields.length > 0 && !q && !filterVal && (
              <button
                type="button"
                onClick={() => open(null)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#0a1330] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142352]"
              >
                <Plus className="h-3.5 w-3.5" />
                {addLabel}
              </button>
            )}
          </div>
        )}
      </div>

      {edit && (
        <Modal title={edit._id ? "Tahrirlash" : addLabel} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-3.5">
            {ferr && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {ferr}
              </div>
            )}
            {fields.filter((f) => !(edit._id && f.createOnly)).map(renderField)}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEdit(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100 whitespace-nowrap"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-60 whitespace-nowrap"
              >
                {saving ? "Saqlanmoqda…" : "Saqlash"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmRow && (
        <ConfirmModal
          title="O'chirishni tasdiqlang"
          message="Ushbu yozuvni o'chirishni istaysizmi? Bu amalni ortga qaytarib bo'lmaydi."
          confirmLabel="Ha, o'chirish"
          busy={deleting}
          onConfirm={confirmDelete}
          onClose={() => setConfirmRow(null)}
        />
      )}
    </div>
  );
}
