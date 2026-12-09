import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { api, som } from "../lib/api";
import type { Group, Payment, Student, StudentGroupDebt } from "../types/edumanager";
import { Modal } from "./Modal";

const METHODS: Array<[Payment["method"], string]> = [
  ["cash", "Naqd"],
  ["card", "Karta"],
  ["click", "Click"],
  ["payme", "Payme"],
  ["transfer", "O'tkazma"],
];

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10";

const currentMonth = () => new Date().toLocaleDateString("en-CA").slice(0, 7);

export interface PayDebtTarget {
  studentId: string;
  studentName: string;
  groupId?: string;
  groupName?: string;
  owed?: number;
  groupDebts?: StudentGroupDebt[];
}

interface PayDebtModalProps {
  target: PayDebtTarget | null;
  onClose: () => void;
  onDone: () => void;
}

export default function PayDebtModal({ target, onClose, onDone }: PayDebtModalProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [studentId, setStudentId] = useState(target?.studentId || "");
  const [groupId, setGroupId] = useState(target?.groupId || "");
  const [amount, setAmount] = useState(target?.owed && target.owed > 0 ? String(target.owed) : "");
  const [month, setMonth] = useState(currentMonth());
  const [method, setMethod] = useState<Payment["method"]>("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!target?.studentId) {
      api<{ items: Student[] }>("/students?status=active")
        .then((d) => setStudents(d.items))
        .catch(() => {});
    }
    if (!target?.groupId) {
      api<{ items: Group[] }>("/groups?status=active")
        .then((d) => setGroups(d.items))
        .catch(() => {});
    }
  }, [target]);

  useEffect(() => {
    if (target) {
      const firstIndebted =
        target.groupDebts?.find((g) => g.owed > 0) || target.groupDebts?.[0];
      setStudentId(target.studentId);
      setGroupId(target.groupId || firstIndebted?.groupId || "");
      const defAmount = target.owed ?? firstIndebted?.owed ?? 0;
      setAmount(defAmount > 0 ? String(defAmount) : "");
      setMonth(currentMonth());
      setNote("");
      setErr("");
    }
  }, [target]);

  const handleGroupChange = (nextGid: string) => {
    setGroupId(nextGid);
    const matchedDebt = target?.groupDebts?.find((g) => g.groupId === nextGid);
    if (matchedDebt && matchedDebt.owed > 0) {
      setAmount(String(matchedDebt.owed));
    } else {
      const grp = groups.find((g) => g._id === nextGid);
      if (grp?.monthlyPrice) setAmount(String(grp.monthlyPrice));
    }
  };

  const handleStudentChange = (nextSid: string) => {
    setStudentId(nextSid);
    const st = students.find((s) => s._id === nextSid);
    const firstDebt = st?.groupDebts?.find((g) => g.owed > 0) || st?.groupDebts?.[0];
    if (firstDebt) {
      setGroupId(firstDebt.groupId);
      setAmount(firstDebt.owed > 0 ? String(firstDebt.owed) : String(firstDebt.monthlyPrice || ""));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      setErr("O'quvchini tanlang");
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setErr("To'lov summasi 0 dan katta bo'lishi kerak");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await api("/payments", {
        method: "POST",
        body: {
          studentId,
          groupId: groupId || undefined,
          amount: numAmount,
          month,
          method,
          note: note.trim() || undefined,
        },
      });
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "To'lovni saqlashda xatolik");
    } finally {
      setBusy(false);
    }
  };

  const availableGroups = target?.groupDebts?.length
    ? target.groupDebts.map((g) => ({
        _id: g.groupId,
        label: `${g.groupName}${g.owed > 0 ? ` (qarz: ${som(g.owed)})` : " (to'langan)"}`,
      }))
    : groups.map((g) => ({
        _id: g._id,
        label: `${g.name} (${som(g.monthlyPrice)})`,
      }));

  return (
    <Modal
      title={target?.studentName ? "Qarzni yopish / To'lov qabul qilish" : "Yangi to'lov qabul qilish"}
      subtitle={
        target?.studentName
          ? `${target.studentName}${target.groupName ? ` · ${target.groupName}` : ""}`
          : "O'quvchi to'lovini qayd etish"
      }
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        {err && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {err}
          </div>
        )}

        {!target?.studentId && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">
              O'quvchi <span className="text-rose-600">*</span>
            </span>
            <select
              required
              value={studentId}
              onChange={(e) => handleStudentChange(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">— o'quvchini tanlang —</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.fullName}
                  {(s.owed || 0) > 0 ? ` (qarz: ${som(s.owed)})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}

        {target?.groupId && target.groupName ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="text-slate-500">Guruh va qoldiq</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-[#0a1330] text-sm">{target.groupName}</span>
              {(target.owed || 0) > 0 && (
                <span className="font-mono font-bold text-rose-700">{som(target.owed)}</span>
              )}
            </div>
          </div>
        ) : (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Guruh</span>
            <select
              value={groupId}
              onChange={(e) => handleGroupChange(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">— guruhni tanlang —</option>
              {availableGroups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">
              To'lov summasi (so'm) <span className="text-rose-600">*</span>
            </span>
            <input
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Masalan: 850000"
              className={`${INPUT_CLASS} font-mono`}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Qaysi oy uchun</span>
            <input
              type="month"
              required
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </label>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-slate-600">To'lov usuli</span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {METHODS.map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setMethod(code)}
                className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                  method === code
                    ? "border-[#0a1330] bg-[#0a1330] text-white shadow-sm"
                    : "border-slate-200 bg-white text-[#0a1330] hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Izoh (ixtiyoriy)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Masalan: Qarzdorlik yopildi"
            className={INPUT_CLASS}
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
          >
            Bekor qilish
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busy ? "Saqlanmoqda…" : "To'lovni tasdiqlash"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
