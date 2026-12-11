import { useEffect, useState, type FormEvent } from "react";
import { Award, BookOpen, CalendarCheck, CreditCard, KeyRound, ScanFace, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { PasswordInput } from "../components/PasswordInput";
import { api, fmtDate, fmtDateTime, som } from "../lib/api";
import type { AttendanceStatus, StudentPortalData } from "../types/edumanager";

const EASE = [0.22, 1, 0.36, 1] as const;

const ATT_LABEL: Record<AttendanceStatus, { label: string; cls: string }> = {
  present: { label: "Keldi", cls: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  late: { label: "Kech qoldi", cls: "text-amber-700 bg-amber-50 border-amber-200" },
  absent: { label: "Kelmadi", cls: "text-rose-700 bg-rose-50 border-rose-200" },
  excused: { label: "Sababli", cls: "text-slate-700 bg-slate-100 border-slate-200" },
};

const METHOD_LABEL: Record<string, string> = {
  cash: "Naqd",
  card: "Karta",
  click: "Click",
  payme: "Payme",
  transfer: "O'tkazma",
};

interface StudentPortalProps {
  section?: "overview" | "attendance" | "grades" | "payments" | "password";
}

export default function StudentPortal({ section = "overview" }: StudentPortalProps) {
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [err, setErr] = useState("");
  const [pw, setPw] = useState({ oldPassword: "", newPassword: "" });
  const [pwMsg, setPwMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    api<StudentPortalData>("/student/me")
      .then(setData)
      .catch((e) => setErr(e instanceof Error ? e.message : "Ma'lumotlarni yuklashda xatolik"));
  }, []);

  const submitPw = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    setPwMsg({ t: "", err: false });
    try {
      await api("/auth/password", { method: "POST", body: pw });
      setPw({ oldPassword: "", newPassword: "" });
      setPwMsg({ t: "Parol muvaffaqiyatli yangilandi", err: false });
    } catch (e2) {
      setPwMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setSavingPw(false);
    }
  };

  if (err) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
        {err}
      </div>
    );
  }
  if (!data) {
    return <div className="text-sm text-slate-500">Yuklanmoqda…</div>;
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">
            Salom, {data.student.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {data.center.name} · Shaxsiy kabinet ({data.student.login || "o'quvchi"})
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[#0a1330]">
            <ScanFace className="h-3.5 w-3.5" />
            {data.student.hasFace ? "Face ID faol" : "Face ID kiritilmagan"}
          </span>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="rounded-2xl border border-[#0a1330] bg-[#0a1330] p-6 text-white"
        >
          <div className="flex items-center justify-between text-sm text-slate-300">
            <span>Umumiy reyting</span>
            <Trophy className="h-4 w-4 text-slate-300" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums">{data.grades.rating}</div>
          <div className="mt-1.5 text-xs text-slate-300">
            {data.grades.tier}
            {data.grades.rank ? ` · Markazda #${data.grades.rank}/${data.grades.totalInCenter}` : ""}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>Davomat ko'rsatkichi</span>
            <CalendarCheck className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {data.attendance.summary.percent}%
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Keldi: {data.attendance.summary.present} · Kech: {data.attendance.summary.late} · Yo'q:{" "}
            {data.attendance.summary.absent}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>O'rtacha baho</span>
            <Award className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {data.grades.avgScore} ball
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {data.grades.items.length} ta baholash natijasi
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>Joriy oy qarzdorligi</span>
            <CreditCard className="h-4 w-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
              data.payments.totalOwed > 0 ? "text-rose-700" : "text-emerald-700"
            }`}
          >
            {data.payments.totalOwed > 0 ? som(data.payments.totalOwed) : "To'langan"}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            Shu oy to'landi: {som(data.payments.totalPaid)}
          </div>
        </motion.div>
      </div>

      {/* Overview: Groups */}
      {(section === "overview" || section === "payments") && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#0a1330]">
              <BookOpen className="h-4 w-4 text-slate-500" />
              Mening guruhlarim
            </h2>
            <span className="font-mono text-xs text-slate-500">{data.groups.length} ta guruh</span>
          </div>
          {data.groups.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Siz hali birorta faol guruhga biriktirilmagansiz
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.groups.map((g) => (
                <div
                  key={g._id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#0a1330]">{g.name}</div>
                      <div className="text-xs text-slate-500">
                        {g.course || "Kurs"} {g.teacherName ? `· O'qituvchi: ${g.teacherName}` : ""}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0a1330] whitespace-nowrap">
                      {som(g.monthlyPrice)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs">
                    <span className="font-mono text-slate-600">
                      {(g.days || []).join(", ")} {g.time ? `· ${g.time}` : ""}{" "}
                      {g.room ? `· ${g.room}` : ""}
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        g.owedThisMonth > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {g.owedThisMonth > 0 ? `Qarz: ${som(g.owedThisMonth)}` : "Oy to'langan"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Attendance Section */}
      {(section === "overview" || section === "attendance") && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#0a1330]">Davomat tarixi</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Jami: {data.attendance.summary.total} dars
            </span>
          </div>
          {data.attendance.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">Hali davomat yozuvlari yo'q</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Sana</th>
                    <th className="px-5 py-3">Guruh</th>
                    <th className="px-5 py-3">Usul</th>
                    <th className="px-5 py-3 text-right">Holat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendance.items.map((a) => {
                    const meta = ATT_LABEL[a.status];
                    return (
                      <tr key={a._id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {fmtDate(a.date)}
                        </td>
                        <td className="px-5 py-3 font-medium text-[#0a1330]">{a.groupName}</td>
                        <td className="px-5 py-3 text-xs text-slate-500">
                          {a.method === "face" ? "Face ID" : "Qo'lda"}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Grades Section */}
      {(section === "overview" || section === "grades") && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#0a1330]">Baholar va test natijalari</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              O'rtacha: {data.grades.avgScore}%
            </span>
          </div>
          {data.grades.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">Hali baholar kiritilmagan</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Sana</th>
                    <th className="px-5 py-3">Imtihon / Mavzu</th>
                    <th className="px-5 py-3">Guruh</th>
                    <th className="px-5 py-3">Izoh</th>
                    <th className="px-5 py-3 text-right">Ball</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.grades.items.map((g) => {
                    const pct = g.maxScore > 0 ? Math.round((g.score / g.maxScore) * 100) : g.score;
                    return (
                      <tr key={g._id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {fmtDate(g.date)}
                        </td>
                        <td className="px-5 py-3 font-semibold text-[#0a1330]">{g.title}</td>
                        <td className="px-5 py-3 text-slate-600">{g.groupName || "—"}</td>
                        <td className="px-5 py-3 text-xs text-slate-500">{g.note || "—"}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#0a1330]">
                          {g.score}/{g.maxScore}{" "}
                          <span className="text-slate-400 font-normal">({pct}%)</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Payments Section */}
      {(section === "overview" || section === "payments") && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#0a1330]">To'lovlar tarixi</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {data.payments.items.length} ta to'lov
            </span>
          </div>
          {data.payments.items.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">Hali to'lovlar mavjud emas</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                    <th className="px-5 py-3">Sana</th>
                    <th className="px-5 py-3">Guruh</th>
                    <th className="px-5 py-3">Oy</th>
                    <th className="px-5 py-3">Usul</th>
                    <th className="px-5 py-3">Izoh</th>
                    <th className="px-5 py-3 text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.items.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {fmtDateTime(p.createdAt)}
                      </td>
                      <td className="px-5 py-3 font-medium text-[#0a1330]">{p.groupName || "—"}</td>
                      <td className="px-5 py-3 font-mono text-xs">{p.month}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {METHOD_LABEL[p.method] || p.method}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">{p.note || "—"}</td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-bold text-emerald-700 whitespace-nowrap">
                        {som(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Password Change Section */}
      {section === "password" && (
        <section className="max-w-md rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center gap-2 text-base font-semibold text-[#0a1330]">
            <KeyRound className="h-4 w-4 text-slate-500" />
            Kabinet parolini o'zgartirish
          </div>
          {pwMsg.t && (
            <div
              className={`mb-4 rounded-lg border px-3 py-2 text-xs font-medium ${
                pwMsg.err
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {pwMsg.t}
            </div>
          )}
          <form onSubmit={submitPw} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Eski parol</span>
              <PasswordInput
                value={pw.oldPassword}
                onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">
                Yangi parol (kamida 6 belgi)
              </span>
              <PasswordInput
                minLength={6}
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={savingPw}
              className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-60"
            >
              {savingPw ? "Saqlanmoqda…" : "Parolni yangilash"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
