import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, CameraOff, Check, Save, Upload } from "lucide-react";
import { api } from "../lib/api";
import {
  detOptions,
  detectAllFromFile,
  ear,
  faceapi,
  loadModels,
  startCamera,
  stopCamera,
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

export default function Attendance() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [gid, setGid] = useState("");
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [info, setInfo] = useState<AttendanceFacesResponse | null>(null);
  const [status, setStatus] = useState<Record<string, AttendanceStatus>>({});
  const [method, setMethod] = useState<Record<string, "face" | "manual">>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [recognizedName, setRecognizedName] = useState("");
  const [liveHint, setLiveHint] = useState("");
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });

  const video = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runningRef = useRef(false);
  const stream = useRef<MediaStream | null>(null);
  const matcher = useRef<faceapi.FaceMatcher | null>(null);
  const blink = useRef<Record<string, { closed: boolean; ok: boolean }>>({});
  const busy = useRef(false);
  const infoRef = useRef<AttendanceFacesResponse | null>(null);

  function stop() {
    runningRef.current = false;
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    stopCamera(stream.current);
    stream.current = null;
    setRunning(false);
    setLiveHint("");
  }

  useEffect(() => {
    api<{ items: Group[] }>("/groups?status=active")
      .then((d) => {
        setGroups(d.items);
        if (d.items.length > 0) setGid(d.items[0]._id);
      })
      .catch((e) => setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true }));
    return stop;
  }, []);

  useEffect(() => {
    stop();
    setInfo(null);
    setStatus({});
    setMethod({});
    setPending({});
    setRecognizedName("");
    blink.current = {};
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
  }, [gid, date]);

  async function tick() {
    if (busy.current || !video.current || !matcher.current || !infoRef.current) return;
    if (video.current.readyState < 2 || video.current.videoWidth === 0) return;
    busy.current = true;
    try {
      const dets = await faceapi
        .detectAllFaces(video.current, detOptions())
        .withFaceLandmarks()
        .withFaceDescriptors();

      const activeMatcher = matcher.current;
      for (const d of dets) {
        const best: faceapi.FaceMatch = activeMatcher.findBestMatch(d.descriptor);
        if (best.label === "unknown") continue;
        const id: string = best.label;
        const studentName = infoRef.current.students.find((s) => s._id === id)?.fullName || "";
        const need = infoRef.current.settings.requireBlink;
        const st = (blink.current[id] ||= { closed: false, ok: !need });
        const e = (ear(d.landmarks.getLeftEye()) + ear(d.landmarks.getRightEye())) / 2;
        if (e < 0.25) st.closed = true;
        else if (st.closed && e > 0.265) st.ok = true;

        if (st.ok) {
          setStatus((s) => (s[id] === "present" || s[id] === "late" ? s : { ...s, [id]: "present" }));
          setMethod((m) => ({ ...m, [id]: "face" }));
          if (studentName) {
            setRecognizedName(studentName);
            setLiveHint(`Tasdiqlandi: ${studentName}`);
          }
          setPending((p) => {
            if (!p[id]) return p;
            const { [id]: _, ...rest } = p;
            return rest;
          });
        } else {
          setPending((p) => (p[id] ? p : { ...p, [id]: true }));
          if (studentName) {
            setLiveHint(`Aniqlandi: ${studentName} — ko'zingizni qisib oching`);
          }
        }
      }
    } catch {
      // Skip transient detection frame errors
    } finally {
      busy.current = false;
    }
  }

  function scheduleLoop() {
    if (!runningRef.current) return;
    timer.current = setTimeout(async () => {
      await tick();
      scheduleLoop();
    }, 80);
  }

  function buildMatcher(f: AttendanceFacesResponse) {
    const labeled = f.students
      .filter((s): s is typeof s & { descriptor: number[] } => Array.isArray(s.descriptor))
      .map(
        (s) => new faceapi.LabeledFaceDescriptors(s._id, [Float32Array.from(s.descriptor)])
      );
    if (!labeled.length) return null;
    return new faceapi.FaceMatcher(labeled, f.settings.threshold);
  }

  async function start() {
    const f = infoRef.current;
    if (!f || !video.current) return;
    const built = buildMatcher(f);
    if (!built) {
      setMsg({
        t: "Bu guruhda yuzi ro'yxatga olingan o'quvchi yo'q. Avval «O'quvchilar» bo'limida yuzni qo'shing.",
        err: true,
      });
      return;
    }

    setMsg({ t: "Face ID modellari yuklanmoqda…", err: false });
    setRunning(true);
    try {
      await loadModels();
      matcher.current = built;
      stream.current = await startCamera(video.current);
      runningRef.current = true;
      setMsg({ t: "", err: false });
      scheduleLoop();
    } catch {
      stop();
      setMsg({
        t: "Kamerani ochib bo'lmadi. Ruxsat bering yoki «Rasm orqali belgilash» tugmasidan foydalaning.",
        err: true,
      });
    }
  }

  async function matchPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const f = infoRef.current;
    if (!file || !f) return;
    const built = buildMatcher(f);
    if (!built) {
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
      const matchedNames: string[] = [];
      for (const d of dets) {
        const best: faceapi.FaceMatch = built.findBestMatch(d.descriptor);
        if (best.label === "unknown") continue;
        const id = best.label;
        const stName = f.students.find((s) => s._id === id)?.fullName;
        setStatus((s) => ({ ...s, [id]: "present" }));
        setMethod((m) => ({ ...m, [id]: "face" }));
        if (stName) matchedNames.push(stName);
      }
      if (matchedNames.length) {
        setRecognizedName(matchedNames.join(", "));
        setMsg({ t: `Face ID orqali aniqlandi: ${matchedNames.join(", ")}`, err: false });
      } else {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Davomat</h1>
          <p className="mt-1 text-sm text-slate-500">Yuz bilan avtomatik yoki qo'lda belgilash</p>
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
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#0a1330]">Face ID kamera</h2>
                  <p className="text-xs text-slate-500">
                    {info.settings.requireBlink
                      ? "Jonli tekshiruv yoqilgan · aniqlanganda ko'zingizni qisib oching"
                      : "Kameraga qaralganda avtomatik belgilanadi"}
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
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    Rasm orqali belgilash
                  </button>
                  {!running ? (
                    <button
                      type="button"
                      onClick={start}
                      className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
                    >
                      <Camera className="h-4 w-4" />
                      Kamerani yoqish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stop}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                    >
                      <CameraOff className="h-4 w-4" />
                      Kamerani o'chirish
                    </button>
                  )}
                </div>
              </div>

              {recognizedName && (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                  Face ID orqali aniqlandi: {recognizedName}
                </div>
              )}

              <div
                className={`relative mt-4 aspect-[4/3] w-full max-w-lg overflow-hidden rounded-xl bg-[#0a1330] border border-slate-200 ${
                  running ? "block" : "hidden"
                }`}
              >
                <video
                  ref={video}
                  muted
                  playsInline
                  className="h-full w-full -scale-x-100 object-cover"
                />
                <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[42%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/80" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a1330]/90 via-[#0a1330]/50 to-transparent px-4 py-3 text-center text-xs font-medium text-white">
                  {liveHint ||
                    (info.settings.requireBlink
                      ? "Kameraga qarab, ko'zingizni qisib oching"
                      : "Kameraga qarang")}
                </div>
              </div>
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
                  const isPendingBlink =
                    pending[s._id] && st !== "present" && st !== "late";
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
                        {isPendingBlink && (
                          <span className="text-xs font-semibold text-amber-700">
                            Ko'z qising
                          </span>
                        )}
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
