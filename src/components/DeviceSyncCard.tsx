import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CloudUpload, Database, Download, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  api,
  checkServerHealth,
  isUsingLocalToken,
  setTokens,
  type ServerHealth,
} from "../lib/api";
import { exportLocalStoreJson, importLocalStoreJson } from "../lib/localApi";

export default function DeviceSyncCard() {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [localSession, setLocalSession] = useState(() => isUsingLocalToken());
  const [hasLocalBackup, setHasLocalBackup] = useState(false);
  const [superPw, setSuperPw] = useState("");
  const [migrating, setMigrating] = useState(false);

  useEffect(() => {
    setHasLocalBackup(Boolean(localStorage.getItem("edumanager_store_v1")));
    setLocalSession(isUsingLocalToken());
    void checkServerHealth().then(setHealth);
  }, []);

  const handleExport = () => {
    try {
      const json = exportLocalStoreJson();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `edumanager-backup-${new Date().toLocaleDateString("en-CA")}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMsg({ t: "Zaxira fayli yuklab olindi. Uni boshqa qurilmada import qilishingiz mumkin.", err: false });
    } catch {
      setMsg({ t: "Eksport qilishda xatolik yuz berdi.", err: true });
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      if (health?.ok && user?.role === "superadmin" && !localSession) {
        await api("/super/import-store", { method: "POST", body: JSON.parse(text) });
        setMsg({ t: "Ma'lumotlar server bazasiga yuklandi! Sahifa yangilanmoqda…", err: false });
        setTimeout(() => window.location.reload(), 800);
        return;
      }
      importLocalStoreJson(text);
      setMsg({ t: "Ma'lumotlar muvaffaqiyatli yuklandi! Sahifa yangilanmoqda…", err: false });
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      setMsg({ t: err instanceof Error ? err.message : "Faylni o'qishda xatolik", err: true });
    }
  };

  const handlePushLocalToServer = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setMigrating(true);
    setMsg({ t: "", err: false });
    try {
      const raw = exportLocalStoreJson();
      const parsed = JSON.parse(raw);
      if (localSession) {
        if (!superPw.trim()) {
          setMsg({ t: "Serverga ulanish uchun SuperAdmin parolini kiriting.", err: true });
          setMigrating(false);
          return;
        }
        const authRes = await api<{ accessToken: string; refreshToken: string }>("/auth/login", {
          method: "POST",
          body: { login: user?.login || "superadmin", password: superPw },
        });
        setTokens(authRes.accessToken, authRes.refreshToken);
        setLocalSession(false);
      }
      const res = await api<{ centers: number; users: number }>("/super/import-store", {
        method: "POST",
        body: parsed,
      });
      setMsg({
        t: `Barcha ma'lumotlar (${res.centers} ta markaz, ${res.users} ta foydalanuvchi) server bazasiga ko'chirildi! Endi telefon va kompyuterda bir xil ma'lumot chiqadi.`,
        err: false,
      });
      setTimeout(() => window.location.reload(), 1000);
    } catch (err) {
      setMsg({
        t: err instanceof Error ? err.message : "Serverga yuklashda xatolik yuz berdi",
        err: true,
      });
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0a1330]">
            Qurilmalararo sinxronizatsiya (Kompyuter ↔ Telefon)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Kompyuter va telefon bitta hisob hamda markazlarni ko'rishi uchun umumiy server va MongoDB
            bazasiga ulangan bo'lishi kerak.
          </p>
        </div>

        {health && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Database className="h-3.5 w-3.5 text-[#0a1330]" />
            {health.database === "mongodb" ? (
              <span className="text-emerald-700">MongoDB ulangan</span>
            ) : health.database === "memory" ? (
              <span className="text-amber-700">Vaqtinchalik server xotirasi</span>
            ) : (
              <span className="text-rose-700">Lokal brauzer rejimi</span>
            )}
          </div>
        )}
      </div>

      {health?.database === "memory" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          <strong>Diqqat:</strong> Serverda umumiy MongoDB bazasi ulanmagan (
          {health.error ? `xato: ${health.error}` : "MONGODB_URI kiritilmagan"}). Kompyuter va telefon
          doim bitta ma'lumotni ko'rishi uchun Vercel Environment Variables bo'limiga{" "}
          <span className="font-mono font-semibold">MONGODB_URI</span> ni qo'shib Redeploy qiling.
        </div>
      )}

      {localSession && health?.ok && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900">
          Bu qurilma hozir eski lokal brauzer sessiyasidan foydalanmoqda.{" "}
          {user?.role === "superadmin"
            ? "Pastdagi tugma orqali ushbu qurilmadagi markaz va loginlarni server bazasiga ko'chirishingiz mumkin."
            : "Tizimdan chiqib qayta kirsangiz, umumiy server bazasiga ulanasiz."}
        </div>
      )}

      {msg.t && (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            msg.err
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {msg.t}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImport}
        className="hidden"
      />

      {user?.role === "superadmin" && health?.ok && (localSession || hasLocalBackup) && (
        <form
          onSubmit={handlePushLocalToServer}
          className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
        >
          {localSession && (
            <input
              type="password"
              value={superPw}
              onChange={(e) => setSuperPw(e.target.value)}
              placeholder="SuperAdmin paroli"
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          )}
          <button
            type="submit"
            disabled={migrating}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-[#142352] disabled:opacity-60"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            {migrating
              ? "Yuklanmoqda…"
              : "Ushbu qurilmadagi ma'lumotlarni server (MongoDB)ga yuklash"}
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0a1330] transition-colors hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5" />
          Zaxira faylini yuklab olish (Eksport)
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0a1330] transition-colors hover:bg-slate-100"
        >
          <Upload className="h-3.5 w-3.5" />
          Fayldan yuklash (Import)
        </button>
      </div>
    </div>
  );
}

