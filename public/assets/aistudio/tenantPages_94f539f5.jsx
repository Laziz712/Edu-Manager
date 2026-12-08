import { useState } from "react";
import Resource from "../components/Resource.jsx";
import FaceEnroll from "../components/FaceEnroll.jsx";
import { useAuth } from "../auth.jsx";
import { api, som, fmtDate } from "../api.js";

const STATUS = { active: ["Faol", "g"], frozen: ["Muzlatilgan", "y"], left: ["Ketgan", "r"] };
const METHODS = [["cash", "Naqd"], ["card", "Karta"], ["click", "Click"], ["payme", "Payme"], ["transfer", "O'tkazma"]];
const month = () => new Date().toLocaleDateString("en-CA").slice(0, 7);

export function Students() {
  const { user } = useAuth();
  const [enroll, setEnroll] = useState(null);
  const [k, setK] = useState(0);
  const canWrite = user.role !== "teacher";
  return (
    <>
      <Resource
        title="O'quvchilar" endpoint="/students" addLabel="O'quvchi qo'shish" canWrite={canWrite} reloadKey={k}
        columns={[
          { label: "F.I.Sh.", key: "fullName" },
          { label: "Telefon", key: "phone" },
          { label: "Ota-ona", key: "parentPhone" },
          { label: "Holat", render: (r) => <span className={"tag " + STATUS[r.status][1]}>{STATUS[r.status][0]}</span> },
          { label: "Yuz", render: (r) => <span className={"tag " + (r.hasFace ? "g" : "")}>{r.hasFace ? "Bor" : "Yo'q"}</span> },
        ]}
        fields={[
          { key: "fullName", label: "F.I.Sh.", required: true },
          { key: "phone", label: "Telefon" },
          { key: "parentPhone", label: "Ota-ona telefoni" },
          { key: "birthDate", label: "Tug'ilgan sana", type: "date" },
          { key: "status", label: "Holat", type: "select", default: "active", options: [["active", "Faol"], ["frozen", "Muzlatilgan"], ["left", "Ketgan"]] },
          { key: "note", label: "Izoh", type: "textarea" },
        ]}
        actions={(r) => canWrite && <button className="btn ghost sm" onClick={() => setEnroll(r)}>{r.hasFace ? "Yuzni yangilash" : "Yuz qo'shish"}</button>}
      />
      {enroll && <FaceEnroll student={enroll} onClose={() => setEnroll(null)} onDone={() => { setEnroll(null); setK((x) => x + 1); }} />}
    </>
  );
}

export function Groups() {
  const { user } = useAuth();
  return (
    <Resource
      title={user.role === "teacher" ? "Guruhlarim" : "Guruhlar"} endpoint="/groups" addLabel="Guruh yaratish" canWrite={user.role !== "teacher"}
      columns={[
        { label: "Guruh", key: "name" },
        { label: "Kurs", key: "course" },
        { label: "O'qituvchi", render: (r) => r.teacherId?.name || "—" },
        { label: "Jadval", render: (r) => `${(r.days || []).join(", ")} ${r.time || ""}` },
        { label: "Xona", key: "room" },
        { label: "Narxi", render: (r) => som(r.monthlyPrice) },
        { label: "O'quvchilar", render: (r) => (r.students || []).length },
      ]}
      fields={[
        { key: "name", label: "Guruh nomi", required: true },
        { key: "course", label: "Kurs" },
        { key: "teacherId", label: "O'qituvchi", type: "select", optionsFrom: { endpoint: "/staff?role=teacher", label: (i) => i.name } },
        { key: "days", label: "Dars kunlari", type: "days" },
        { key: "time", label: "Dars vaqti", type: "time" },
        { key: "room", label: "Xona" },
        { key: "monthlyPrice", label: "Oylik narxi (so'm)", type: "number", default: 0 },
        { key: "students", label: "O'quvchilar", type: "multi", optionsFrom: { endpoint: "/students?limit=200&status=active", label: (i) => i.fullName } },
        { key: "status", label: "Holat", type: "select", default: "active", options: [["active", "Faol"], ["closed", "Yopilgan"]] },
      ]}
    />
  );
}

export function Staff() {
  return (
    <Resource
      title="Xodimlar" subtitle="Menejer va o'qituvchilar" endpoint="/staff" addLabel="Xodim qo'shish"
      columns={[
        { label: "Ism", key: "name" },
        { label: "Login", key: "login" },
        { label: "Telefon", key: "phone" },
        { label: "Rol", render: (r) => (r.role === "teacher" ? "O'qituvchi" : "Menejer") },
        { label: "Holat", render: (r) => <span className={"tag " + (r.active ? "g" : "r")}>{r.active ? "Faol" : "Bloklangan"}</span> },
        { label: "Oxirgi kirish", render: (r) => fmtDate(r.lastLoginAt) },
      ]}
      fields={[
        { key: "name", label: "Ism", required: true },
        { key: "login", label: "Login", required: true, createOnly: true },
        { key: "password", label: "Parol (kamida 8 belgi)", type: "password" },
        { key: "phone", label: "Telefon" },
        { key: "role", label: "Rol", type: "select", required: true, default: "teacher", options: [["teacher", "O'qituvchi"], ["manager", "Menejer"]] },
        { key: "active", label: "Faol", type: "bool", default: true },
      ]}
    />
  );
}

export function Payments() {
  return (
    <Resource
      title="To'lovlar" endpoint="/payments" addLabel="To'lov qabul qilish" search={false}
      columns={[
        { label: "Sana", render: (r) => fmtDate(r.createdAt) },
        { label: "O'quvchi", render: (r) => r.studentId?.fullName || "—" },
        { label: "Guruh", render: (r) => r.groupId?.name || "—" },
        { label: "Oy", key: "month" },
        { label: "Summa", render: (r) => som(r.amount) },
        { label: "Usul", render: (r) => (METHODS.find((m) => m[0] === r.method) || [])[1] },
      ]}
      fields={[
        { key: "studentId", label: "O'quvchi", type: "select", required: true, optionsFrom: { endpoint: "/students?limit=200&status=active", label: (i) => i.fullName } },
        { key: "groupId", label: "Guruh", type: "select", optionsFrom: { endpoint: "/groups?limit=200", label: (i) => i.name } },
        { key: "amount", label: "Summa (so'm)", type: "number", required: true },
        { key: "month", label: "Qaysi oy uchun (YYYY-MM)", default: month() },
        { key: "method", label: "To'lov usuli", type: "select", default: "cash", options: METHODS },
        { key: "note", label: "Izoh" },
      ]}
    />
  );
}

export function Debtors() {
  return (
    <Resource
      title="Qarzdorlar" subtitle="Joriy oy bo'yicha" endpoint="/payments/debtors" canWrite={false} search={false}
      columns={[
        { label: "O'quvchi", key: "fullName" },
        { label: "Guruh", key: "groupName" },
        { label: "Telefon", render: (r) => r.parentPhone || r.phone || "—" },
        { label: "Qarz", render: (r) => <span className="tag r">{som(r.owed)}</span> },
      ]}
    />
  );
}
