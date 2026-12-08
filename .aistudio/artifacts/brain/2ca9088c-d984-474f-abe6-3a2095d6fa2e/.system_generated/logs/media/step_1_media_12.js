import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { loadModels, startCamera, stopCamera, faceapi, detOptions, ear } from "../lib/face.js";

const LABEL = { present: "Keldi", late: "Kech qoldi", absent: "Kelmadi", excused: "Sababli" };
const CLS = { present: "g", late: "y", absent: "r", excused: "" };

export default function Attendance() {
  const [groups, setGroups] = useState([]);
  const [gid, setGid] = useState("");
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState({});
  const [method, setMethod] = useState({});
  const [pending, setPending] = useState({});
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState({ t: "", err: false });

  const video = useRef(), timer = useRef(), stream = useRef(), matcher = useRef(), blink = useRef({}), busy = useRef(false), infoRef = useRef();

  useEffect(() => { api("/groups?status=active").then((d) => setGroups(d.items)).catch((e) => setMsg({ t: e.message, err: true })); return stop; }, []);

  useEffect(() => {
    stop(); setInfo(null); setStatus({}); setMethod({}); setPending({}); blink.current = {};
    if (!gid) return;
    Promise.all([api(`/attendance/faces?groupId=${gid}`), api(`/attendance?groupId=${gid}&date=${date}`)])
      .then(([f, a]) => {
        setInfo(f); infoRef.current = f;
        setStatus(Object.fromEntries(a.items.map((x) => [x.studentId, x.status])));
        setMethod(Object.fromEntries(a.items.map((x) => [x.studentId, x.method])));
      })
      .catch((e) => setMsg({ t: e.message, err: true }));
  }, [gid, date]);

  function stop() {
    clearInterval(timer.current);
    stopCamera(stream.current);
    stream.current = null;
    setRunning(false);
  }

  async function start() {
    const f = infoRef.current;
    const labeled = f.students.filter((s) => s.descriptor).map((s) => new faceapi.LabeledFaceDescriptors(s._id, [Float32Array.from(s.descriptor)]));
    if (!labeled.length) return setMsg({ t: "Bu guruhda yuzi ro'yxatga olingan o'quvchi yo'q. Avval «O'quvchilar» bo'limida yuzni qo'shing", err: true });
    setMsg({ t: "Modellar yuklanmoqda…", err: false });
    try {
      await loadModels();
      matcher.current = new faceapi.FaceMatcher(labeled, f.settings.threshold);
      stream.current = await startCamera(video.current);
    } catch { return setMsg({ t: "Kamerani ochib bo'lmadi. Ruxsat bering va HTTPS ishlatilayotganini tekshiring", err: true }); }
    setMsg({ t: "", err: false });
    setRunning(true);
    timer.current = setInterval(tick, 350);
  }

  async function tick() {
    if (busy.current || !video.current || !matcher.current) return;
    busy.current = true;
    try {
      const dets = await faceapi.detectAllFaces(video.current, detOptions()).withFaceLandmarks().withFaceDescriptors();
      for (const d of dets) {
        const best = matcher.current.findBestMatch(d.descriptor);
        if (best.label === "unknown") continue;
        const id = best.label;
        const need = infoRef.current.settings.requireBlink;
        const st = (blink.current[id] ||= { closed: false, ok: !need });
        const e = (ear(d.landmarks.getLeftEye()) + ear(d.landmarks.getRightEye())) / 2;
        if (e < 0.21) st.closed = true;
        else if (st.closed && e > 0.26) st.ok = true;
        if (st.ok) {
          setStatus((s) => (s[id] === "present" || s[id] === "late" ? s : { ...s, [id]: "present" }));
          setMethod((m) => ({ ...m, [id]: "face" }));
          setPending((p) => { if (!p[id]) return p; const { [id]: _, ...rest } = p; return rest; });
        } else setPending((p) => (p[id] ? p : { ...p, [id]: true }));
      }
    } catch {}
    busy.current = false;
  }

  const mark = (id, st) => { setStatus((s) => ({ ...s, [id]: st })); setMethod((m) => ({ ...m, [id]: "manual" })); };

  const save = async () => {
    try {
      const records = info.students.map((s) => ({ studentId: s._id, status: status[s._id] || "absent", method: method[s._id] }));
      const d = await api("/attendance/bulk", { method: "POST", body: { groupId: gid, date, records } });
      setMsg({ t: `Davomat saqlandi (${d.saved} ta)`, err: false });
    } catch (e) { setMsg({ t: e.message, err: true }); }
  };

  const came = info ? info.students.filter((s) => ["present", "late"].includes(status[s._id])).length : 0;

  return (
    <>
      <div className="top"><div><h1>Davomat</h1><div className="sub">Yuz bilan yoki qo'lda belgilash</div></div></div>
      {msg.t && <div className={msg.err ? "err" : "ok"}>{msg.t}</div>}
      <div className="bar">
        <select value={gid} onChange={(e) => setGid(e.target.value)} style={{ maxWidth: 280 }}>
          <option value="">— guruhni tanlang —</option>
          {groups.map((g) => <option key={g._id} value={g._id}>{g.name} {g.time ? `(${g.time})` : ""}</option>)}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ maxWidth: 170 }} />
      </div>

      {info && (
        <>
          {info.faceEnabled ? (
            <div style={{ marginBottom: 14 }}>
              <div className="cam" style={{ display: running ? "block" : "none" }}>
                <video ref={video} muted playsInline /><div className="oval" />
                <p>{info.settings.requireBlink ? "Kameraga qarab, ko'zingizni qisib oching" : "Kameraga qarang"}</p>
              </div>
              {!running
                ? <button className="btn" onClick={start}>Kamerani yoqish</button>
                : <button className="btn ghost" onClick={stop}>Kamerani o'chirish</button>}
            </div>
          ) : <div className="sub" style={{ marginBottom: 14 }}>Face ID bu markaz tarifida yoqilmagan, davomat qo'lda belgilanadi.</div>}

          <div className="box">
            <div className="top" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>O'quvchilar: keldi {came} / {info.students.length}</h2>
              <button className="btn" onClick={save}>Saqlash</button>
            </div>
            {info.students.length === 0 && <div className="empty">Guruhda o'quvchi yo'q</div>}
            {info.students.map((s) => (
              <div className="row" key={s._id}>
                <div className="grow">{s.fullName}<small>{s.descriptor ? (method[s._id] === "face" ? "Yuz bilan aniqlandi" : "Yuzi ro'yxatda") : "Yuzi ro'yxatda yo'q"}</small></div>
                {pending[s._id] && !["present", "late"].includes(status[s._id]) && <span className="tag y">Ko'z qising</span>}
                <span className={"tag " + (CLS[status[s._id]] || "")}>{LABEL[status[s._id]] || "Belgilanmagan"}</span>
                <button className="btn ghost sm" onClick={() => mark(s._id, "present")}>Keldi</button>
                <button className="btn ghost sm" onClick={() => mark(s._id, "late")}>Kech</button>
                <button className="btn ghost sm" onClick={() => mark(s._id, "absent")}>Yo'q</button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
