import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Check, RefreshCw, Trash2, Upload } from "lucide-react";
import { api } from "../lib/api";
import {
  acquireCameraStream,
  attachStreamToVideo,
  detOptions,
  detectSingleFromFile,
  euclideanDistance,
  faceapi,
  l2Normalize,
  loadModels,
  stopCamera,
  type FacingMode,
} from "../lib/face";
import type { Student } from "../types/edumanager";
import { Modal } from "./Modal";

const NEED = 3;

interface FaceEnrollProps {
  student: Student;
  onClose: () => void;
  onDone: () => void;
}

export default function FaceEnroll({ student, onClose, onDone }: FaceEnrollProps) {
  const video = useRef<HTMLVideoElement | null>(null);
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

  const bootCamera = useCallback(async (mode: FacingMode, isCancelled?: () => boolean) => {
    setCameraReady(false);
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
        setMsg("Kamera ulanmadi — tugma orqali qayta urinib ko'ring yoki rasm yuklang");
        setErr(
          e instanceof Error
            ? e.message
            : "Kamera ochilmadi (ruxsat yo'q yoki kamera ulanmagan). Yuz rasmini yuklab ham ro'yxatga olishingiz mumkin."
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

  const toggleFacing = () => {
    setFacing((prev) => (prev === "user" ? "environment" : "user"));
  };

  const acceptSample = (rawDesc: Float32Array) => {
    const normalized = l2Normalize(Array.from(rawDesc));
    if (samples.length > 0) {
      const dist = euclideanDistance(samples[0], normalized);
      if (dist > 0.40) {
        setErr(
          "Bu namuna birinchi olingan yuzga yetarlicha mos kelmadi. Iltimos, ayni shu o'quvchini aniqroq yorug'likda qayta oling."
        );
        return;
      }
    }
    setSamples((s) => [...s, normalized].slice(0, NEED));
  };

  const capture = async () => {
    if (!video.current || !cameraReady || !modelsReady) return;
    setBusy(true);
    setErr("");
    try {
      const det = await faceapi
        .detectSingleFace(video.current, detOptions())
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!det) {
        setErr("Yuz topilmadi. Kameraga to'g'ri qarang va yorug'likni tekshiring.");
      } else if (det.detection.box.width < 80 || det.detection.box.height < 80) {
        setErr("Yuz juda uzoqda. Kameraga biroz yaqinroq keling.");
      } else {
        acceptSample(det.descriptor);
      }
    } catch {
      setErr("Yuzni tahlil qilishda xatolik yuz berdi.");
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
        setErr("Yuklangan rasmda yuz topilmadi. Aniqroq portret rasm tanlang.");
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

  return (
    <Modal
      title="Yuzni ro'yxatga olish"
      subtitle={`${student.fullName} · 3 ta namuna olinib o'rtachasi saqlanadi`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">
            Kamera: {facing === "user" ? "Old kamera" : "Orqa kamera"}
          </span>
          <div className="flex items-center gap-2">
            {!cameraReady && (
              <button
                type="button"
                onClick={() => void bootCamera(facing)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142352] disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                Kamerani yoqish
              </button>
            )}
            <button
              type="button"
              onClick={toggleFacing}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {facing === "user" ? "Orqa kameraga o'tish" : "Old kameraga o'tish"}
            </button>
          </div>
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#0a1330] border border-slate-200">
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`}
          />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/75" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a1330]/90 via-[#0a1330]/50 to-transparent px-4 py-3 text-center text-xs font-medium text-white">
            {msg || `Namuna: ${samples.length}/${NEED} · Yuzingizni ramka ichida ushlang`}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>Namuna progressi</span>
          <span className="font-mono tabular-nums font-semibold text-[#0a1330]">
            {samples.length} / {NEED}
          </span>
        </div>

        {err && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {err}
          </div>
        )}

        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 cursor-pointer rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0a1330]"
          />
          <span>
            O'quvchi (voyaga yetmagan bo'lsa, ota-onasi) yuz shablonini shifrlangan holda
            saqlashga rozilik berdi
          </span>
        </label>

        {samples.length > 0 && !consent && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            Saqlash tugmasi faol bo'lishi uchun yuqoridagi rozilik belgisini qo'ying.
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoUpload}
          className="hidden"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-2">
            {student.hasFace && (
              <button
                type="button"
                onClick={removeFace}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                O'chirish
              </button>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy || !modelsReady}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0a1330] hover:bg-slate-100 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Rasm yuklash
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
            >
              Yopish
            </button>
            {samples.length < NEED ? (
              <div className="flex items-center gap-2">
                {samples.length > 0 && (
                  <button
                    type="button"
                    onClick={save}
                    disabled={busy || !consent}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    Saqlash ({samples.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={capture}
                  disabled={busy || !cameraReady || !modelsReady}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-4 py-2 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  Rasmga olish ({samples.length}/{NEED})
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={save}
                disabled={busy || !consent}
                className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                Saqlash
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
