import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { Camera, Check, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { api } from "../lib/api";
import {
  acquireCameraStream,
  attachStreamToVideo,
  detectSingleFromCanvasRobust,
  detectSingleFromFile,
  euclideanDistance,
  hasFaceInCanvasQuick,
  l2Normalize,
  loadModels,
  stopCamera,
  videoFrameToCanvas,
  type FacingMode,
} from "../lib/face";
import type { Student } from "../types/edumanager";

const NEED = 3;

interface FaceEnrollProps {
  student: Student;
  onClose: () => void;
  onDone: () => void;
}

export default function FaceEnroll({ student, onClose, onDone }: FaceEnrollProps) {
  const video = useRef<HTMLVideoElement | null>(null);
  const frameCanvas = useRef<HTMLCanvasElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [samples, setSamples] = useState<number[][]>([]);
  const [consent, setConsent] = useState(false);
  const [facing, setFacing] = useState<FacingMode>("user");
  const [msg, setMsg] = useState("Face ID modellari va kamera ochilmoqda…");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [faceLocked, setFaceLocked] = useState(false);

  const bootCamera = useCallback(async (mode: FacingMode, isCancelled?: () => boolean) => {
    setCameraReady(false);
    setFaceLocked(false);
    stopCamera(stream.current);
    stream.current = null;
    setErr("");
    setMsg("Kamera ochilmoqda…");

    const modelPromise = loadModels()
      .then(() => {
        if (!isCancelled?.()) setModelsReady(true);
      })
      .catch((e) => {
        if (!isCancelled?.()) {
          setErr(e instanceof Error ? e.message : "Face ID modellarini yuklab bo'lmadi.");
        }
      });

    try {
      const media = await acquireCameraStream(mode);
      if (isCancelled?.()) {
        stopCamera(media);
        return;
      }
      stream.current = media;
      if (video.current) {
        await attachStreamToVideo(video.current, media);
      }
      setCameraReady(true);
      setMsg("Face ID modellari tayyorlanmoqda…");
      await modelPromise;
      if (!isCancelled?.()) setMsg("");
    } catch (e) {
      if (!isCancelled?.()) {
        setCameraReady(false);
        setMsg("Kamera ulanmadi — qayta urinib ko'ring yoki «Rasm yuklash» tugmasidan foydalaning");
        setErr(
          e instanceof Error
            ? e.message
            : "Kamera ochilmadi (ruxsat yo'q yoki kamera ulanmagan). Rasm yuklab ham ro'yxatga olishingiz mumkin."
        );
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void bootCamera(facing, () => cancelled);
    return () => {
      cancelled = true;
      stopCamera(stream.current);
    };
  }, [facing, bootCamera]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [busy, onClose]);

  // Jonli yuz aniqlanishini tekshirish — foydalanuvchi kamerada yuzi ko'rinayotganini darhol bilishi uchun
  useEffect(() => {
    if (!cameraReady || !modelsReady) return;
    let cancelled = false;
    let checking = false;
    const id = setInterval(async () => {
      if (cancelled || checking || !video.current) return;
      const snap = videoFrameToCanvas(video.current, 420, frameCanvas.current);
      if (!snap) return;
      frameCanvas.current = snap;
      checking = true;
      try {
        const found = await hasFaceInCanvasQuick(snap);
        if (!cancelled) setFaceLocked(found);
      } catch {
        // Ignore transient preview probe errors
      } finally {
        checking = false;
      }
    }, 450);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [cameraReady, modelsReady]);

  const toggleFacing = () => {
    setFacing((prev) => (prev === "user" ? "environment" : "user"));
  };

  const acceptSample = (rawDesc: Float32Array) => {
    const normalized = l2Normalize(Array.from(rawDesc));
    if (samples.length > 0) {
      const dist = euclideanDistance(samples[0], normalized);
      if (dist > 0.48) {
        setErr(
          "Bu namuna birinchi olingan yuzga mos kelmadi. Ayni shu o'quvchini kameraga qaratib qayta oling."
        );
        return;
      }
    }
    setErr("");
    setSamples((s) => [...s, normalized].slice(0, NEED));
  };

  const capture = async () => {
    if (!video.current || !cameraReady || !modelsReady) return;
    setBusy(true);
    setErr("");
    try {
      const snap = videoFrameToCanvas(video.current, 640, frameCanvas.current);
      if (!snap) {
        setErr("Kamera tasviri hali tayyor emas, 1 soniya kuting va qayta bosing.");
        return;
      }
      frameCanvas.current = snap;
      const det = await detectSingleFromCanvasRobust(snap);
      if (!det) {
        setErr("Yuz aniqlanmadi. Kameraga biroz yaqinroq va to'g'ri qarang.");
      } else if (det.detection.box.width < 42 || det.detection.box.height < 42) {
        setErr("Yuz juda uzoqda. Kameraga biroz yaqinroq keling.");
      } else {
        acceptSample(det.descriptor);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Yuzni tahlil qilishda xatolik yuz berdi.");
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const det = await detectSingleFromFile(file);
      if (!det) {
        setErr("Yuklangan rasmda yuz topilmadi. Boshqa aniqroq rasm tanlab ko'ring.");
      } else {
        acceptSample(det.descriptor);
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Rasmni tahlil qilishda xatolik yuz berdi.");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (samples.length === 0) return;
    if (!consent) {
      setErr("Saqlash uchun pastdagi rozilik belgisini qo'ying.");
      return;
    }
    setBusy(true);
    setErr("");
    const rawAvg = samples[0].map(
      (_, i) => samples.reduce((sum, item) => sum + item[i], 0) / samples.length
    );
    const avg = l2Normalize(rawAvg);
    try {
      await api(`/students/${student._id}/face`, {
        method: "POST",
        body: { descriptor: avg, consent: true },
      });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Saqlashda xatolik");
    } finally {
      setBusy(false);
    }
  };

  const removeFace = async () => {
    setBusy(true);
    setErr("");
    try {
      await api(`/students/${student._id}/face`, { method: "DELETE" });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "O'chirishda xatolik");
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#0a1330] text-white">
      {/* Top header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#0a1330] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold tracking-tight text-white">
            <Camera className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">Yuzni ro'yxatga olish — {student.fullName}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
            <span>Namuna: {samples.length} / {NEED}</span>
            <span aria-hidden="true">·</span>
            <span>{facing === "user" ? "Old kamera" : "Orqa kamera"}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cameraReady && (
            <button
              type="button"
              onClick={() => void bootCamera(facing)}
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0a1330] hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4" />
              Kamerani yoqish
            </button>
          )}
          <button
            type="button"
            onClick={toggleFacing}
            disabled={busy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">
              {facing === "user" ? "Orqa kamera" : "Old kamera"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" />
            Rasm yuklash
          </button>
          {student.hasFace && (
            <button
              type="button"
              onClick={removeFace}
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-600/20 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-200 hover:bg-rose-600/40 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              O'chirish
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <X className="h-4 w-4" />
            Yopish
          </button>
        </div>
      </div>

      {/* Fullscreen camera viewport */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-black">
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`}
        />

        <div
          className={`pointer-events-none absolute left-1/2 top-1/2 h-[64%] aspect-[3/4] max-h-[460px] max-w-[82vw] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors duration-150 shadow-[0_0_0_9999px_rgba(10,19,48,0.22)] ${
            faceLocked
              ? "border-emerald-400 shadow-[0_0_0_9999px_rgba(10,19,48,0.18)]"
              : "border-dashed border-white/80"
          }`}
        />

        {err && (
          <div className="pointer-events-none absolute inset-x-4 top-4 mx-auto max-w-xl">
            <div className="rounded-xl border border-rose-300 bg-rose-600/95 px-4 py-3 text-center text-xs sm:text-sm font-semibold text-white shadow-xl">
              {err}
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a1330]/95 via-[#0a1330]/65 to-transparent px-5 pb-4 pt-10 text-center">
          <div className="text-sm sm:text-base font-semibold text-white">
            {msg ||
              (faceLocked
                ? `Yuz aniqlandi — «Rasmga olish» tugmasini bosing (${samples.length}/${NEED})`
                : `Namuna: ${samples.length}/${NEED} · Yuzingizni ramka ichiga tuting`)}
          </div>
        </div>
      </div>

      {/* Bottom consent & actions dock */}
      <div className="border-t border-white/15 bg-[#0a1330] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-xs sm:text-sm text-slate-200">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (e.target.checked) setErr("");
              }}
              className="h-4 w-4 shrink-0 rounded border-white/40 accent-emerald-500"
            />
            <span>
              O'quvchi (voyaga yetmagan bo'lsa, ota-onasi) yuz shablonini saqlashga rozilik berdi
            </span>
          </label>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUpload}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2.5 ml-auto shrink-0">
            {samples.length > 0 && (
              <button
                type="button"
                onClick={save}
                disabled={busy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Check className="h-4 w-4" />
                Saqlash ({samples.length})
              </button>
            )}
            {samples.length < NEED && (
              <button
                type="button"
                onClick={capture}
                disabled={busy || !cameraReady || !modelsReady}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0a1330] shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4" />
                {busy ? "Tekshirilmoqda…" : `Rasmga olish (${samples.length}/${NEED})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
