import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ login: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await login(f.login, f.password); nav("/"); }
    catch (e2) { setErr(e2.message); }
    setBusy(false);
  };

  return (
    <div className="login">
      <form onSubmit={submit}>
        <h1>EduManager</h1>
        <p className="sub">O'quv markazingizni boshqarish tizimi</p>
        {err && <div className="err">{err}</div>}
        <label className="f">Login<input value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} autoComplete="username" required /></label>
        <label className="f">Parol<input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" required /></label>
        <button className="btn" style={{ width: "100%" }} disabled={busy}>{busy ? "Kirilmoqda…" : "Kirish"}</button>
      </form>
    </div>
  );
}
