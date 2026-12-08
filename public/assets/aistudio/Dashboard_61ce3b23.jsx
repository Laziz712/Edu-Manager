import { useEffect, useState } from "react";
import { api, som } from "../api.js";

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { api("/dashboard").then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="err">{err}</div>;
  if (!d) return <div className="sub">Yuklanmoqda…</div>;

  return (
    <>
      <div className="top"><div><h1>Bosh sahifa</h1><div className="sub">{new Date().toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div></div></div>
      <div className="stats">
        <div className="st"><span>Bugungi davomat</span><b>{d.attendancePercent == null ? "—" : d.attendancePercent + "%"}</b><i>belgilanganlar bo'yicha</i></div>
        <div className="st"><span>Oylik tushum</span><b>{som(d.revenue)}</b></div>
        <div className="st"><span>Qarzdorlar</span><b>{d.debtorsCount}</b><i className="d">{som(d.debtorsSum)}</i></div>
        <div className="st"><span>Yangi o'quvchilar</span><b>{d.newStudents}</b><i>jami faol: {d.students}</i></div>
      </div>
      <div className="cols">
        <div className="box">
          <h2>Bugungi darslar</h2>
          {d.lessons.length === 0 && <div className="empty">Bugun dars yo'q</div>}
          {d.lessons.map((l) => (
            <div className="row" key={l._id}>
              <div className="tm">{l.time || "—"}</div>
              <div className="grow">{l.name}<small>{[l.teacher, l.room].filter(Boolean).join(", ")}</small></div>
              <span className={"tag " + (l.came == null ? "" : l.came === l.total ? "g" : "y")}>{l.came == null ? "Kutilmoqda" : `${l.came}/${l.total}`}</span>
            </div>
          ))}
        </div>
        <div className="box">
          <h2>To'lov kutilmoqda</h2>
          {d.debtors.length === 0 && <div className="empty">Qarzdorlar yo'q</div>}
          {d.debtors.map((x) => (
            <div className="row" key={x.studentId + x.groupId}>
              <div className="grow">{x.fullName}<small>{x.groupName}</small></div>
              <span className="tag r">{som(x.owed)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
