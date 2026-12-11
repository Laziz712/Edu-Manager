import { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, History, Plus, Search, Trash2, TrendingUp, Wallet } from "lucide-react";
import { motion } from "motion/react";
import FaceEnroll from "../components/FaceEnroll";
import { ConfirmModal } from "../components/Modal";
import PayDebtModal, { type PayDebtTarget } from "../components/PayDebtModal";
import Resource from "../components/Resource";
import StudentFinanceModal from "../components/StudentFinanceModal";
import { useAuth } from "../context/AuthContext";
import { api, fmtDate, fmtDateTime, som } from "../lib/api";
import type {
  Debtor,
  Group,
  Payment,
  PaymentStatsData,
  StaffMember,
  Student,
} from "../types/edumanager";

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

const METHOD_LABEL: Record<Payment["method"], string> = {
  cash: "Naqd",
  card: "Karta",
  click: "Click",
  payme: "Payme",
  transfer: "O'tkazma",
};

const EASE = [0.22, 1, 0.36, 1] as const;
const currentMonth = () => new Date().toLocaleDateString("en-CA").slice(0, 7);

export function Students() {
  const { user } = useAuth();
  const [enroll, setEnroll] = useState<Student | null>(null);
  const [financeStudent, setFinanceStudent] = useState<Student | null>(null);
  const [payTarget, setPayTarget] = useState<PayDebtTarget | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [financeTick, setFinanceTick] = useState(0);
  const canWrite = user?.role !== "teacher";

  const refreshAll = () => {
    setReloadKey((x) => x + 1);
    setFinanceTick((x) => x + 1);
  };

  return (
    <>
      <Resource<Student>
        title="O'quvchilar"
        subtitle="Markaz o'quvchilari, qarzdorlik holati va Face ID ro'yxati"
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
          {
            label: "F.I.Sh.",
            render: (r) => (
              <button
                type="button"
                onClick={() => setFinanceStudent(r)}
                className="text-left font-semibold text-[#0a1330] hover:underline"
              >
                {r.fullName}
              </button>
            ),
          },
          {
            label: "Telefon",
            render: (r) => <span className="font-mono text-xs tabular-nums">{r.phone || "—"}</span>,
          },
          {
            label: "Ota-ona",
            render: (r) => <span className="font-mono text-xs tabular-nums">{r.parentPhone || "—"}</span>,
          },
          {
            label: "Holat",
            render: (r) => (
              <span className={`text-xs font-semibold ${STUDENT_STATUS[r.status]?.[1] || "text-slate-600"}`}>
                {STUDENT_STATUS[r.status]?.[0] || r.status}
              </span>
            ),
          },
          {
            label: "Qarzdorlik (joriy oy)",
            align: "right",
            render: (r) => {
              const owed = r.owed ?? 0;
              const hasGroups = (r.groupDebts?.length ?? 0) > 0;
              if (owed > 0) {
                return (
                  <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-700 whitespace-nowrap">
                    −{som(owed)}
                  </span>
                );
              }
              if (hasGroups) {
                return (
                  <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                    To'langan
                  </span>
                );
              }
              return <span className="text-xs text-slate-400">Guruhsiz</span>;
            },
          },
          {
            label: "Kabinet logini",
            render: (r) =>
              r.login ? (
                <span className="font-mono text-xs font-medium text-[#0a1330]">{r.login}</span>
              ) : (
                <span className="text-xs text-slate-400">Ochilmagan</span>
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
          { key: "login", label: "O'quvchi kabinet logini (ixtiyoriy)", placeholder: "Masalan: aziz2026" },
          {
            key: "password",
            label: "Kabinet paroli (kamida 6 belgi)",
            type: "password",
            minLength: 6,
            placeholder: "Kamida 6 belgi",
          },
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
            <>
              {(r.owed ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPayTarget({
                      studentId: r._id,
                      studentName: r.fullName,
                      owed: r.owed,
                      groupDebts: r.groupDebts,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  To'lash
                </button>
              )}
              <button
                type="button"
                onClick={() => setFinanceStudent(r)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <History className="h-3.5 w-3.5" />
                Tarix
              </button>
              <button
                type="button"
                onClick={() => setEnroll(r)}
                className="rounded-md bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
              >
                {r.hasFace ? "Yuzni yangilash" : "Yuz qo'shish"}
              </button>
            </>
          ) : null
        }
      />

      {enroll && (
        <FaceEnroll
          student={enroll}
          onClose={() => setEnroll(null)}
          onDone={() => {
            setEnroll(null);
            refreshAll();
          }}
        />
      )}

      {financeStudent && (
        <StudentFinanceModal
          student={financeStudent}
          canPay={canWrite}
          refreshTick={financeTick}
          onClose={() => setFinanceStudent(null)}
          onPayClick={(target) => setPayTarget(target)}
        />
      )}

      {payTarget && (
        <PayDebtModal
          target={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={() => {
            setPayTarget(null);
            refreshAll();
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
  const [month, setMonth] = useState(currentMonth());
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [methodFilter, setMethodFilter] = useState("");
  const [q, setQ] = useState("");
  const [stats, setStats] = useState<PaymentStatsData | null>(null);
  const [items, setItems] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Payment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [studentModal, setStudentModal] = useState<Student | null>(null);
  const [payTarget, setPayTarget] = useState<PayDebtTarget | null>(null);
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    if (!loadedOnce.current) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (!showAllMonths && month) qs.set("month", month);
      if (methodFilter) qs.set("method", methodFilter);
      if (q.trim()) qs.set("q", q.trim());
      const [payRes, statRes] = await Promise.all([
        api<{ items: Payment[] }>(`/payments${qs.toString() ? `?${qs.toString()}` : ""}`),
        api<PaymentStatsData>(`/payments/stats?month=${encodeURIComponent(month || currentMonth())}`),
      ]);
      setItems(payRes.items);
      setStats(statRes);
      setErr("");
      loadedOnce.current = true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ma'lumotlarni yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  }, [month, showAllMonths, methodFilter, q]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api(`/payments/${confirmDelete._id}`, { method: "DELETE" });
      setConfirmDelete(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "O'chirishda xatolik");
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const openStudentHistory = async (studentId: string) => {
    try {
      const res = await api<{ items: Student[] }>("/students");
      const found = res.items.find((s) => s._id === studentId);
      if (found) setStudentModal(found);
    } catch {
      // Ignore transient error
    }
  };

  const maxTrend = Math.max(1, ...(stats?.monthlyTrend.map((m) => m.amount) || [1]));
  const maxMethod = Math.max(1, ...(stats?.byMethod.map((m) => m.amount) || [1]));

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">
            To'lovlar va statistika
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Oylik tushum statistikasi, to'lov usullari va to'liq to'lov tarixi
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setShowAllMonths(false);
              setMonth(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowAllMonths((v) => !v)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              showAllMonths
                ? "border-[#0a1330] bg-[#0a1330] text-white"
                : "border-slate-300 bg-white text-[#0a1330] hover:bg-slate-100"
            }`}
          >
            {showAllMonths ? "Barcha oylar" : "Faqat shu oy"}
          </button>
          <button
            type="button"
            onClick={() => setPayOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            To'lov qabul qilish
          </button>
        </div>
      </div>

      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {err}
        </div>
      )}

      {/* Statistics KPI Row */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="rounded-2xl border border-[#0a1330] bg-[#0a1330] p-6 text-white shadow-sm"
        >
          <div className="text-sm font-medium text-slate-300">Tanlangan oy tushumi</div>
          <div className="mt-2.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white">
            {som(stats?.totalCollected ?? 0)}
          </div>
          <div className="mt-1.5 text-xs text-slate-300 font-mono">
            {stats?.month || month} · {stats?.paymentsCount ?? 0} ta to'lov
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330]"
        >
          <div className="text-sm font-medium text-slate-500">Kutilayotgan tushum</div>
          <div className="mt-2.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#0a1330]">
            {som(stats?.totalExpected ?? 0)}
          </div>
          <div className="mt-1.5 text-xs font-semibold text-emerald-700 font-mono">
            Qoplash darajasi: {stats?.collectionRate ?? 0}%
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330]"
        >
          <div className="text-sm font-medium text-slate-500">Qolgan qarzdorlik</div>
          <div className="mt-2.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-rose-700">
            {som(stats?.totalDebt ?? 0)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 font-mono">
            {stats?.debtorsCount ?? 0} ta qarzdor o'quvchi
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.18, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330]"
        >
          <div className="text-sm font-medium text-slate-500">O'rtacha chek</div>
          <div className="mt-2.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#0a1330]">
            {som(
              stats && stats.paymentsCount > 0
                ? Math.round(stats.totalCollected / stats.paymentsCount)
                : 0
            )}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">bitta to'lov bo'yicha</div>
        </motion.div>
      </div>

      {/* Visual Breakdown Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#0a1330]">
              <Wallet className="h-4 w-4 text-slate-500" />
              To'lov usullari ({stats?.month || month})
            </h2>
            <span className="font-mono text-xs text-slate-500">{stats?.paymentsCount ?? 0} ta</span>
          </div>
          <div className="space-y-3.5">
            {(stats?.byMethod || []).map((m, idx) => (
              <div key={m.method} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0a1330]">
                    {METHOD_LABEL[m.method]}{" "}
                    <span className="font-normal text-slate-400">({m.count} ta)</span>
                  </span>
                  <span className="font-mono font-semibold text-[#0a1330]">{som(m.amount)}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${m.amount > 0 ? Math.max(4, (m.amount / maxMethod) * 100) : 0}%` }}
                    transition={{ duration: 0.45, delay: idx * 0.05, ease: EASE }}
                    className="h-full rounded-full bg-[#0a1330]"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[#0a1330]">
              <TrendingUp className="h-4 w-4 text-slate-500" />
              Oylar kesimida tushum dinamikasi
            </h2>
            <span className="text-xs text-slate-500">So'nggi 6 oy</span>
          </div>
          {!stats || stats.monthlyTrend.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">Hali oylik to'lovlar mavjud emas</div>
          ) : (
            <div className="space-y-3.5">
              {stats.monthlyTrend.map((m, idx) => (
                <div key={m.month} className="flex items-center gap-3">
                  <div className="w-16 shrink-0 font-mono text-xs font-semibold text-slate-600">
                    {m.month}
                  </div>
                  <div className="flex-1">
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, (m.amount / maxTrend) * 100)}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE }}
                        className="h-full rounded-full bg-[#0a1330]"
                      />
                    </div>
                  </div>
                  <div className="w-36 shrink-0 text-right font-mono text-xs font-semibold text-[#0a1330]">
                    {som(m.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Payment History Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="O'quvchi, guruh yoki izoh…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="w-72 max-w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0a1330] placeholder:text-slate-400 focus:border-[#0a1330] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[{ value: "", label: "Barchasi" }, ...METHODS.map(([value, label]) => ({ value, label }))].map(
                (tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setMethodFilter(tab.value)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      methodFilter === tab.value
                        ? "bg-[#0a1330] text-white font-semibold"
                        : "text-slate-600 hover:text-[#0a1330]"
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="font-mono text-xs font-medium text-slate-500">
            Jami: {items.length} ta yozuv
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-5 py-3">Sana</th>
                <th className="px-5 py-3">O'quvchi</th>
                <th className="px-5 py-3">Guruh</th>
                <th className="px-5 py-3">Oy</th>
                <th className="px-5 py-3">Usul</th>
                <th className="px-5 py-3">Izoh</th>
                <th className="px-5 py-3 text-right">Summa</th>
                <th className="px-5 py-3 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="px-5 py-4">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-500">
                    Tanlangan filtr bo'yicha to'lovlar topilmadi
                  </td>
                </tr>
              ) : (
                items.map((r) => {
                  const stObj = typeof r.studentId === "object" && r.studentId ? r.studentId : null;
                  return (
                    <tr key={r._id} className="transition-colors hover:bg-slate-50">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {fmtDateTime(r.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#0a1330]">
                        {stObj ? (
                          <button
                            type="button"
                            onClick={() => void openStudentHistory(stObj._id)}
                            className="text-left hover:underline"
                          >
                            {stObj.fullName}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {typeof r.groupId === "object" && r.groupId ? r.groupId.name : "—"}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs">{r.month}</td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-[#0a1330]">
                          {METHOD_LABEL[r.method] || r.method}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{r.note || "—"}</td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-bold text-emerald-700 whitespace-nowrap">
                        {som(r.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(r)}
                          title="O'chirish"
                          className="inline-flex items-center rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 transition-colors hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {payOpen && (
        <PayDebtModal
          target={{ studentId: "", studentName: "" }}
          onClose={() => setPayOpen(false)}
          onDone={() => {
            setPayOpen(false);
            void load();
          }}
        />
      )}

      {studentModal && (
        <StudentFinanceModal
          student={studentModal}
          canPay
          onClose={() => setStudentModal(null)}
          onPayClick={(target) => {
            setStudentModal(null);
            setPayTarget(target);
          }}
        />
      )}

      {payTarget && (
        <PayDebtModal
          target={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={() => {
            setPayTarget(null);
            void load();
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmModal
          title="To'lovni o'chirish"
          message="Ushbu to'lov yozuvini o'chirishni istaysizmi? O'quvchi qarzi qayta hisoblanadi."
          confirmLabel="Ha, o'chirish"
          busy={deleting}
          onConfirm={handleDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

export function Debtors() {
  const [items, setItems] = useState<Debtor[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [payTarget, setPayTarget] = useState<PayDebtTarget | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ items: Debtor[] }>("/payments/debtors");
      setItems(res.items);
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalOwed = items.reduce((sum, x) => sum + x.owed, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Qarzdorlar</h1>
          <p className="mt-1 text-sm text-slate-500">
            Joriy oy bo'yicha to'lov qoldig'i mavjud o'quvchilar — to'g'ridan-to'g'ri yopishingiz mumkin
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3">
          <div>
            <div className="text-xs text-slate-500">Jami qarz</div>
            <div className="font-mono text-base font-bold text-rose-700">{som(totalOwed)}</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <div className="text-xs text-slate-500">Qarzdorlar</div>
            <div className="font-mono text-base font-bold text-[#0a1330]">{items.length} ta</div>
          </div>
        </div>
      </div>

      {err && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {err}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-5 py-3">O'quvchi</th>
                <th className="px-5 py-3">Guruh</th>
                <th className="px-5 py-3">Telefon</th>
                <th className="px-5 py-3 text-right">Qarz summasi</th>
                <th className="px-5 py-3 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={5} className="px-5 py-4">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">
                    Joriy oyda qarzdor o'quvchilar yo'q
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={`${r.studentId}-${r.groupId}`} className="transition-colors hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-semibold text-[#0a1330]">{r.fullName}</td>
                    <td className="px-5 py-3.5 text-slate-700">{r.groupName}</td>
                    <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-600">
                      {r.parentPhone || r.phone || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-bold text-rose-700">
                      {som(r.owed)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPayTarget({
                            studentId: r.studentId,
                            studentName: r.fullName,
                            groupId: r.groupId,
                            groupName: r.groupName,
                            owed: r.owed,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0a1330] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-[#142352] whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Qarzni yopish
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {payTarget && (
        <PayDebtModal
          target={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={() => {
            setPayTarget(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
