import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Resource from "../components/Resource.jsx";
import { useAuth } from "../auth.jsx";
import { api, som, fmtDate } from "../api.js";

const CS = { trial: ["Sinov", "y"], active: ["Faol", "g"], blocked: ["Bloklangan", "r"] };

export function SuperDashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/super/stats").then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="err">{err}</div>;
  if (!d) return <div className="sub">Yuklanmoqda…</div>;
  const max = Math.max(1, ...d.revenue.map((x) => x.sum));
  return (
    <>
      <div className="top"><div><h1>Platforma holati</h1><div className="sub">Barcha o'quv markazlar bo'yicha</div></div></div>
      <div className="stats">
        <div className="st"><span>Markazlar</span><b>{d.centers.active + d.centers.trial + d.centers.blocked}</b><i>faol {d.centers.active}, sinov {d.centers.trial}</i></div>
        <div className="st"><span>Oylik daromad (MRR)</span><b>{som(d.mrr)}</b><i>faol tariflar bo'yicha</i></div>
        <div className="st"><span>Jami o'quvchilar</span><b>{d.students}</b><i>foydalanuvchilar: {d.users}</i></div>
        <div className="st"><span>Shu oy yangi markaz</span><b>{d.newCenters}</b><i className="d">bloklangan: {d.centers.blocked}</i></div>
      </div>
      <div className="cols">
        <div className="box">
          <h2>So'nggi 6 oy tushumi</h2>
          {d.revenue.length === 0 && <div className="empty">To'lovlar hali yo'q</div>}
          {d.revenue.map((x) => (
            <div className="row" key={x._id}>
              <div style={{ width: 70 }}>{x._id}</div>
              <div className="grow"><div style={{ height: 10, borderRadius: 5, background: "var(--navy2)", width: (x.sum / max) * 100 + "%" }} /></div>
              <div>{som(x.sum)}</div>
            </div>
          ))}
        </div>
        <div className="box">
          <h2>Obunasi tugayotgan (7 kun)</h2>
          {d.expiring.length === 0 && <div className="empty">Yo'q</div>}
          {d.expiring.map((c) => (
            <div className="row" key={c._id}>
              <div className="grow">{c.name}<small>{c.phone}</small></div>
              <span className="tag y">{fmtDate(c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function CenterDetail({ id, onClose }) {
  const [d, setD] = useState(null);
  useEffect(() => { api(`/super/centers/${id}`).then(setD); }, [id]);
  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        {!d ? "Yuklanmoqda…" : (
          <>
            <h2>{d.center.name}</h2>
            <p className="sub">Ro'yxatdan o'tgan: {fmtDate(d.center.createdAt)} · oxirgi kirish: {fmtDate(d.lastLoginAt)} · tarif: {d.center.plan?.name || "—"} · {CS[d.center.status][0]}{d.center.blockReason ? ` (${d.center.blockReason})` : ""}</p>
            <p>O'quvchilar: <b>{d.counts.students}</b> · guruhlar: <b>{d.counts.groups}</b> · o'qituvchilar: <b>{d.counts.teachers}</b></p>
            <h2>Adminlar</h2>
            {d.owners.map((o) => <div className="row" key={o._id}><div className="grow">{o.name}<small>{o.login} · {o.phone}</small></div><span className="tag">{fmtDate(o.lastLoginAt)}</span></div>)}
            <h2 style={{ marginTop: 14 }}>To'lovlar tarixi</h2>
            {d.payments.length === 0 && <div className="sub">To'lov yo'q</div>}
            {d.payments.map((p) => <div className="row" key={p._id}><div className="grow">{fmtDate(p.paidAt)} · {p.months} oy<small>{p.method} {p.note}</small></div><b>{som(p.amount)}</b></div>)}
            <h2 style={{ marginTop: 14 }}>So'nggi harakatlar</h2>
            {d.history.slice(0, 15).map((h) => <div className="row" key={h._id}><div className="grow">{h.action} · {h.entity}<small>{h.userId?.name}</small></div><span className="sub">{new Date(h.createdAt).toLocaleString("ru-RU")}</span></div>)}
          </>
        )}
        <div className="mf"><button className="btn ghost" onClick={onClose}>Yopish</button></div>
      </div>
    </div>
  );
}

export function Centers() {
  const { impersonate } = useAuth();
  const nav = useNavigate();
  const [k, setK] = useState(0);
  const [detail, setDetail] = useState(null);
  const reload = () => setK((x) => x + 1);

  const run = async (fn) => { try { await fn(); reload(); } catch (e) { alert(e.message); } };
  const pay = (c) => {
    const months = prompt("Necha oy uchun to'lov?", "1");
    if (!months) return;
    const amount = prompt("To'lov summasi (so'm)?", c.plan?.price || "");
    if (!amount) return;
    run(() => api("/super/platform-payments", { method: "POST", body: { centerId: c._id, months: Number(months), amount: Number(amount), method: "cash" } }));
  };

  return (
    <>
      <Resource
        title="O'quv markazlar" endpoint="/super/centers" addLabel="Markaz qo'shish" reloadKey={k}
        columns={[
          { label: "Nomi", render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); setDetail(r._id); }}>{r.name}</a> },
          { label: "Shahar", key: "city" },
          { label: "Tarif", render: (r) => r.plan?.name || "—" },
          { label: "Holat", render: (r) => <span className={"tag " + CS[r.status][1]}>{CS[r.status][0]}</span> },
          { label: "O'quvchi", key: "studentCount" },
          { label: "Obuna tugashi", render: (r) => fmtDate(r.status === "trial" ? r.trialEndsAt : r.subscriptionEndsAt) },
          { label: "Ro'yxatdan o'tgan", render: (r) => fmtDate(r.createdAt) },
        ]}
        fields={[
          { key: "name", label: "Markaz nomi", required: true },
          { key: "ownerName", label: "Egasi" },
          { key: "phone", label: "Telefon" },
          { key: "city", label: "Shahar" },
          { key: "address", label: "Manzil" },
          { key: "planId", label: "Tarif", type: "select", optionsFrom: { endpoint: "/super/plans", label: (i) => `${i.name} (${i.price.toLocaleString("ru-RU")} so'm)` } },
          { key: "adminName", label: "Admin ismi", createOnly: true },
          { key: "adminLogin", label: "Admin logini", required: true, createOnly: true },
          { key: "adminPassword", label: "Admin paroli (kamida 8 belgi)", type: "password", required: true, createOnly: true },
        ]}
        canDelete
        actions={(r) => (
          <>
            <button className="btn ghost sm" onClick={async () => { await impersonate(r._id); nav("/"); }}>Kirish</button>
            <button className="btn ghost sm" onClick={() => pay(r)}>To'lov</button>
            {r.status === "blocked"
              ? <button className="btn ghost sm" onClick={() => run(() => api(`/super/centers/${r._id}/unblock`, { method: "POST" }))}>Faollashtirish</button>
              : <button className="btn ghost sm" onClick={() => { const reason = prompt("Bloklash sababi?"); if (reason !== null) run(() => api(`/super/centers/${r._id}/block`, { method: "POST", body: { reason } })); }}>Bloklash</button>}
          </>
        )}
      />
      {detail && <CenterDetail id={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

export const Plans = () => (
  <Resource
    title="Tariflar" endpoint="/super/plans" addLabel="Tarif qo'shish" search={false}
    columns={[
      { label: "Nomi", key: "name" },
      { label: "Narxi (oyiga)", render: (r) => som(r.price) },
      { label: "O'quvchi limiti", key: "maxStudents" },
      { label: "Face ID", render: (r) => <span className={"tag " + (r.faceId ? "g" : "")}>{r.faceId ? "Bor" : "Yo'q"}</span> },
    ]}
    fields={[
      { key: "name", label: "Tarif nomi", required: true },
      { key: "price", label: "Narxi (so'm/oy)", type: "number", required: true, default: 0 },
      { key: "maxStudents", label: "O'quvchi limiti", type: "number", default: 100 },
      { key: "faceId", label: "Face ID kiritilgan", type: "bool" },
    ]}
  />
);

export const PlatformPayments = () => (
  <Resource
    title="Markazlar to'lovlari" subtitle="Markazlarning EduManager'ga to'lovlari" endpoint="/super/platform-payments" canWrite={false} search={false}
    columns={[
      { label: "Sana", render: (r) => fmtDate(r.paidAt) },
      { label: "Markaz", render: (r) => r.centerId?.name },
      { label: "Tarif", render: (r) => r.planId?.name || "—" },
      { label: "Muddat", render: (r) => `${r.months} oy` },
      { label: "Summa", render: (r) => som(r.amount) },
      { label: "Tugash sanasi", render: (r) => fmtDate(r.periodEnd) },
    ]}
  />
);

export function Users() {
  const [k, setK] = useState(0);
  return (
    <Resource
      title="Foydalanuvchilar" endpoint="/super/users" canWrite={false} reloadKey={k}
      columns={[
        { label: "Ism", key: "name" },
        { label: "Login", key: "login" },
        { label: "Markaz", render: (r) => r.centerId?.name || "—" },
        { label: "Rol", key: "role" },
        { label: "Holat", render: (r) => <span className={"tag " + (r.active ? "g" : "r")}>{r.active ? "Faol" : "Bloklangan"}</span> },
        { label: "Oxirgi kirish", render: (r) => fmtDate(r.lastLoginAt) },
      ]}
      actions={(r) => (
        <>
          <button className="btn ghost sm" onClick={async () => { await api(`/super/users/${r._id}`, { method: "PUT", body: { active: !r.active } }); setK((x) => x + 1); }}>{r.active ? "Bloklash" : "Faollashtirish"}</button>
          <button className="btn ghost sm" onClick={async () => { const p = prompt("Yangi parol (kamida 8 belgi)"); if (p) { try { await api(`/super/users/${r._id}`, { method: "PUT", body: { password: p } }); alert("Parol almashtirildi"); } catch (e) { alert(e.message); } } }}>Parol</button>
        </>
      )}
    />
  );
}

export const Audit = () => (
  <Resource
    title="Tarix (audit)" subtitle="Kim, qachon, nima qilgani" endpoint="/super/audit" canWrite={false} search={false}
    columns={[
      { label: "Vaqt", render: (r) => new Date(r.createdAt).toLocaleString("ru-RU") },
      { label: "Foydalanuvchi", render: (r) => r.userId?.name || "—" },
      { label: "Markaz", render: (r) => r.centerId?.name || "—" },
      { label: "Harakat", key: "action" },
      { label: "Obyekt", key: "entity" },
      { label: "IP", key: "ip" },
    ]}
  />
);

export function SuperSettings() {
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState({ t: "", err: false });
  useEffect(() => { api("/super/settings").then(setS); }, []);
  if (!s) return <div className="sub">Yuklanmoqda…</div>;
  const F = ([k, label, type]) => <label className="f" key={k}>{label}<input type={type || "text"} value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>;
  const save = async (e) => {
    e.preventDefault();
    try { await api("/super/settings", { method: "PUT", body: s }); setMsg({ t: "Saqlandi", err: false }); } catch (e2) { setMsg({ t: e2.message, err: true }); }
  };
  return (
    <>
      <div className="top"><h1>Platforma sozlamalari</h1></div>
      {msg.t && <div className={msg.err ? "err" : "ok"}>{msg.t}</div>}
      <form className="box" style={{ maxWidth: 520 }} onSubmit={save}>
        {[["platformName", "Platforma nomi"], ["supportPhone", "Qo'llab-quvvatlash telefoni"], ["supportTelegram", "Telegram"], ["trialDays", "Sinov muddati (kun)", "number"]].map(F)}
        <button className="btn">Saqlash</button>
      </form>
    </>
  );
}
