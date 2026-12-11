import { useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import DeviceSyncCard from "../components/DeviceSyncCard";
import { PasswordInput } from "../components/PasswordInput";
import { useAuth } from "../context/AuthContext";
import { api, fmtDate } from "../lib/api";
import type { Center } from "../types/edumanager";

const STATUS_LABEL: Record<Center["status"], string> = {
  trial: "Sinov muddati",
  active: "Faol",
  blocked: "Bloklangan",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10";

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Settings() {
  const { reloadMe } = useAuth();
  const [c, setC] = useState<Center | null>(null);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [pw, setPw] = useState({ oldPassword: "", newPassword: "" });
  const [savingCenter, setSavingCenter] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    api<Center>("/settings")
      .then(setC)
      .catch((e) => setMsg({ t: e instanceof Error ? e.message : "Yuklashda xatolik", err: true }));
  }, []);

  if (!c) {
    return <div className="text-sm text-slate-500">Yuklanmoqda…</div>;
  }

  const face = c.settings?.faceId || { enabled: false, threshold: 0.38, requireBlink: true };
  const setFace = (k: "enabled" | "threshold" | "requireBlink", v: boolean | number) =>
    setC({ ...c, settings: { ...c.settings, faceId: { ...face, [k]: v } } });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCenter(true);
    try {
      const d = await api<Center>("/settings", {
        method: "PUT",
        body: {
          name: c.name,
          phone: c.phone,
          address: c.address,
          city: c.city,
          settings: c.settings,
        },
      });
      setC({ ...c, ...d });
      await reloadMe();
      setMsg({ t: "Sozlamalar muvaffaqiyatli saqlandi", err: false });
    } catch (e2) {
      setMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setSavingCenter(false);
    }
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await api("/auth/password", { method: "POST", body: pw });
      setPw({ oldPassword: "", newPassword: "" });
      setMsg({ t: "Parol muvaffaqiyatli o'zgartirildi", err: false });
    } catch (e2) {
      setMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setSavingPw(false);
    }
  };

  const ends = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Sozlamalar</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tarif: {c.plan?.name || "belgilanmagan"} · {STATUS_LABEL[c.status]} · Tugash sanasi:{" "}
          <span className="font-mono tabular-nums">{fmtDate(ends)}</span>
        </p>
      </div>

      {msg.t && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-lg border px-4 py-3 text-sm ${
            msg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 font-medium text-emerald-800"
          }`}
        >
          {msg.t}
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          onSubmit={save}
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <h2 className="text-lg font-semibold text-[#0a1330]">Markaz ma'lumotlari va Face ID</h2>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Markaz nomi</span>
            <input
              value={c.name || ""}
              onChange={(e) => setC({ ...c, name: e.target.value })}
              required
              className={INPUT_CLASS}
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Telefon</span>
              <input
                value={c.phone || ""}
                onChange={(e) => setC({ ...c, phone: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Shahar</span>
              <input
                value={c.city || ""}
                onChange={(e) => setC({ ...c, city: e.target.value })}
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Manzil</span>
            <input
              value={c.address || ""}
              onChange={(e) => setC({ ...c, address: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#0a1330]">Face ID parametrlari</h3>
            {!c.plan?.faceId && (
              <p className="text-xs font-medium text-amber-700">
                Face ID joriy tarifga kirmagan. Foydalanish uchun tarifni oshiring.
              </p>
            )}

            <label className="flex items-center gap-2.5 text-sm text-[#0a1330] cursor-pointer">
              <input
                type="checkbox"
                checked={!!face.enabled}
                onChange={(e) => setFace("enabled", e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0a1330]"
              />
              <span>Yuz bilan davomatni yoqish</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm text-[#0a1330] cursor-pointer">
              <input
                type="checkbox"
                checked={!!face.requireBlink}
                onChange={(e) => setFace("requireBlink", e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0a1330]"
              />
              <span>Ko'z qisishni talab qilish (jonli yuz tekshiruvi)</span>
            </label>

            <label className="block pt-1">
              <div className="mb-1 flex items-center justify-between text-xs text-slate-600">
                <span>Aniqlik chegarasi (past qiymat qat'iyroq)</span>
                <span className="font-mono font-semibold tabular-nums text-[#0a1330]">
                  {Number(face.threshold ?? 0.38).toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0.28"
                max="0.55"
                step="0.02"
                value={Math.min(0.55, Math.max(0.28, Number(face.threshold ?? 0.38)))}
                onChange={(e) => setFace("threshold", Number(e.target.value))}
                className="w-full accent-[#0a1330]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Yaqin qarindoshlarni adashtirmaslik uchun 0.36–0.40 oralig'i tavsiya etiladi.
              </p>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingCenter}
            className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md active:translate-y-0 disabled:opacity-60"
          >
            {savingCenter ? "Saqlanmoqda…" : "Saqlash"}
          </button>
        </motion.form>

        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: EASE }}
          onSubmit={changePw}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <h2 className="text-lg font-semibold text-[#0a1330]">Parolni o'zgartirish</h2>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Eski parol</span>
            <PasswordInput
              value={pw.oldPassword}
              onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
              required
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">
              Yangi parol (kamida 8 belgi)
            </span>
            <PasswordInput
              minLength={8}
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              required
              className={INPUT_CLASS}
            />
          </label>
          <button
            type="submit"
            disabled={savingPw}
            className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md active:translate-y-0 disabled:opacity-60"
          >
            {savingPw ? "Saqlanmoqda…" : "Parolni yangilash"}
          </button>
        </motion.form>
      </div>

      <DeviceSyncCard />
    </div>
  );
}
