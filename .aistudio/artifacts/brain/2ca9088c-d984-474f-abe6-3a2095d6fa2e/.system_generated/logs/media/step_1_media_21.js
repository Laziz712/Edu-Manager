import { useEffect, useState, useCallback } from "react";
import { api } from "../api.js";

export const DAYS = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
const idOf = (v) => (v && typeof v === "object" && v._id ? v._id : v);

// Universal jadval + qo'shish/tahrirlash oynasi
export default function Resource({ title, endpoint, columns, fields = [], actions, canWrite = true, canDelete = true, reloadKey = 0, query = {}, addLabel = "Qo'shish", subtitle, search = true }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({});
  const [opts, setOpts] = useState({});
  const [saving, setSaving] = useState(false);
  const [ferr, setFerr] = useState("");

  const qs = new URLSearchParams({ ...query, ...(q ? { q } : {}) }).toString();
  const load = useCallback(async () => {
    try { const d = await api(`${endpoint}?${qs}`); setItems(d.items); setTotal(d.total ?? d.items.length); setErr(""); }
    catch (e) { setErr(e.message); }
    setLoading(false);
  }, [endpoint, qs]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, reloadKey]);

  useEffect(() => {
    fields.filter((f) => f.optionsFrom).forEach(async (f) => {
      try {
        const d = await api(f.optionsFrom.endpoint);
        setOpts((o) => ({ ...o, [f.key]: d.items.map((i) => [i._id, f.optionsFrom.label(i)]) }));
      } catch {}
    });
  }, []);

  const open = (row) => {
    const v = {};
    for (const f of fields) {
      let x = row ? row[f.key] : f.default;
      if (f.type === "multi") x = (x || []).map(idOf);
      else if (f.type === "days") x = x || [];
      else if (f.type === "bool") x = !!x;
      else if (f.type === "date") x = x ? String(x).slice(0, 10) : "";
      else x = idOf(x) ?? "";
      v[f.key] = x;
    }
    setForm(v); setFerr(""); setEdit(row || {});
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true); setFerr("");
    const body = {};
    for (const f of fields) {
      if (edit._id && f.createOnly) continue;
      let x = form[f.key];
      if (f.type === "number") { if (x === "") continue; x = Number(x); }
      if ((f.type === "select" || f.type === "date") && x === "") continue;
      body[f.key] = x;
    }
    try {
      await api(edit._id ? `${endpoint}/${edit._id}` : endpoint, { method: edit._id ? "PUT" : "POST", body });
      setEdit(null); load();
    } catch (e2) { setFerr(e2.message); }
    setSaving(false);
  };

  const remove = async (row) => {
    if (!confirm("O'chirishni tasdiqlaysizmi?")) return;
    try { await api(`${endpoint}/${row._id}`, { method: "DELETE" }); load(); } catch (e) { alert(e.message); }
  };

  const input = (f) => {
    const set = (v) => setForm((s) => ({ ...s, [f.key]: v }));
    const val = form[f.key];
    if (f.type === "bool")
      return <label className="chk" key={f.key}><input type="checkbox" checked={val} onChange={(e) => set(e.target.checked)} />{f.label}</label>;
    let el;
    if (f.type === "days")
      el = <div className="days">{DAYS.map((d) => (
        <label key={d}><input type="checkbox" checked={val.includes(d)} onChange={(e) => set(e.target.checked ? [...val, d] : val.filter((x) => x !== d))} />{d}</label>
      ))}</div>;
    else if (f.type === "select" || f.type === "multi") {
      const list = f.options || opts[f.key] || [];
      if (f.type === "multi")
        el = <select multiple size={6} value={val} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value))}>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
      else
        el = <select value={val} onChange={(e) => set(e.target.value)} required={f.required}><option value="">— tanlang —</option>{list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
    } else if (f.type === "textarea") el = <textarea rows={3} value={val} onChange={(e) => set(e.target.value)} />;
    else el = <input type={f.type || "text"} value={val} required={f.required} minLength={f.type === "password" ? 8 : undefined} onChange={(e) => set(e.target.value)} />;
    return <label className="f" key={f.key}>{f.label}{f.type === "multi" ? " (Ctrl bilan bir nechta tanlang)" : ""}{el}</label>;
  };

  return (
    <>
      <div className="top">
        <div><h1>{title}</h1>{subtitle && <div className="sub">{subtitle}</div>}</div>
        {canWrite && fields.length > 0 && <button className="btn" onClick={() => open(null)}>{addLabel}</button>}
      </div>
      {err && <div className="err">{err}</div>}
      <div className="box">
        {search && <div className="bar"><input placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} /><span className="sub" style={{ alignSelf: "center" }}>Jami: {total}</span></div>}
        <div className="tw">
          <table>
            <thead><tr>{columns.map((c) => <th key={c.label}>{c.label}</th>)}<th /></tr></thead>
            <tbody>
              {items.map((row, i) => (
                <tr key={row._id ?? i}>
                  {columns.map((c) => <td key={c.label}>{c.render ? c.render(row) : row[c.key] ?? "—"}</td>)}
                  <td className="act">
                    {actions?.(row, load)}
                    {canWrite && fields.length > 0 && <button className="btn ghost sm" onClick={() => open(row)}>Tahrirlash</button>}
                    {canWrite && canDelete && <button className="btn ghost sm" style={{ color: "var(--bad)" }} onClick={() => remove(row)}>O'chirish</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && items.length === 0 && <div className="empty">Hozircha ma'lumot yo'q</div>}
      </div>
      {edit && (
        <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="modal" onSubmit={save}>
            <h2>{edit._id ? "Tahrirlash" : addLabel}</h2>
            {ferr && <div className="err">{ferr}</div>}
            {fields.filter((f) => !(edit._id && f.createOnly)).map(input)}
            <div className="mf">
              <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Bekor qilish</button>
              <button className="btn" disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
