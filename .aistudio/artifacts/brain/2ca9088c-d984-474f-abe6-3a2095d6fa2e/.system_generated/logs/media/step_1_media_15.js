import { useEffect, useState } from "react";
import { api, fmtDate } from "../api.js";

export default function Settings() {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState({ t: "", err: false });
  const [pw, setPw] = useState({ oldPassword: "", newPassword: "" });

  useEffect(() => { api("/settings").then(setC).catch((e) => setMsg({ t: e.message, err: true })); }, []);
  if (!c) return <div className="sub">Yuklanmoqda…</div>;
  const face = c.settings?.faceId || {};
  const setFace = (k, v) => setC({ ...c, settings: { ...c.settings, faceId: { ...face, [k]: v } } });
  const flash = (t, err = false) => setMsg({ t, err });

  const save = async (e) => {
    e.preventDefault();
    try {
      const d = await api("/settings", { method: "PUT", body: { name: c.name, phone: c.phone, address: c.address, city: c.city, settings: c.settings } });
      setC({ ...c, ...d }); flash("Sozlamalar saqlandi");
    } catch (e2) { flash(e2.message, true); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    try { await api("/auth/password", { method: "POST", body: pw }); setPw({ oldPassword: "", newPassword: "" }); flash("Parol o'zgartirildi"); }
    catch (e2) { flash(e2.message, true); }
  };
  const status = { trial: "Sinov muddati", active: "Faol", blocked: "Bloklangan" }[c.status];
  const ends = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;

  return (
    <>
      <div className="top"><div><h1>Sozlamalar</h1><div className="sub">Tarif: {c.plan?.name || "belgilanmagan"} · {status} · tugaydi: {fmtDate(ends)}</div></div></div>
      {msg.t && <div className={msg.err ? "err" : "ok"}>{msg.t}</div>}
      <form className="box" onSubmit={save} style={{ maxWidth: 560 }}>
        <h2>Markaz ma'lumotlari</h2>
        <label className="f">Nomi<input value={c.name || ""} onChange={(e) => setC({ ...c, name: e.target.value })} required /></label>
        <label className="f">Telefon<input value={c.phone || ""} onChange={(e) => setC({ ...c, phone: e.target.value })} /></label>
        <label className="f">Shahar<input value={c.city || ""} onChange={(e) => setC({ ...c, city: e.target.value })} /></label>
        <label className="f">Manzil<input value={c.address || ""} onChange={(e) => setC({ ...c, address: e.target.value })} /></label>
        <h2 style={{ marginTop: 18 }}>Face ID</h2>
        {!c.plan?.faceId && <div className="sub" style={{ marginBottom: 10 }}>Face ID joriy tarifga kirmagan. Yoqish uchun tarifni almashtiring.</div>}
        <label className="chk"><input type="checkbox" checked={!!face.enabled} onChange={(e) => setFace("enabled", e.target.checked)} />Yuz bilan davomatni yoqish</label>
        <label className="chk"><input type="checkbox" checked={!!face.requireBlink} onChange={(e) => setFace("requireBlink", e.target.checked)} />Ko'z qisishni talab qilish (jonli yuz tekshiruvi)</label>
        <label className="f">Aniqlik chegarasi: {Number(face.threshold ?? 0.5).toFixed(2)} (past qiymat qat'iyroq)
          <input type="range" min="0.3" max="0.8" step="0.05" value={face.threshold ?? 0.5} onChange={(e) => setFace("threshold", Number(e.target.value))} />
        </label>
        <button className="btn">Saqlash</button>
      </form>
      <form className="box" onSubmit={changePw} style={{ maxWidth: 560 }}>
        <h2>Parolni o'zgartirish</h2>
        <label className="f">Eski parol<input type="password" value={pw.oldPassword} onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })} required /></label>
        <label className="f">Yangi parol (kamida 8 belgi)<input type="password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></label>
        <button className="btn">O'zgartirish</button>
      </form>
    </>
  );
}
