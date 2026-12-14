import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  RefreshCw,
  Save,
  ScanFace,
  Upload,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import {
  acquireCameraStream,
  attachStreamToVideo,
  detOptions,
  detectAllFromFile,
  euclideanDistance,
  faceapi,
  l2Normalize,
  loadModels,
  stopCamera,
  type FacingMode,
} from "../lib/face";
import type { AttendanceFacesResponse, AttendanceStatus, Group } from "../types/edumanager";

const LABEL: Record<AttendanceStatus, string> = {
  present: "Keldi",
  late: "Kech qoldi",
  absent: "Kelmadi",
  excused: "Sababli",
};

const TEXT_COLOR: Record<AttendanceStatus, string> = {
  present: "text-emerald-700",
  late: "text-amber-700",
  absent: "text-rose-700",
  excused: "text-slate-600",
};

interface EnrolledDescriptor {
  id: string;
  fullName: string;
  descriptor: number[];
}

interface RecognitionBanner {
  type: "success" | "rejected";
  name?: string;
  confidence?: number;
  message: string;
  time: string;
}

const MIN_FACE_BOX_PX = 55;
const AMBIGUITY_MARGIN = 0.05;
const DETECT_MAX_DIM = 480;

export default function Attendance() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [gid, setGid] = useState("");
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [info, setInfo] = useState<AttendanceFacesResponse | null>(null);
  const [status, setStatus] = useState<Record<string, AttendanceStatus>>({});
  const [method, setMethod] = useState<Record<string, "face" | "manual">>({});
  const [facing, setFacing] = useState<FacingMode>("user");
  const [banner, setBanner] = useState<RecognitionBanner | null>(null);
  const [recentNames, setRecentNames] = useState<string[]>([]);
  const [liveHint, setLiveHint] = useState("");
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });

  const video = useRef<HTMLVideoElement | null>(null);
  const frameCanvas = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runningRef = useRef(false);
  const stream = useRef<MediaStream | null>(null);
  const enrolledRef = useRef<EnrolledDescriptor[]>([]);
  const busy = useRef(false);
  const emptyFrames = useRef(0);
  const infoRef = useRef<AttendanceFacesResponse | null>(null);

  const stop = useCallback(() => {
    runningRef.current = false;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    stopCamera(stream.current);
    stream.current = null;
    emptyFrames.current = 0;
    setRunning(false);
    setLiveHint("");
  }, []);

  useEffect(() => {
    void loadModels().catch(() => {});
    api<{ items: Group[] }>("/groups?status=active")
      .then((d) => {
        setGroups(d.items);
        if (d.items.length > 0) setGid(d.items[0]._id);
      })
      .catch((e) => setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true }));
    return stop;
  }, [stop]);

  useEffect(() => {
    if (!running) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [running, stop]);

  useEffect(() => {
    stop();
    setInfo(null);
    setStatus({});
    setMethod({});
    setBanner(null);
    setRecentNames([]);
    if (!gid) return;

    Promise.all([
      api<AttendanceFacesResponse>(`/attendance/faces?groupId=${gid}`),
      api<{ items: Array<{ studentId: string; status: AttendanceStatus; method: "face" | "manual" }> }>(
        `/attendance?groupId=${gid}&date=${date}`
      ),
    ])
      .then(([f, a]) => {
        setInfo(f);
        infoRef.current = f;
        setStatus(Object.fromEntries(a.items.map((x) => [x.studentId, x.status])));
        setMethod(Object.fromEntries(a.items.map((x) => [x.studentId, x.method])));
      })
      .catch((e) => setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true }));
  }, [gid, date, stop]);

  function buildEnrolled(f: AttendanceFacesResponse): EnrolledDescriptor[] {
    return f.students
      .filter((s): s is typeof s & { descriptor: number[] } => Array.isArray(s.descriptor))
      .map((s) => ({
        id: s._id,
        fullName: s.fullName,
        descriptor: l2Normalize(s.descriptor),
      }));
  }

  function matchDescriptor(
    rawDescriptor: Float32Array,
    enrolled: EnrolledDescriptor[],
    configuredThreshold: number
  ):
    | { matched: true; student: EnrolledDescriptor; distance: number; confidence: number }
    | { matched: false; reason: "threshold" | "ambiguous"; bestDistance: number } {
    const query = l2Normalize(Array.from(rawDescriptor));
    // Qat'iy chegara — yaqin qarindoshlar (aka-uka) bir-biriga o'xshasa ham xato o'tmasligi uchun
    const effectiveThreshold = Math.min(configuredThreshold || 0.38, 0.42);

    let best: EnrolledDescriptor | null = null;
    let bestDist = Infinity;
    let secondDist = Infinity;

    for (const candidate of enrolled) {
      const d = euclideanDistance(query, candidate.descriptor);
      if (d < bestDist) {
        secondDist = bestDist;
        bestDist = d;
        best = candidate;
      } else if (d < secondDist) {
        secondDist = d;
      }
    }

    if (!best || bestDist > effectiveThreshold) {
      return { matched: false, reason: "threshold", bestDistance: bestDist };
    }

    if (enrolled.length > 1 && secondDist - bestDist < AMBIGUITY_MARGIN) {
      return { matched: false, reason: "ambiguous", bestDistance: bestDist };
    }

    const confidence = Math.max(55, Math.min(99, Math.round((1 - bestDist / 0.65) * 100)));
    return { matched: true, student: best, distance: bestDist, confidence };
  }

  function getDetectInput(vid: HTMLVideoElement): HTMLCanvasElement | HTMLVideoElement {
    const vw = vid.videoWidth;
    const vh = vid.videoHeight;
    if (!vw || !vh) return vid;
    const scale = Math.min(1, DETECT_MAX_DIM / Math.max(vw, vh));
    const w = Math.max(1, Math.round(vw * scale));
    const h = Math.max(1, Math.round(vh * scale));
    if (!frameCanvas.current) {
      frameCanvas.current = document.createElement("canvas");
    }
    const canvas = frameCanvas.current;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return vid;
    ctx.drawImage(vid, 0, 0, w, h);
    return canvas;
  }

  async function tick() {
    if (busy.current || !video.current || !infoRef.current || enrolledRef.current.length === 0) return;
    if (video.current.readyState < 2 || video.current.videoWidth === 0) return;
    busy.current = true;
    try {
      const input = getDetectInput(video.current);
      const dets = await faceapi
        .detectAllFaces(input, detOptions())
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (!dets.length) {
        emptyFrames.current += 1;
        if (emptyFrames.current > 10) {
          setLiveHint("Yuz aniqlanmayapti — yorug'roq joyda, kameraga to'g'ri qarang");
        }
        return;
      }
      emptyFrames.current = 0;

      const enrolled = enrolledRef.current;
      const threshold = infoRef.current.settings.threshold ?? 0.38;

      for (const d of dets) {
        const box = d.detection.box;
        if (box.width < MIN_FACE_BOX_PX || box.height < MIN_FACE_BOX_PX) {
          setLiveHint("Kameraga biroz yaqinroq keling");
          continue;
        }

        const res = matchDescriptor(d.descriptor, enrolled, threshold);
        if (res.matched === false) {
          setLiveHint(
            `Yuz tanilmadi — mos kelmadi (masofa ${res.bestDistance.toFixed(2)}, chegara ${Math.min(threshold || 0.38, 0.42).toFixed(2)})`
          );
          setBanner({
            type: "rejected",
            message:
              res.reason === "ambiguous"
                ? "Ikki yuz o'xshash — kameraga to'g'ri va yaqinroq qarang"
                : "Yuz tanilmadi — ro'yxatdagi o'quvchiga mos kelmadi",
            time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          });
          continue;
        }

        const { student, confidence } = res;
        // Bir qarashda (darhol birinchi mos kadrda) davomatga o'tkaziladi
        setStatus((s) =>
          s[student.id] === "present" || s[student.id] === "late" ? s : { ...s, [student.id]: "present" }
        );
        setMethod((m) => ({ ...m, [student.id]: "face" }));
        setRecentNames((prev) =>
          prev[0] === student.fullName ? prev : [student.fullName, ...prev.filter((n) => n !== student.fullName)].slice(0, 4)
        );
        setLiveHint(`KELDI: ${student.fullName} (${confidence}%)`);
        setBanner({
          type: "success",
          name: student.fullName,
          confidence,
          message: "KELDI — Face ID tasdiqlandi",
          time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        });
      }
    } catch (err) {
      console.error("Face ID tick xatosi:", err);
      setLiveHint(`Face ID xatosi: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      busy.current = false;
    }
  }

  function scheduleLoop() {
    if (!runningRef.current) return;
    timer.current = setTimeout(async () => {
      await tick();
      scheduleLoop();
    }, 30);
  }

  async function startWithMode(mode: FacingMode) {
    const f = infoRef.current;
    if (!f || !video.current) return;
    const enrolled = buildEnrolled(f);
    if (!enrolled.length) {
      setMsg({
        t: "Bu guruhda yuzi ro'yxatga olingan o'quvchi yo'q. Avval «O'quvchilar» bo'limida yuzni qo'shing.",
        err: true,
      });
      return;
    }

    stopCamera(stream.current);
    stream.current = null;
    runningRef.current = false;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }

    emptyFrames.current = 0;
    setMsg({ t: "Kamera ochilmoqda…", err: false });
    setLiveHint("Kamera ochilmoqda…");
    setRunning(true);
    try {
      // Muhim: brauzer bosish harakatini yo'qotmasligi uchun kamerani modellardan OLDIN so'raymiz
      const media = await acquireCameraStream(mode);
      stream.current = media;
      await attachStreamToVideo(video.current, media);
      setLiveHint("Face ID tayyorlanmoqda…");
      await loadModels();
      enrolledRef.current = enrolled;
      runningRef.current = true;
      setLiveHint("");
      setMsg({ t: "", err: false });
      scheduleLoop();
    } catch (err) {
      stop();
      setMsg({
        t:
          err instanceof Error
            ? err.message
            : "Kamerani ochib bo'lmadi. Ruxsat bering yoki «Rasm orqali belgilash» tugmasidan foydalaning.",
        err: true,
      });
    }
  }

  const toggleFacing = () => {
    const next: FacingMode = facing === "user" ? "environment" : "user";
    setFacing(next);
    if (running) {
      void startWithMode(next);
    }
  };

  async function matchPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const f = infoRef.current;
    if (!file || !f) return;
    const enrolled = buildEnrolled(f);
    if (!enrolled.length) {
      setMsg({
        t: "Bu guruhda yuzi ro'yxatga olingan o'quvchi yo'q. Avval «O'quvchilar» bo'limida yuzni qo'shing.",
        err: true,
      });
      return;
    }
    setMsg({ t: "Rasm Face ID orqali tekshirilmoqda…", err: false });
    try {
      const dets = await detectAllFromFile(file);
      if (!dets.length) {
        setMsg({ t: "Rasmda yuz aniqlanmadi.", err: true });
        return;
      }
      const threshold = f.settings.threshold ?? 0.38;
      const matchedNames: string[] = [];
      let bestConfidence = 0;

      for (const d of dets) {
        const res = matchDescriptor(d.descriptor, enrolled, threshold);
        if (!res.matched) continue;
        const { student, confidence } = res;
        bestConfidence = Math.max(bestConfidence, confidence);
        setStatus((s) => ({ ...s, [student.id]: "present" }));
        setMethod((m) => ({ ...m, [student.id]: "face" }));
        matchedNames.push(student.fullName);
      }

      if (matchedNames.length) {
        setBanner({
          type: "success",
          name: matchedNames.join(", "),
          confidence: bestConfidence,
          message: "KELDI — rasm orqali tasdiqlandi",
          time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        });
        setMsg({ t: `Face ID orqali aniqlandi: ${matchedNames.join(", ")}`, err: false });
      } else {
        setBanner({
          type: "rejected",
          message: "Rasmdagi yuz guruh o'quvchilariga mos kelmadi",
          time: new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        });
        setMsg({ t: "Rasmdagi yuz guruh o'quvchilariga mos kelmadi.", err: true });
      }
    } catch {
      setMsg({ t: "Rasmni tahlil qilishda xatolik yuz berdi.", err: true });
    }
  }

  const mark = (id: string, st: AttendanceStatus) => {
    setStatus((s) => ({ ...s, [id]: st }));
    setMethod((m) => ({ ...m, [id]: "manual" }));
  };

  const save = async () => {
    if (!info) return;
    setSaving(true);
    try {
      const records = info.students.map((s) => ({
        studentId: s._id,
        status: status[s._id] || "absent",
        method: method[s._id] || "manual",
      }));
      const d = await api<{ saved: number; smsSent?: number }>("/attendance/bulk", {
        method: "POST",
        body: { groupId: gid, date, records },
      });
      setMsg({
        t: `Davomat saqlandi (${d.saved} ta o'quvchi${
          d.smsSent ? ` · ${d.smsSent} ta ota-onaga SMS yuborildi` : ""
        })`,
        err: false,
      });
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Saqlashda xatolik", err: true });
    } finally {
      setSaving(false);
    }
  };

  const came = info
    ? info.students.filter((s) => status[s._id] === "present" || status[s._id] === "late").length
    : 0;
  const activeGroup = groups.find((g) => g._id === gid);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Davomat</h1>
          <p className="mt-1 text-sm text-slate-500">Face ID orqali tezkor yoki qo'lda belgilash</p>
        </div>
        {info && (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#142352] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saqlanmoqda…" : "Davomatni saqlash"}
          </button>
        )}
      </div>

      {msg.t && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            msg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {msg.t}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={gid}
          onChange={(e) => setGid(e.target.value)}
          className="w-80 max-w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
        >
          <option value="">— guruhni tanlang —</option>
          {groups.map((g) => (
            <option key={g._id} value={g._id}>
              {g.name} {g.time ? `(${g.time})` : ""}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-48 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
        />
      </div>

      {info && (
        <div className="space-y-6">
          {info.faceEnabled ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#0a1330]">Face ID davomat</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Katta ekranda ochiladi · bir qarashda darhol «Keldi» belgilanadi · Kamera:{" "}
                    {facing === "user" ? "Old" : "Orqa"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={matchPhoto}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={toggleFacing}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <RefreshCw className="h-4 w-4" />
                    {facing === "user" ? "Orqa kamera" : "Old kamera"}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    Rasm orqali belgilash
                  </button>
                  <button
                    type="button"
                    onClick={() => void startWithMode(facing)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0a1330] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#142352] whitespace-nowrap"
                  >
                    <ScanFace className="h-4 w-4" />
                    Face ID davomat olish
                  </button>
                </div>
              </div>

              {!running && banner && (
                <div
                  className={`mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 px-5 py-4 ${
                    banner.type === "success"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-950"
                      : "border-rose-300 bg-rose-50 text-rose-950"
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${
                        banner.type === "success"
                          ? "bg-emerald-600 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {banner.type === "success" ? (
                        <CheckCircle2 className="h-7 w-7" />
                      ) : (
                        <AlertTriangle className="h-6 w-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase tracking-wider opacity-75">
                        {banner.message}
                      </div>
                      <div className="mt-0.5 truncate text-lg sm:text-xl font-bold tracking-tight">
                        {banner.name || "Yuz mos kelmadi"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                    {banner.confidence !== undefined && (
                      <div className="text-right">
                        <div className="text-[11px] uppercase text-emerald-800/75">O'xshashlik</div>
                        <div className="text-lg font-bold text-emerald-700">{banner.confidence}%</div>
                      </div>
                    )}
                    <div className="text-right">
                      <div className="text-[11px] uppercase opacity-65">Vaqt</div>
                      <div className="text-sm font-semibold">{banner.time}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Katta ekran (Full-viewport) Face ID davomat rejimi */}
              {typeof document !== "undefined" &&
                createPortal(
                  <div
                    className={
                      running
                        ? "fixed inset-0 z-[100] flex flex-col bg-[#0a1330] text-white"
                        : "hidden"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#0a1330] px-4 py-3 sm:px-6">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm sm:text-base font-bold tracking-tight text-white">
                          <Camera className="h-4 w-4 shrink-0 text-emerald-400" />
                          <span className="truncate">{activeGroup?.name || "Face ID davomat"}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums">
                          <span>{date}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Keldi: {came} / {info.students.length}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{facing === "user" ? "Old kamera" : "Orqa kamera"}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={toggleFacing}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span className="hidden sm:inline">
                            {facing === "user" ? "Orqa kamera" : "Old kamera"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={save}
                          disabled={saving}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Save className="h-4 w-4" />
                          {saving ? "Saqlanmoqda…" : "Saqlash"}
                        </button>
                        <button
                          type="button"
                          onClick={stop}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
                        >
                          <X className="h-4 w-4" />
                          Yopish
                        </button>
                      </div>
                    </div>

                    <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-black">
                      <video
                        ref={video}
                        autoPlay
                        muted
                        playsInline
                        className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`}
                      />

                      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[64%] aspect-[3/4] max-h-[460px] max-w-[82vw] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(10,19,48,0.22)]" />

                      {banner && (
                        <div className="pointer-events-none absolute inset-x-4 top-4 mx-auto max-w-2xl">
                          <div
                            className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-3.5 shadow-2xl ${
                              banner.type === "success"
                                ? "bg-emerald-600/95 text-white"
                                : "bg-rose-600/95 text-white"
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              {banner.type === "success" ? (
                                <CheckCircle2 className="h-8 w-8 shrink-0 text-white" />
                              ) : (
                                <AlertTriangle className="h-7 w-7 shrink-0 text-white" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
                                  {banner.message}
                                </div>
                                <div className="truncate text-xl sm:text-2xl font-bold tracking-tight text-white">
                                  {banner.name || "Yuz mos kelmadi"}
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              {banner.confidence !== undefined && (
                                <div className="text-xl font-bold">{banner.confidence}%</div>
                              )}
                              <div className="text-xs text-white/85">{banner.time}</div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a1330]/95 via-[#0a1330]/75 to-transparent px-5 pb-6 pt-12 text-center">
                        <div className="text-base sm:text-lg font-semibold text-white">
                          {liveHint || "Kameraga qarang — bir qarashda avtomatik belgilanadi"}
                        </div>
                        {recentNames.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm text-emerald-300">
                            <span className="text-slate-300">Oxirgi belgilanganlar:</span>
                            {recentNames.map((n, idx) => (
                              <span key={n} className="inline-flex items-center gap-1 font-medium">
                                {idx > 0 && <span aria-hidden="true" className="text-slate-400">·</span>}
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span>{n}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {msg.t && msg.err && (
                          <div className="mt-2 text-xs font-medium text-rose-300">{msg.t}</div>
                        )}
                      </div>
                    </div>
                  </div>,
                  document.body
                )}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-100 px-4 py-3 text-xs text-slate-600">
              Face ID joriy markaz tarifida yoki sozlamalarida yoqilmagan · davomat qo'lda belgilanadi.
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-[#0a1330]">Guruh o'quvchilari</h2>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                Keldi: {came} / {info.students.length}
              </span>
            </div>

            {info.students.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Ushbu guruhda faol o'quvchilar yo'q
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {info.students.map((s) => {
                  const st = status[s._id];
                  return (
                    <div
                      key={s._id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#0a1330]">
                            {s.fullName}
                          </span>
                          {method[s._id] === "face" && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <Check className="h-3.5 w-3.5" />
                              Face ID
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {s.descriptor
                            ? method[s._id] === "face"
                              ? "Yuz orqali aniqlandi"
                              : "Yuzi ro'yxatga olingan"
                            : "Yuzi ro'yxatga olinmagan"}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`min-w-[84px] text-right text-xs font-semibold ${
                            st ? TEXT_COLOR[st] : "text-slate-400"
                          }`}
                        >
                          {st ? LABEL[st] : "Belgilanmagan"}
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                          {(
                            [
                              ["present", "Keldi"],
                              ["late", "Kech"],
                              ["absent", "Yo'q"],
                              ["excused", "Sababli"],
                            ] as Array<[AttendanceStatus, string]>
                          ).map(([code, lbl]) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => mark(s._id, code)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                st === code
                                  ? "bg-[#0a1330] text-white font-semibold"
                                  : "text-slate-600 hover:text-[#0a1330]"
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

