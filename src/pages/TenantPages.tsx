import { useState } from "react";
import FaceEnroll from "../components/FaceEnroll";
import Resource from "../components/Resource";
import { useAuth } from "../context/AuthContext";
import { fmtDate, som } from "../lib/api";
import type { Debtor, Group, Payment, StaffMember, Student } from "../types/edumanager";

const STUDENT_STATUS: Record<Student["status"], [string, string]> = {
  active: ["Faol", "text-emerald-700"],
  frozen: ["Muzlatilgan", "text-amber-700"],
  left: ["Ketgan", "text-rose-700"],
};

const METHODS: Array<[Payment["method"], string]> = [
  ["cash", "Naqd"],
  ["card", "Karta"],
  ["click", "Click"],
  ["payme", "Payme"],
  ["transfer", "O'tkazma"],
];

const currentMonth = () => new Date().toLocaleDateString("en-CA").slice(0, 7);

export function Students() {
  const { user } = useAuth();
  const [enroll, setEnroll] = useState<Student | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const canWrite = user?.role !== "teacher";

  return (
    <>
      <Resource<Student>
        title="O'quvchilar"
        subtitle="Markaz o'quvchilari va Face ID ro'yxati"
        endpoint="/students"
        addLabel="O'quvchi qo'shish"
        canWrite={canWrite}
        reloadKey={reloadKey}
        statusFilter={{
          key: "status",
          tabs: [
            { value: "", label: "Barchasi" },
            { value: "active", label: "Faol" },
            { value: "frozen", label: "Muzlatilgan" },
            { value: "left", label: "Ketgan" },
          ],
        }}
        columns={[
          { label: "F.I.Sh.", render: (r) => <span className="font-semibold text-[#0a1330]">{r.fullName}</span> },
          { label: "Telefon", render: (r) => <span className="font-mono text-xs tabular-nums">{r.phone || "—"}</span> },
          { label: "Ota-ona", render: (r) => <span className="font-mono text-xs tabular-nums">{r.parentPhone || "—"}</span> },
          {
            label: "Holat",
            render: (r) => (
              <span className={`text-xs font-semibold ${STUDENT_STATUS[r.status]?.[1] || "text-slate-600"}`}>
                {STUDENT_STATUS[r.status]?.[0] || r.status}
              </span>
            ),
          },
          {
            label: "Yuz (Face ID)",
            render: (r) => (
              <span className={`text-xs font-semibold ${r.hasFace ? "text-emerald-700" : "text-slate-400"}`}>
                {r.hasFace ? "Ro'yxatda" : "Yo'q"}
              </span>
            ),
          },
        ]}
        fields={[
          { key: "fullName", label: "F.I.Sh.", required: true },
          { key: "phone", label: "Telefon" },
          { key: "parentPhone", label: "Ota-ona telefoni" },
          { key: "birthDate", label: "Tug'ilgan sana", type: "date" },
          {
            key: "status",
            label: "Holat",
            type: "select",
            default: "active",
            options: [
              ["active", "Faol"],
              ["frozen", "Muzlatilgan"],
              ["left", "Ketgan"],
            ],
          },
          { key: "note", label: "Izoh", type: "textarea" },
        ]}
        actions={(r) =>
          canWrite ? (
            <button
              type="button"
              onClick={() => setEnroll(r)}
              className="rounded-md bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
            >
              {r.hasFace ? "Yuzni yangilash" : "Yuz qo'shish"}
            </button>
          ) : null
        }
      />

      {enroll && (
        <FaceEnroll
          student={enroll}
          onClose={() => setEnroll(null)}
          onDone={() => {
            setEnroll(null);
            setReloadKey((x) => x + 1);
          }}
        />
      )}
    </>
  );
}

