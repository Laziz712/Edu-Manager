import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock,
  MessageSquare,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { ConfirmModal, Modal } from "../components/Modal";
import { api } from "../lib/api";
import type {
  Group,
  SmsLog,
  SmsSettings,
  SmsStatus,
  SmsTrigger,
  Student,
} from "../types/edumanager";

const EASE = [0.22, 1, 0.36, 1] as const;

interface SmsPageData {
  settings: SmsSettings;
  logs: SmsLog[];
  gatewayConfigured: boolean;
}

const TRIGGER_LABELS: Record<SmsTrigger, string> = {
  attendance: "Davomat",
  payment: "To'lov",
  debt: "Qarzdorlik",
  manual: "Qo'lda",
};

const TRIGGER_CLASSES: Record<SmsTrigger, string> = {
  attendance: "border-amber-200 bg-amber-50 text-amber-800",
  payment: "border-emerald-200 bg-emerald-50 text-emerald-800",
  debt: "border-rose-200 bg-rose-50 text-rose-800",
  manual: "border-slate-200 bg-slate-100 text-[#0a1330]",
};

const STATUS_META: Record<SmsStatus, { label: string; cls: string }> = {
  sent: { label: "Yuborildi", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  queued: { label: "Navbatda", cls: "border-sky-200 bg-sky-50 text-sky-800" },
  failed: { label: "Xatolik", cls: "border-rose-200 bg-rose-50 text-rose-800" },
};

const TEMPLATE_VARS = [
  "{student}",
  "{group}",
  "{date}",
  "{status}",
  "{amount}",
  "{month}",
  "{debt}",
  "{center}",
];

const DEFAULT_SETTINGS: SmsSettings = {
  enabled: true,
  autoOnAbsent: true,
  autoOnLate: false,
  autoOnPayment: true,
  absentTemplate:
    "Hurmatli ota-ona, {student} bugun ({date}) «{group}» darsiga {status}. — {center}",
  paymentTemplate:
    "{center}: {student} uchun {amount} to'lov ({month}) qabul qilindi. Rahmat!",
  debtTemplate:
    "Hurmatli ota-ona, {student}ning «{group}» guruhidan {debt} qarzdorligi mavjud. Iltimos, to'lovni amalga oshiring. — {center}",
};

export default function SmsNotifications() {
  const [settings, setSettings] = useState<SmsSettings>(DEFAULT_SETTINGS);
  const [logs, setLogs] = useState<SmsLog[]>([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  const [triggerFilter, setTriggerFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });

  const [savingSettings, setSavingSettings] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [confirmRemind, setConfirmRemind] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SmsLog | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Compose modal state
  const [composeOpen, setComposeOpen] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [targetType, setTargetType] = useState<"student" | "group" | "custom">("student");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [customName, setCustomName] = useState("");
  const [composeText, setComposeText] = useState(
    "Hurmatli ota-ona, {student}ning darslari bo'yicha eslatma. — {center}"
  );
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (triggerFilter) qs.set("trigger", triggerFilter);
      if (search.trim()) qs.set("q", search.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const data = await api<SmsPageData>(`/sms${suffix}`);
      setSettings(data.settings || DEFAULT_SETTINGS);
      setLogs(data.logs || []);
      setGatewayConfigured(!!data.gatewayConfigured);
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Yuklashda xatolik", err: true });
    } finally {
      setLoading(false);
    }
  }, [triggerFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const openCompose = async () => {
    setComposeOpen(true);
    try {
      const [stRes, grRes] = await Promise.all([
        api<{ items: Student[] }>("/students?status=active"),
        api<{ items: Group[] }>("/groups?status=active"),
      ]);
      setStudents(stRes.items);
      setGroups(grRes.items);
      if (!selectedStudentId && stRes.items[0]) setSelectedStudentId(stRes.items[0]._id);
      if (!selectedGroupId && grRes.items[0]) setSelectedGroupId(grRes.items[0]._id);
    } catch {
      // Keep modal open even if auxiliary fetch fails
    }
  };

  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setMsg({ t: "", err: false });
    try {
      const updated = await api<SmsSettings>("/sms/settings", {
        method: "PUT",
        body: settings,
      });
      setSettings(updated);
      setMsg({ t: "SMS qoidalari va shablonlar saqlandi", err: false });
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Saqlashda xatolik", err: true });
    } finally {
      setSavingSettings(false);
    }
  };

  const sendCompose = async (e: FormEvent) => {
    e.preventDefault();
    if (!composeText.trim()) {
      setMsg({ t: "Xabar matnini kiriting", err: true });
      return;
    }
    setSending(true);
    setMsg({ t: "", err: false });
    try {
      const res = await api<{ count: number }>("/sms/send", {
        method: "POST",
        body: {
          targetType,
          studentId: targetType === "student" ? selectedStudentId : undefined,
          groupId: targetType === "group" ? selectedGroupId : undefined,
          phone: targetType === "custom" ? customPhone : undefined,
          recipientName: targetType === "custom" ? customName : undefined,
          message: composeText,
        },
      });
      setComposeOpen(false);
      setMsg({ t: `${res.count} ta SMS xabarnoma yaratildi`, err: false });
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Yuborishda xatolik", err: true });
    } finally {
      setSending(false);
    }
  };

  const handleRemindDebtors = async () => {
    setReminding(true);
    try {
      const res = await api<{ count: number }>("/sms/remind-debtors", { method: "POST" });
      setConfirmRemind(false);
      setMsg({
        t:
          res.count > 0
            ? `${res.count} ta qarzdorga eslatma SMS tayyorlandi`
            : "Joriy oyda telefon raqamli qarzdorlar topilmadi",
        err: false,
      });
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Xatolik yuz berdi", err: true });
    } finally {
      setReminding(false);
    }
  };

  const handleDeleteLog = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/sms/${deleteTarget._id}`, { method: "DELETE" });
      setDeleteTarget(null);
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "O'chirishda xatolik", err: true });
    } finally {
      setDeleting(false);
    }
  };

  const totalCount = logs.length;
  const sentCount = logs.filter((l) => l.status === "sent").length;
  const queuedCount = logs.filter((l) => l.status === "queued").length;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">
            SMS Xabarnoma
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Davomat, to'lov va qarzdorlik bo'yicha ota-onalarga avtomatik SMS xabarlar
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmRemind(true)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0a1330] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <BellRing className="h-4 w-4" />
            Qarzdorlarga eslatma yuborish
          </button>
          <button
            type="button"
            onClick={openCompose}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-lg hover:shadow-[#0a1330]/20 whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            Yangi SMS yuborish
          </button>
        </div>
      </div>

      {msg.t && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            msg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {msg.t}
        </div>
      )}

      {/* Summary KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Jami xabarnomalar", value: String(totalCount), sub: "Filtrlangan ro'yxat", dark: true },
          { label: "Yuborilgan", value: String(sentCount), sub: "Shlyuz orqali yetkazilgan", dark: false },
          { label: "Navbatda", value: String(queuedCount), sub: "SMS jurnali / qo'lda yuborish", dark: false },
          {
            label: "SMS shlyuz holati",
            value: gatewayConfigured ? "Faol" : "Jurnal rejimi",
            sub: gatewayConfigured
              ? "Server SMS provayderiga ulangan"
              : "Telefon orqali 1 bosishda yuborish mavjud",
            dark: false,
          },
        ].map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.05, ease: EASE }}
            className={`rounded-2xl border p-5 ${
              card.dark
                ? "border-[#0a1330] bg-[#0a1330] text-white shadow-md shadow-[#0a1330]/15"
                : "border-slate-200 bg-white text-[#0a1330]"
            }`}
          >
            <div className={`text-xs font-medium ${card.dark ? "text-slate-300" : "text-slate-500"}`}>
              {card.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tracking-tight">{card.value}</div>
            <div className={`mt-1 text-xs ${card.dark ? "text-slate-300" : "text-slate-500"}`}>
              {card.sub}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Rules & Templates */}
      <form
        onSubmit={saveSettings}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0a1330]">
              Avtomatik xabarnoma qoidalari
            </h2>
            <p className="text-xs text-slate-500">
              Davomat saqlanganda yoki to'lov kiritilganda ota-onalarga avtomatik xabar tayyorlanadi
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142352] disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {savingSettings ? "Saqlanmoqda…" : "Qoidalarni saqlash"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              key: "enabled" as const,
              title: "Avto SMS tizimi",
              desc: "Barcha avtomatik xabarlarni yoqish",
            },
            {
              key: "autoOnAbsent" as const,
              title: "Darsga kelmasa",
              desc: "«Kelmadi» belgilanganda ota-onaga yuborish",
            },
            {
              key: "autoOnLate" as const,
              title: "Kech qolsa",
              desc: "«Kech qoldi» belgilanganda ogohlantirish",
            },
            {
              key: "autoOnPayment" as const,
              title: "To'lov qabul qilinsa",
              desc: "Har bir to'lovdan so'ng chek SMS yuborish",
            },
          ].map((item) => (
            <label
              key={item.key}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                settings[item.key]
                  ? "border-[#0a1330] bg-slate-50"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0a1330] focus:ring-[#0a1330]"
              />
              <div>
                <div className="text-sm font-semibold text-[#0a1330]">{item.title}</div>
                <div className="mt-0.5 text-xs text-slate-500">{item.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
              Davomat shabloni
            </label>
            <textarea
              rows={3}
              value={settings.absentTemplate}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, absentTemplate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
              To'lov shabloni
            </label>
            <textarea
              rows={3}
              value={settings.paymentTemplate}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, paymentTemplate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
              Qarzdorlik eslatmasi shabloni
            </label>
            <textarea
              rows={3}
              value={settings.debtTemplate}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, debtTemplate: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span className="font-semibold text-[#0a1330]">O'zgaruvchilar:</span>
          {TEMPLATE_VARS.map((v) => (
            <code
              key={v}
              className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[#0a1330]"
            >
              {v}
            </code>
          ))}
        </div>
      </form>

      {/* SMS Logs Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["", "Barchasi"],
              ["attendance", "Davomat"],
              ["payment", "To'lov"],
              ["debt", "Qarzdorlik"],
              ["manual", "Qo'lda"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTriggerFilter(val)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  triggerFilter === val
                    ? "bg-[#0a1330] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-[#0a1330]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ism, telefon yoki matn..."
              className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-3.5 text-xs text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Yuklanmoqda…</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <MessageSquare className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-[#0a1330]">SMS xabarlar tarixi bo'sh</p>
            <p className="mt-1 text-xs text-slate-500">
              Davomat belgilanganda, to'lov qabul qilinganda yoki qo'lda yuborilganda shu yerda ko'rinadi
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Qabul qiluvchi</th>
                  <th className="px-4 py-3">Sabab</th>
                  <th className="px-4 py-3">Xabar matni</th>
                  <th className="px-4 py-3">Holati</th>
                  <th className="px-4 py-3">Vaqt</th>
                  <th className="px-5 py-3 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((item) => {
                  const st = STATUS_META[item.status] || STATUS_META.queued;
                  const cleanDigits = item.phone.replace(/[^\d+]/g, "");
                  return (
                    <tr key={item._id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 align-top">
                        <div className="font-semibold text-[#0a1330]">{item.studentName}</div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500">{item.phone}</div>
                        {item.groupName && (
                          <div className="mt-0.5 text-[11px] text-slate-400">{item.groupName}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            TRIGGER_CLASSES[item.trigger]
                          }`}
                        >
                          {TRIGGER_LABELS[item.trigger]}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3.5 align-top text-xs leading-relaxed text-slate-700">
                        {item.message}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${st.cls}`}
                        >
                          {item.status === "sent" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : item.status === "failed" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-500 whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString("uz-UZ", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-5 py-3.5 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {cleanDigits && (
                            <a
                              href={`sms:${cleanDigits}?body=${encodeURIComponent(item.message)}`}
                              title="Telefondan SMS yuborish"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Smartphone className="h-3.5 w-3.5" />
                              SMS ilova
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title="O'chirish"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Compose SMS Modal */}
      {composeOpen && (
        <Modal
          title="Yangi SMS xabarnoma yuborish"
          subtitle="Bitta o'quvchiga, butun guruhga yoki ixtiyoriy raqamga"
          onClose={() => setComposeOpen(false)}
        >
          <form onSubmit={sendCompose} className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                ["student", "O'quvchiga"],
                ["group", "Butun guruhga"],
                ["custom", "Boshqa raqamga"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTargetType(id as "student" | "group" | "custom")}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    targetType === id
                      ? "bg-[#0a1330] text-white shadow-xs"
                      : "text-slate-600 hover:text-[#0a1330]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {targetType === "student" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                  O'quvchini tanlang
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                >
                  <option value="">— tanlang —</option>
                  {students.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.fullName} ({s.parentPhone || s.phone || "Raqam yo'q"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === "group" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                  Guruhni tanlang
                </label>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                >
                  <option value="">— tanlang —</option>
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name} ({g.students.length} ta o'quvchi)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === "custom" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                    Qabul qiluvchi ismi
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Masalan: Jasur aka"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                    Telefon raqami
                  </label>
                  <input
                    type="tel"
                    required
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                Xabar matni
              </label>
              <textarea
                rows={4}
                required
                value={composeText}
                onChange={(e) => setComposeText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {["{student}", "{group}", "{date}", "{center}"].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => setComposeText((t) => `${t} ${token}`.trim())}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-[#0a1330] hover:bg-slate-100"
                  >
                    + {token}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {sending ? "Yuborilmoqda…" : "Yuborish"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmRemind && (
        <ConfirmModal
          title="Qarzdorlarga SMS eslatma yuborish"
          message="Joriy oyda qarzi mavjud barcha faol o'quvchilarning ota-onalariga qarzdorlik shabloni asosida SMS xabarnoma tayyorlanadi. Davom etasizmi?"
          confirmLabel="Ha, yuborish"
          danger={false}
          busy={reminding}
          onConfirm={handleRemindDebtors}
          onClose={() => setConfirmRemind(false)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          title="SMS yozuvini o'chirish"
          message={`«${deleteTarget.studentName}» uchun saqlangan ushbu SMS yozuvini o'chirmoqchimisiz?`}
          confirmLabel="O'chirish"
          busy={deleting}
          onConfirm={handleDeleteLog}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
