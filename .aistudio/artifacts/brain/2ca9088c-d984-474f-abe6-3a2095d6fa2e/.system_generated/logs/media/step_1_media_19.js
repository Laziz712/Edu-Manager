import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { loadModels, startCamera, stopCamera, faceapi, detOptions } from "../lib/face.js";

const NEED = 3;

// O'quvchining yuzini ro'yxatga olish: 3 ta namuna olinib, o'rtachasi saqlanadi
export default function FaceEnroll({ student, onClose, onDone }) {
  const video = useRef();
  const stream = useRef();
  const [samples, setSamples] = useState([]);
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState("Kamera ochilmoqda…");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await loadModels();
        stream.current = await startCamera(video.current);
        setMsg("");
      } catch { setMsg("Kameraga ruxsat bering yoki sahifa HTTPS orqali ochilganini tekshiring"); }
    })();
    return () => stopCamera(stream.current);
  }, []);

  const capture = async () => {
    setBusy(true); setMsg("");
    const det = await faceapi.detectSingleFace(video.current, detOptions()).withFaceLandmarks().withFaceDescriptor();
    if (!det) setMsg("Yuz topilmadi. Kameraga to'g'ri qarang va yorug'likni tekshiring");
    else setSamples((s) => [...s, Array.from(det.descriptor)]);
    setBusy(false);
  };

  const save = async () => {
    setBusy(true);
    const avg = samples[0].map((_, i) => samples.reduce((s, x) => s + x[i], 0) / samples.length);
    try {
      await api(`/students/${student._id}/face`, { method: "POST", body: { descriptor: avg, consent: true } });
      onDone();
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };

  return (
    <div className="ov">
      <div className="modal">
        <h2>Yuzni ro'yxatga olish: {student.fullName}</h2>
        <div className="cam"><video ref={video} muted playsInline /><div className="oval" /><p>Namuna: {samples.length}/{NEED}. Har safar boshni sal burib oling</p></div>
        {msg && <div className="err">{msg}</div>}
        <label className="chk"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />O'quvchi (voyaga yetmagan bo'lsa, ota-onasi) yuz ma'lumotini saqlashga rozilik berdi</label>
        <div className="mf">
          <button className="btn ghost" onClick={onClose}>Yopish</button>
          {samples.length < NEED
            ? <button className="btn" onClick={capture} disabled={busy || !!msg && msg.startsWith("Kamera")}>Rasmga olish</button>
            : <button className="btn" onClick={save} disabled={busy || !consent}>Saqlash</button>}
        </div>
      </div>
    </div>
  );
}
