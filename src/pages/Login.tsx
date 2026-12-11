import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, GraduationCap } from "lucide-react";
import { motion } from "motion/react";
import { PasswordInput } from "../components/PasswordInput";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [platformName, setPlatformName] = useState("EduManager");
  const [form, setForm] = useState({ login: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ platformName?: string }>("/public/settings")
      .then((d) => {
        if (d.platformName) setPlatformName(d.platformName);
      })
      .catch(() => {});
  }, []);

  if (user) return <Navigate to="/" replace />;

  const normalizeLoginInput = (v: string) =>
    v
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .toLowerCase()
      .trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await login(normalizeLoginInput(form.login), form.password);
      nav("/");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Kirishda xatolik yuz berdi");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-[#f8faff] px-4 py-10 text-[#0a1330]">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: EASE }}
        className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl md:grid-cols-12"
      >
        <div className="flex flex-col justify-between bg-[#0a1330] p-8 text-white md:col-span-5">
          <div className="flex flex-col items-start">
            <Link
              to="/"
              className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#0a1330] hover:shadow-md"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
              <span>Asosiy sahifa</span>
            </Link>

            <div className="mt-10 flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#0a1330] shadow-sm">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="text-2xl font-bold tracking-tight text-white">{platformName}</span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              O'quv markazingizning barcha jarayonlari — o'quvchilar, guruhlar, to'lovlar va Face ID
              davomat yagona xavfsiz tizimda.
            </p>
          </div>

          <ul className="mt-10 space-y-2.5 border-t border-white/15 pt-6 text-xs text-slate-200">
            {[
              "Admin, Menejer, O'qituvchi, O'quvchi va SuperAdmin kirishi",
              "Old va orqa kamera hamda rasm orqali Face ID davomat",
              "Real vaqtda qarzdorlik, baholar va to'lovlar hisoboti",
            ].map((item, idx) => (
              <motion.li
                key={item}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: 0.12 + idx * 0.07, ease: EASE }}
                className="flex items-center gap-2"
              >
                <Check className="h-3.5 w-3.5 text-white shrink-0" />
                <span>{item}</span>
              </motion.li>
            ))}
          </ul>
        </div>

        <div className="bg-white p-8 text-[#0a1330] sm:p-10 md:col-span-7">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-[#0a1330]">Tizimga kirish</h1>
            <p className="mt-1 text-sm text-slate-500">
              Shaxsiy hisobingiz ma'lumotlarini kiriting
            </p>
          </div>

          {err && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800"
            >
              {err}
            </motion.div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Login
              </span>
              <input
                type="text"
                value={form.login}
                onChange={(e) => setForm({ ...form, login: e.target.value })}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                placeholder="Loginingizni kiriting"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] placeholder:text-slate-400 transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Parol
              </span>
              <PasswordInput
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                autoComplete="current-password"
                required
                placeholder="Parolingizni kiriting"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] placeholder:text-slate-400 transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="mt-2 w-full rounded-full bg-[#0a1330] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-[#0a1330]/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-xl hover:shadow-[#0a1330]/25 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-[#0a1330] disabled:opacity-60"
            >
              {busy ? "Kirilmoqda…" : "Kirish"}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
