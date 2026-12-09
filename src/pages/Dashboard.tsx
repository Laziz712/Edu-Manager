import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import PayDebtModal, { type PayDebtTarget } from "../components/PayDebtModal";
import { api, som } from "../lib/api";
import type { DashboardData } from "../types/edumanager";

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Dashboard() {
  const [d, setD] = useState<DashboardData | null>(null);
  const [err, setErr] = useState("");
  const [payTarget, setPayTarget] = useState<PayDebtTarget | null>(null);

  const load = useCallback(() => {
    api<DashboardData>("/dashboard")
      .then(setD)
      .catch((e) => setErr(e instanceof Error ? e.message : "Yuklashda xatolik"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (err) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
        {err}
      </div>
    );
  }

  if (!d) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  const todayLabel = new Date().toLocaleDateString("uz-UZ", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Bosh sahifa</h1>
          <p className="mt-1 text-sm text-slate-500 capitalize">{todayLabel}</p>
        </div>
        <Link
          to="/attendance"
          className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-lg hover:shadow-[#0a1330]/20 active:translate-y-0 whitespace-nowrap shrink-0"
        >
          Davomatni ochish
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-[#0a1330] bg-[#0a1330] p-6 text-white shadow-sm transition-shadow duration-200 hover:shadow-xl hover:shadow-[#0a1330]/20"
        >
          <div className="text-sm font-medium text-slate-300">Bugungi davomat</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-white">
            {d.attendancePercent == null ? "—" : `${d.attendancePercent}%`}
          </div>
          <div className="mt-1.5 text-xs text-slate-300">belgilanganlar bo'yicha</div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Oylik tushum</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {som(d.revenue)}
          </div>
          <div className="mt-1.5 text-xs font-semibold text-emerald-700">joriy oy bo'yicha</div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.16, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Qarzdorlar</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {d.debtorsCount}
          </div>
          <div className="mt-1.5 font-mono text-xs font-semibold tabular-nums text-rose-700">
            {som(d.debtorsSum)}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.22, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Yangi o'quvchilar</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {d.newStudents}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            jami faol: {d.students} ta
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.24, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5 lg:col-span-3"
        >
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-[#0a1330]">Bugungi darslar</h2>
            <Link to="/groups" className="text-xs font-semibold text-[#0a1330] hover:underline">
              Barcha guruhlar
            </Link>
          </div>
          {d.lessons.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Bugungi kun uchun rejalashtirilgan darslar yo'q
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {d.lessons.map((l) => {
                const statusClass =
                  l.came == null
                    ? "text-slate-500"
                    : l.came === l.total
                    ? "text-emerald-700"
                    : "text-amber-700";
                return (
                  <div
                    key={l._id}
                    className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="w-16 shrink-0 font-mono text-sm font-semibold tabular-nums text-[#0a1330]">
                      {l.time || "—"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[#0a1330]">{l.name}</div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {[l.teacher, l.room].filter(Boolean).join(" · ") || "—"}
                      </div>
                    </div>
                    <div className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${statusClass}`}>
                      {l.came == null ? "Kutilmoqda" : `${l.came}/${l.total} keldi`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.3, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5 lg:col-span-2"
        >
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-[#0a1330]">To'lov kutilmoqda</h2>
            <Link to="/debtors" className="text-xs font-semibold text-[#0a1330] hover:underline">
              Barchasi
            </Link>
          </div>
          {d.debtors.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Qarzdor o'quvchilar yo'q
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {d.debtors.map((x) => (
                <div
                  key={`${x.studentId}-${x.groupId}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3.5 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[#0a1330]">{x.fullName}</div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">{x.groupName}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-rose-700">
                      {som(x.owed)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPayTarget({
                          studentId: x.studentId,
                          studentName: x.fullName,
                          groupId: x.groupId,
                          groupName: x.groupName,
                          owed: x.owed,
                        })
                      }
                      className="rounded-md bg-[#0a1330] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#142352]"
                    >
                      To'lash
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>
      </div>

      {payTarget && (
        <PayDebtModal
          target={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={() => {
            setPayTarget(null);
            load();
          }}
        />
      )}
    </div>
  );
}