export function Groups() {
  const { user } = useAuth();
  const isTeacher = user?.role === "teacher";

  return (
    <Resource<Group>
      title={isTeacher ? "Guruhlarim" : "Guruhlar"}
      subtitle="Dars jadvali, o'qituvchilar va guruh tarkibi"
      endpoint="/groups"
      addLabel="Guruh yaratish"
      canWrite={!isTeacher}
      statusFilter={{
        key: "status",
        tabs: [
          { value: "", label: "Barchasi" },
          { value: "active", label: "Faol" },
          { value: "closed", label: "Yopilgan" },
        ],
      }}
      columns={[
        { label: "Guruh", render: (r) => <span className="font-semibold text-[#0a1330]">{r.name}</span> },
        { label: "Kurs", key: "course" },
        {
          label: "O'qituvchi",
          render: (r) => (typeof r.teacherId === "object" && r.teacherId ? r.teacherId.name : "—"),
        },
        {
          label: "Jadval",
          render: (r) => (
            <span className="font-mono text-xs tabular-nums text-slate-600">
              {(r.days || []).join(", ")} {r.time ? `· ${r.time}` : ""}
            </span>
          ),
        },
        { label: "Xona", key: "room" },
        {
          label: "Oylik narx",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-semibold text-[#0a1330]">{som(r.monthlyPrice)}</span>,
        },
        {
          label: "O'quvchilar",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-semibold">{(r.students || []).length}</span>,
        },
      ]}
      fields={[
        { key: "name", label: "Guruh nomi", required: true },
        { key: "course", label: "Kurs" },
        {
          key: "teacherId",
          label: "O'qituvchi",
          type: "select",
          optionsFrom: { endpoint: "/staff?role=teacher", label: (i) => String(i.name) },
        },
        { key: "days", label: "Dars kunlari", type: "days" },
        { key: "time", label: "Dars vaqti", type: "time" },
        { key: "room", label: "Xona" },
        { key: "monthlyPrice", label: "Oylik narxi (so'm)", type: "number", default: 0 },
        {
          key: "students",
          label: "O'quvchilar",
          type: "multi",
          optionsFrom: {
            endpoint: "/students?limit=200&status=active",
            label: (i) => String(i.fullName),
          },
        },
        {
          key: "status",
          label: "Holat",
          type: "select",
          default: "active",
          options: [
            ["active", "Faol"],
            ["closed", "Yopilgan"],
          ],
        },
      ]}
    />
  );
}

export function Staff() {
  return (
    <Resource<StaffMember>
      title="Xodimlar"
      subtitle="Menejer va o'qituvchilar"
      endpoint="/staff"
      addLabel="Xodim qo'shish"
      columns={[
        { label: "Ism", render: (r) => <span className="font-semibold text-[#0a1330]">{r.name}</span> },
        { label: "Login", render: (r) => <span className="font-mono text-xs text-slate-600">{r.login}</span> },
        { label: "Telefon", render: (r) => <span className="font-mono text-xs tabular-nums">{r.phone || "—"}</span> },
        { label: "Rol", render: (r) => (r.role === "teacher" ? "O'qituvchi" : "Menejer") },
        {
          label: "Holat",
          render: (r) => (
            <span className={`text-xs font-semibold ${r.active ? "text-emerald-700" : "text-rose-700"}`}>
              {r.active ? "Faol" : "Bloklangan"}
            </span>
          ),
        },
        {
          label: "Oxirgi kirish",
          render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDate(r.lastLoginAt)}</span>,
        },
      ]}
      fields={[
        { key: "name", label: "Ism", required: true },
        { key: "login", label: "Login", required: true, createOnly: true },
        { key: "password", label: "Parol (kamida 8 belgi)", type: "password" },
        { key: "phone", label: "Telefon" },
        {
          key: "role",
          label: "Rol",
          type: "select",
          required: true,
          default: "teacher",
          options: [
            ["teacher", "O'qituvchi"],
            ["manager", "Menejer"],
          ],
        },
        { key: "active", label: "Faol", type: "bool", default: true },
      ]}
    />
  );
}

export function Payments() {
  return (
    <Resource<Payment>
      title="To'lovlar"
      subtitle="O'quvchilar tomonidan amalga oshirilgan to'lovlar"
      endpoint="/payments"
      addLabel="To'lov qabul qilish"
      search={false}
      statusFilter={{
        key: "method",
        tabs: [
          { value: "", label: "Barchasi" },
          { value: "cash", label: "Naqd" },
          { value: "card", label: "Karta" },
          { value: "click", label: "Click" },
          { value: "payme", label: "Payme" },
          { value: "transfer", label: "O'tkazma" },
        ],
      }}
      columns={[
        { label: "Sana", render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDate(r.createdAt)}</span> },
        {
          label: "O'quvchi",
          render: (r) => (
            <span className="font-semibold text-[#0a1330]">
              {typeof r.studentId === "object" && r.studentId ? r.studentId.fullName : "—"}
            </span>
          ),
        },
        {
          label: "Guruh",
          render: (r) => (typeof r.groupId === "object" && r.groupId ? r.groupId.name : "—"),
        },
        { label: "Oy", render: (r) => <span className="font-mono text-xs">{r.month}</span> },
        {
          label: "Summa",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-semibold text-emerald-700">{som(r.amount)}</span>,
        },
        {
          label: "Usul",
          render: (r) => METHODS.find((m) => m[0] === r.method)?.[1] || r.method,
        },
      ]}
      fields={[
        {
          key: "studentId",
          label: "O'quvchi",
          type: "select",
          required: true,
          optionsFrom: { endpoint: "/students?limit=200&status=active", label: (i) => String(i.fullName) },
        },
        {
          key: "groupId",
          label: "Guruh",
          type: "select",
          optionsFrom: { endpoint: "/groups?limit=200", label: (i) => String(i.name) },
        },
        { key: "amount", label: "Summa (so'm)", type: "number", required: true },
        { key: "month", label: "Qaysi oy uchun (YYYY-MM)", default: currentMonth() },
        { key: "method", label: "To'lov usuli", type: "select", default: "cash", options: METHODS },
        { key: "note", label: "Izoh" },
      ]}
    />
  );
}

export function Debtors() {
  return (
    <Resource<Debtor & { _id?: string }>
      title="Qarzdorlar"
      subtitle="Joriy oy bo'yicha to'lov qoldig'i mavjud o'quvchilar"
      endpoint="/payments/debtors"
      canWrite={false}
      search={false}
      columns={[
        { label: "O'quvchi", render: (r) => <span className="font-semibold text-[#0a1330]">{r.fullName}</span> },
        { label: "Guruh", key: "groupName" },
        {
          label: "Telefon",
          render: (r) => (
            <span className="font-mono text-xs tabular-nums text-slate-600">
              {r.parentPhone || r.phone || "—"}
            </span>
          ),
        },
        {
          label: "Qarz summasi",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-bold text-rose-700">{som(r.owed)}</span>,
        },
      ]}
    />
  );
}
