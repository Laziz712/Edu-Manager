import { useCallback, useEffect, useState } from "react";
import { CreditCard, History, Wallet } from "lucide-react";
import { api, fmtDateTime, som } from "../lib/api";
import type { Payment, Student } from "../types/edumanager";
import { Modal } from "./Modal";
import type { PayDebtTarget } from "./PayDebtModal";

const METHOD_UZ: Record<Payment["method"], string> = {
  cash: "Naqd",
  card: "Karta",
  click: "Click",
  payme: "Payme",
  transfer: "O'tkazma",
};

interface StudentFinanceModalProps {
  student: Student;
  canPay: boolean;
  refreshTick?: number;
  onClose: () => void;
  onPayClick: (target: PayDebtTarget) => void;
}

export default function StudentFinanceModal({
  student,
  canPay,
  refreshTick = 0,
  onClose,
  onPayClick,
}: StudentFinanceModalProps) {
  const [history, setHistory] = useState<Payment[]>([]);
  const [liveStudent, setLiveStudent] = useState<Student>(student);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, stRes] = await Promise.all([
        api<{ items: Payment[] }>(`/payments?studentId=${student._id}`),
        api<{ items: Student[] }>(`/students`),
      ]);
      setHistory(payRes.items);
      const updated = stRes.items.find((s) => s._id === student._id);
      if (updated) setLiveStudent(updated);
    } catch {
      // Ignore transient load failures
    } finally {
      setLoading(false);
    }
  }, [student._id]);

  useEffect(() => {
    void load();
  }, [load, refreshTick]);

  const totalPaidAllTime = history.reduce((sum, p) => sum + p.amount, 0);
  const owed = liveStudent.owed ?? 0;
  const groupDebts = liveStudent.groupDebts || [];

  return (
    <Modal
      title={`${liveStudent.fullName} — To'lovlar va qarz`}
      subtitle={[liveStudent.phone, liveStudent.parentPhone].filter(Boolean).join(" · ") || "O'quvchi hisobi"}
      onClose={onClose}
      wide
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-medium text-slate-500">Joriy oydagi qarz</div>
            <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${owed > 0 ? "text-rose-700" : "text-emerald-700"}`}>
              {owed > 0 ? som(owed) : "Qarz yo'q"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-medium text-slate-500">Shu oy to'langan</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0a1330]">
              {som(liveStudent.paidThisMonth ?? 0)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-medium text-slate-500">Jami to'lovlar ({history.length} ta)</div>
            <div className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700">
              {som(totalPaidAllTime)}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0a1330]">
              <Wallet className="h-4 w-4 text-slate-500" />
              Guruhlar bo'yicha joriy oy holati
            </h3>
            {canPay && (
              <button
                type="button"
                onClick={() =>
                  onPayClick({
                    studentId: liveStudent._id,
                    studentName: liveStudent.fullName,
                    owed,
                    groupDebts,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0a1330] px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#142352]"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {owed > 0 ? "Qarzni yopish" : "To'lov qabul qilish"}
              </button>
            )}
          </div>
          {groupDebts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-xs text-slate-500">
              O'quvchi hozircha faol guruhlarga biriktirilmagan.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {groupDebts.map((g) => (
                <div key={g.groupId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <div className="font-semibold text-[#0a1330]">{g.groupName}</div>
                    <div className="mt-0.5 text-xs text-slate-500 font-mono">
                      Oylik: {som(g.monthlyPrice)} · To'langan: {som(g.paid)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono text-xs font-bold ${
                        g.owed > 0 ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {g.owed > 0 ? `Qarz: ${som(g.owed)}` : "To'langan"}
                    </span>
                    {canPay && g.owed > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onPayClick({
                            studentId: liveStudent._id,
                            studentName: liveStudent.fullName,
                            groupId: g.groupId,
                            groupName: g.groupName,
                            owed: g.owed,
                            groupDebts,
                          })
                        }
                        className="rounded-md bg-[#0a1330] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#142352]"
                      >
                        To'lash
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0a1330]">
            <History className="h-4 w-4 text-slate-500" />
            To'lovlar tarixi
          </h3>
          {loading ? (
            <div className="py-6 text-center text-xs text-slate-500">Yuklanmoqda…</div>
          ) : history.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
              Hali to'lovlar amalga oshirilmagan
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 font-semibold text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Sana</th>
                    <th className="px-3.5 py-2.5">Guruh</th>
                    <th className="px-3.5 py-2.5">Oy</th>
                    <th className="px-3.5 py-2.5">Usul</th>
                    <th className="px-3.5 py-2.5">Izoh</th>
                    <th className="px-3.5 py-2.5 text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                        {fmtDateTime(p.createdAt)}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-[#0a1330]">
                        {typeof p.groupId === "object" && p.groupId ? p.groupId.name : "—"}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono">{p.month}</td>
                      <td className="px-3.5 py-2.5">{METHOD_UZ[p.method] || p.method}</td>
                      <td className="px-3.5 py-2.5 text-slate-500">{p.note || "—"}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap">
                        {som(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
