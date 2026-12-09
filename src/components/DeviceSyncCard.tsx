import { useRef, useState, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { exportLocalStoreJson, importLocalStoreJson } from "../lib/localApi";



export default function DeviceSyncCard() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });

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
      setMsg({ t: "Zaxira fayli yuklab olindi. Uni telefoningizda import qilishingiz mumkin.", err: false });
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
      importLocalStoreJson(text);
      setMsg({ t: "Ma'lumotlar muvaffaqiyatli yuklandi! Sahifa yangilanmoqda…", err: false });
      setTimeout(() => window.location.reload(), 800);
    } catch (err) {
      setMsg({ t: err instanceof Error ? err.message : "Faylni o'qishda xatolik", err: true });
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0a1330]">Qurilmalararo ko'chirish (Kompyuter ↔ Telefon)</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Statik Vercel havolasida yangi ochilgan markazlar, hisoblar va o'quvchi ma'lumotlari brauzer xotirasida
          saqlanadi. Kompyuterdagi ma'lumotlarni telefonga o'tkazish uchun faylni yuklab olib, telefonda import qiling.
        </p>
      </div>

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

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-[#142352]"
        >
          <Download className="h-3.5 w-3.5" />
          Ma'lumotlarni yuklab olish (Eksport)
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
