import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, CheckCircle2, Inbox, Phone, Search, Trash2, XCircle } from "lucide-react";
import { motion } from "motion/react";
import DeviceSyncCard from "../components/DeviceSyncCard";
import { Modal } from "../components/Modal";
import { PasswordInput } from "../components/PasswordInput";
import Resource from "../components/Resource";
import { useAuth } from "../context/AuthContext";
import { api, fmtDate, fmtDateTime, som } from "../lib/api";
import type {
  AuditItem,
  Center,
  CenterDetailData,
  GlobalSettings,
  Plan,
  PlatformPayment,
  PlatformUser,
  SuperStatsData,
  TrialRequest,
} from "../types/edumanager";

const CENTER_STATUS: Record<Center["status"], [string, string]> = {
  trial: ["Sinov", "text-amber-700"],
  active: ["Faol", "text-emerald-700"],
  blocked: ["Bloklangan", "text-rose-700"],
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  manager: "Menejer",
  teacher: "O'qituvchi",
  student: "O'quvchi",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10";

const EASE = [0.22, 1, 0.36, 1] as const;

export function SuperDashboard() {
  const [d, setD] = useState<SuperStatsData | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<SuperStatsData>("/super/stats")
      .then(setD)
      .catch((e) => setErr(e instanceof Error ? e.message : "Yuklashda xatolik"));
  }, []);

  if (err) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
        {err}
      </div>
    );
  }
  if (!d) return <div className="text-sm text-slate-500">Yuklanmoqda…</div>;

  const maxRev = Math.max(1, ...d.revenue.map((x) => x.sum));
  const totalCenters = d.centers.active + d.centers.trial + d.centers.blocked;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Platforma holati</h1>
          <p className="mt-1 text-sm text-slate-500">Barcha o'quv markazlar bo'yicha umumiy ko'rsatkichlar</p>
        </div>
        {(d.trialRequestsNew ?? 0) > 0 && (
          <Link
            to="/super/requests"
            className="inline-flex items-center gap-2.5 rounded-full border border-[#0a1330] bg-[#0a1330] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352]"
          >
            <Inbox className="h-4 w-4" />
            <span>{d.trialRequestsNew} ta yangi ulanish arizasi keldi</span>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.04, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-[#0a1330] bg-[#0a1330] p-6 text-white shadow-sm transition-shadow duration-200 hover:shadow-xl hover:shadow-[#0a1330]/20"
        >
          <div className="text-sm font-medium text-slate-300">Markazlar</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-white">
            {totalCenters}
          </div>
          <div className="mt-1.5 text-xs text-slate-300 tabular-nums">
            faol {d.centers.active} · sinov {d.centers.trial}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Oylik daromad (MRR)</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {som(d.mrr)}
          </div>
          <div className="mt-1.5 text-xs text-emerald-700 font-semibold">faol tariflar bo'yicha</div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.16, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Jami o'quvchilar</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {d.students}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            foydalanuvchilar: {d.users} ta
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.22, ease: EASE }}
          whileHover={{ y: -4 }}
          className="rounded-2xl border border-slate-200 bg-white p-6 text-[#0a1330] transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <div className="text-sm font-medium text-slate-500">Shu oy yangi markaz</div>
          <div className="mt-2.5 font-mono text-3xl font-bold tabular-nums text-[#0a1330]">
            {d.newCenters}
          </div>
          <div className="mt-1.5 text-xs text-rose-700 tabular-nums">
            bloklangan: {d.centers.blocked} ta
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
          <h2 className="mb-4 border-b border-slate-100 pb-3 text-base font-semibold text-[#0a1330]">
            So'nggi 6 oy tushumi
          </h2>
          {d.revenue.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">To'lovlar hali yo'q</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {d.revenue.map((x, idx) => (
                <div key={x._id} className="flex items-center gap-4 py-3.5">
                  <div className="w-20 shrink-0 font-mono text-xs font-medium text-slate-600">
                    {x._id}
                  </div>
                  <div className="flex-1">
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, (x.sum / maxRev) * 100)}%` }}
                        transition={{ duration: 0.55, delay: 0.1 + idx * 0.08, ease: EASE }}
                        className="h-full rounded-full bg-[#0a1330]"
                      />
                    </div>
                  </div>
                  <div className="w-36 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-[#0a1330]">
                    {som(x.sum)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.3, ease: EASE }}
          className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5 lg:col-span-2"
        >
          <h2 className="mb-4 border-b border-slate-100 pb-3 text-base font-semibold text-[#0a1330]">
            Obunasi tugayotgan (7 kun)
          </h2>
          {d.expiring.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">Yaqin kunlarda tugaydigan obuna yo'q</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {d.expiring.map((c) => (
                <div
                  key={c._id}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3.5 transition-colors hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[#0a1330]">{c.name}</div>
                    <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                      {c.phone || "—"}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-xs font-semibold text-amber-700">
                    {fmtDate(c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}

function CenterDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<CenterDetailData | null>(null);

  useEffect(() => {
    api<CenterDetailData>(`/super/centers/${id}`).then(setD).catch(() => {});
  }, [id]);

  return (
    <Modal title={d ? d.center.name : "Markaz tafsilotlari"} onClose={onClose} wide>
      {!d ? (
        <div className="py-8 text-center text-sm text-slate-500">Yuklanmoqda…</div>
      ) : (
        <div className="space-y-5">
          <div className="text-xs text-slate-600">
            Ro'yxatdan o'tgan: {fmtDate(d.center.createdAt)} · Oxirgi kirish:{" "}
            {fmtDate(d.lastLoginAt)} · Tarif: {d.center.plan?.name || "—"} ·{" "}
            <span className={`font-semibold ${CENTER_STATUS[d.center.status][1]}`}>
              {CENTER_STATUS[d.center.status][0]}
            </span>
            {d.center.blockReason ? ` (${d.center.blockReason})` : ""}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs text-slate-500">O'quvchilar</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0a1330]">
                {d.counts.students}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs text-slate-500">Guruhlar</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0a1330]">
                {d.counts.groups}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs text-slate-500">O'qituvchilar</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0a1330]">
                {d.counts.teachers}
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#0a1330]">Adminlar</h3>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {d.owners.map((o) => (
                <div key={o._id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-[#0a1330]">{o.name}</div>
                    <div className="font-mono text-xs text-slate-500">
                      {o.login} · {o.phone || "—"}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-500">{fmtDate(o.lastLoginAt)}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#0a1330]">To'lovlar tarixi</h3>
            {d.payments.length === 0 ? (
              <div className="text-xs text-slate-500">To'lovlar yo'q</div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.payments.map((p) => (
                  <div key={p._id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <div>
                      <div className="font-medium text-[#0a1330]">
                        {fmtDate(p.paidAt)} · {p.months} oy
                      </div>
                      <div className="text-xs text-slate-500">
                        {[p.method, p.note].filter(Boolean).join(" · ") || "—"}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                      {som(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#0a1330]">So'nggi harakatlar</h3>
            {d.history.length === 0 ? (
              <div className="text-xs text-slate-500">Harakatlar tarixi yo'q</div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.history.slice(0, 15).map((h) => (
                  <div key={h._id} className="flex items-center justify-between px-3.5 py-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#0a1330]">{h.action}</span> · {h.entity}
                      {h.userId?.name ? ` (${h.userId.name})` : ""}
                    </div>
                    <span className="font-mono text-slate-500">{fmtDateTime(h.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function Centers() {
  const { impersonate } = useAuth();
  const nav = useNavigate();
  const [reloadKey, setReloadKey] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [payCenter, setPayCenter] = useState<Center | null>(null);
  const [payForm, setPayForm] = useState({ months: "1", amount: "", method: "cash", note: "" });
  const [blockCenter, setBlockCenter] = useState<Center | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = () => setReloadKey((x) => x + 1);

  const openPay = (c: Center) => {
    setPayCenter(c);
    setPayForm({
      months: "1",
      amount: String(c.plan?.price || ""),
      method: "cash",
      note: "",
    });
    setActionErr("");
  };

  const submitPay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payCenter) return;
    setBusy(true);
    setActionErr("");
    try {
      await api("/super/platform-payments", {
        method: "POST",
        body: {
          centerId: payCenter._id,
          months: Number(payForm.months),
          amount: Number(payForm.amount),
          method: payForm.method,
          note: payForm.note,
        },
      });
      setPayCenter(null);
      reload();
    } catch (e2) {
      setActionErr(e2 instanceof Error ? e2.message : "Xatolik");
    } finally {
      setBusy(false);
    }
  };

  const submitBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockCenter) return;
    setBusy(true);
    setActionErr("");
    try {
      await api(`/super/centers/${blockCenter._id}/block`, {
        method: "POST",
        body: { reason: blockReason },
      });
      setBlockCenter(null);
      setBlockReason("");
      reload();
    } catch (e2) {
      setActionErr(e2 instanceof Error ? e2.message : "Xatolik");
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (id: string) => {
    try {
      await api(`/super/centers/${id}/unblock`, { method: "POST" });
      reload();
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : "Xatolik");
    }
  };

  return (
    <>
      <Resource<Center>
        title="O'quv markazlar"
        subtitle="Platformaga ulangan barcha markazlar boshqaruvi"
        endpoint="/super/centers"
        addLabel="Markaz qo'shish"
        reloadKey={reloadKey}
        statusFilter={{
          key: "status",
          tabs: [
            { value: "", label: "Barchasi" },
            { value: "active", label: "Faol" },
            { value: "trial", label: "Sinov" },
            { value: "blocked", label: "Bloklangan" },
          ],
        }}
        columns={[
          {
            label: "Nomi",
            render: (r) => (
              <button
                type="button"
                onClick={() => setDetailId(r._id)}
                className="text-left font-semibold text-[#0a1330] hover:underline"
              >
                {r.name}
              </button>
            ),
          },
          { label: "Shahar", key: "city" },
          { label: "Tarif", render: (r) => r.plan?.name || "—" },
          {
            label: "Holat",
            render: (r) => (
              <span className={`text-xs font-semibold ${CENTER_STATUS[r.status]?.[1] || "text-slate-600"}`}>
                {CENTER_STATUS[r.status]?.[0] || r.status}
              </span>
            ),
          },
          {
            label: "O'quvchi",
            align: "right",
            render: (r) => <span className="font-mono text-xs">{r.studentCount ?? 0}</span>,
          },
          {
            label: "Obuna tugashi",
            render: (r) => (
              <span className="font-mono text-xs text-slate-600">
                {fmtDate(r.status === "trial" ? r.trialEndsAt : r.subscriptionEndsAt)}
              </span>
            ),
          },
          {
            label: "Ro'yxatdan o'tgan",
            render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDate(r.createdAt)}</span>,
          },
        ]}
        fields={[
          { key: "name", label: "Markaz nomi", required: true },
          { key: "ownerName", label: "Egasi" },
          { key: "phone", label: "Telefon" },
          { key: "city", label: "Shahar" },
          { key: "address", label: "Manzil" },
          {
            key: "planId",
            label: "Tarif",
            type: "select",
            optionsFrom: {
              endpoint: "/super/plans",
              label: (i) => `${String(i.name)} (${Number(i.price).toLocaleString("ru-RU")} so'm)`,
            },
          },
          { key: "adminName", label: "Admin ismi", createOnly: true },
          { key: "adminLogin", label: "Admin logini", required: true, createOnly: true },
          {
            key: "adminPassword",
            label: "Admin paroli (kamida 8 belgi)",
            type: "password",
            required: true,
            createOnly: true,
          },
        ]}
        canDelete
        actions={(r) => (
          <>
            <button
              type="button"
              onClick={async () => {
                await impersonate(r._id);
                nav("/");
              }}
              className="rounded-md bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#142352] whitespace-nowrap"
            >
              Kirish
            </button>
            <button
              type="button"
              onClick={() => openPay(r)}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              To'lov
            </button>
            {r.status === "blocked" ? (
              <button
                type="button"
                onClick={() => unblock(r._id)}
                className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap"
              >
                Faollashtirish
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBlockCenter(r);
                  setBlockReason("");
                  setActionErr("");
                }}
                className="rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap"
              >
                Bloklash
              </button>
            )}
          </>
        )}
      />

      {detailId && <CenterDetail id={detailId} onClose={() => setDetailId(null)} />}

      {payCenter && (
        <Modal
          title="Obuna to'lovini qayd etish"
          subtitle={payCenter.name}
          onClose={() => setPayCenter(null)}
        >
          <form onSubmit={submitPay} className="space-y-4">
            {actionErr && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {actionErr}
              </div>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Necha oy uchun?</span>
              <input
                type="number"
                min={1}
                max={24}
                required
                value={payForm.months}
                onChange={(e) => {
                  const m = e.target.value;
                  const unit = payCenter.plan?.price || 0;
                  setPayForm((s) => ({
                    ...s,
                    months: m,
                    amount: unit ? String(unit * (Number(m) || 1)) : s.amount,
                  }));
                }}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">
                To'lov summasi (so'm)
              </span>
              <input
                type="number"
                min={0}
                required
                value={payForm.amount}
                onChange={(e) => setPayForm((s) => ({ ...s, amount: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">To'lov usuli</span>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm((s) => ({ ...s, method: e.target.value }))}
                className={INPUT_CLASS}
              >
                <option value="cash">Naqd</option>
                <option value="transfer">Bank o'tkazmasi</option>
                <option value="click">Click</option>
                <option value="payme">Payme</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Izoh</span>
              <input
                value={payForm.note}
                onChange={(e) => setPayForm((s) => ({ ...s, note: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayCenter(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] disabled:opacity-60"
              >
                {busy ? "Saqlanmoqda…" : "Tasdiqlash"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {blockCenter && (
        <Modal
          title="Markazni bloklash"
          subtitle={blockCenter.name}
          onClose={() => setBlockCenter(null)}
        >
          <form onSubmit={submitBlock} className="space-y-4">
            {actionErr && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {actionErr}
              </div>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Bloklash sababi</span>
              <input
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Masalan: Obuna to'lovi kechikdi"
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockCenter(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-rose-600 px-5 py-2 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-rose-700 disabled:opacity-60"
              >
                {busy ? "Bajarilmoqda…" : "Bloklash"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Plans() {
  return (
    <Resource<Plan>
      title="Tariflar"
      subtitle="O'quv markazlar uchun obuna paketlari"
      endpoint="/super/plans"
      addLabel="Tarif qo'shish"
      search={false}
      columns={[
        { label: "Nomi", render: (r) => <span className="font-semibold text-[#0a1330]">{r.name}</span> },
        {
          label: "Narxi (oyiga)",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-semibold text-[#0a1330]">{som(r.price)}</span>,
        },
        {
          label: "O'quvchi limiti",
          align: "right",
          render: (r) => <span className="font-mono text-xs">{r.maxStudents}</span>,
        },
        {
          label: "Face ID",
          render: (r) => (
            <span className={`text-xs font-semibold ${r.faceId ? "text-emerald-700" : "text-slate-400"}`}>
              {r.faceId ? "Kiritilgan" : "Yo'q"}
            </span>
          ),
        },
      ]}
      fields={[
        { key: "name", label: "Tarif nomi", required: true },
        { key: "price", label: "Narxi (so'm/oy)", type: "number", required: true, default: 0 },
        { key: "maxStudents", label: "O'quvchi limiti", type: "number", default: 100 },
        { key: "faceId", label: "Face ID kiritilgan", type: "bool" },
      ]}
    />
  );
}

export function PlatformPayments() {
  return (
    <Resource<PlatformPayment>
      title="Markazlar to'lovlari"
      subtitle="O'quv markazlarning EduManager platformasiga to'lovlari"
      endpoint="/super/platform-payments"
      canWrite={false}
      search={false}
      columns={[
        { label: "Sana", render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDate(r.paidAt)}</span> },
        { label: "Markaz", render: (r) => <span className="font-semibold text-[#0a1330]">{r.centerId?.name || "—"}</span> },
        { label: "Tarif", render: (r) => r.planId?.name || "—" },
        { label: "Muddat", render: (r) => <span className="font-mono text-xs">{r.months} oy</span> },
        {
          label: "Summa",
          align: "right",
          render: (r) => <span className="font-mono text-xs font-semibold text-emerald-700">{som(r.amount)}</span>,
        },
        { label: "Tugash sanasi", render: (r) => <span className="font-mono text-xs">{fmtDate(r.periodEnd)}</span> },
      ]}
    />
  );
}

export function Users() {
  const [reloadKey, setReloadKey] = useState(0);
  const [pwUser, setPwUser] = useState<PlatformUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [busy, setBusy] = useState(false);

  const toggleActive = async (u: PlatformUser) => {
    try {
      await api(`/super/users/${u._id}`, {
        method: "PUT",
        body: { active: !u.active },
      });
      setReloadKey((x) => x + 1);
    } catch (e) {
      setPwMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true });
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwUser) return;
    setBusy(true);
    try {
      await api(`/super/users/${pwUser._id}`, {
        method: "PUT",
        body: { password: newPassword },
      });
      setPwUser(null);
      setNewPassword("");
      setPwMsg({ t: `${pwUser.name} paroli yangilandi`, err: false });
    } catch (e2) {
      setPwMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {pwMsg.t && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-4 rounded-lg border px-4 py-3 text-sm ${
            pwMsg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {pwMsg.t}
        </motion.div>
      )}

      <Resource<PlatformUser>
        title="Foydalanuvchilar"
        subtitle="Barcha markazlardagi admin, menejer, o'qituvchi va o'quvchilar"
        endpoint="/super/users"
        canWrite={false}
        reloadKey={reloadKey}
        statusFilter={{
          key: "role",
          tabs: [
            { value: "", label: "Barchasi" },
            { value: "admin", label: "Admin" },
            { value: "manager", label: "Menejer" },
            { value: "teacher", label: "O'qituvchi" },
            { value: "student", label: "O'quvchi" },
          ],
        }}
        columns={[
          { label: "Ism", render: (r) => <span className="font-semibold text-[#0a1330]">{r.name}</span> },
          { label: "Login", render: (r) => <span className="font-mono text-xs text-slate-600">{r.login}</span> },
          { label: "Markaz", render: (r) => r.centerId?.name || "—" },
          { label: "Rol", render: (r) => ROLE_LABELS[r.role] || r.role },
          {
            label: "Holat",
            render: (r) => (
              <span className={`text-xs font-semibold ${r.active ? "text-emerald-700" : "text-rose-700"}`}>
                {r.active ? "Faol" : "Bloklangan"}
              </span>
            ),
          },
          { label: "Oxirgi kirish", render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDate(r.lastLoginAt)}</span> },
        ]}
        actions={(r) => (
          <>
            <button
              type="button"
              onClick={() => toggleActive(r)}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              {r.active ? "Bloklash" : "Faollashtirish"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPwUser(r);
                setNewPassword("");
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              Parol
            </button>
          </>
        )}
      />

      {pwUser && (
        <Modal
          title="Parolni almashtirish"
          subtitle={`${pwUser.name} (${pwUser.login})`}
          onClose={() => setPwUser(null)}
        >
          <form onSubmit={submitPassword} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">
                Yangi parol (kamida 8 belgi)
              </span>
              <PasswordInput
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPwUser(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] disabled:opacity-60"
              >
                {busy ? "Saqlanmoqda…" : "Almashtirish"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Audit() {
  return (
    <Resource<AuditItem>
      title="Tarix (audit)"
      subtitle="Tizimda kim, qachon va qanday amal bajargani jurnali"
      endpoint="/super/audit"
      canWrite={false}
      search={false}
      columns={[
        { label: "Vaqt", render: (r) => <span className="font-mono text-xs text-slate-500">{fmtDateTime(r.createdAt)}</span> },
        { label: "Foydalanuvchi", render: (r) => r.userId?.name || "—" },
        { label: "Markaz", render: (r) => r.centerId?.name || "—" },
        { label: "Harakat", render: (r) => <span className="font-mono text-xs font-semibold text-[#0a1330]">{r.action}</span> },
        { label: "Obyekt", key: "entity" },
        { label: "IP", render: (r) => <span className="font-mono text-xs text-slate-500">{r.ip || "—"}</span> },
      ]}
    />
  );
}

export function SuperSettings() {
  const [s, setS] = useState<GlobalSettings | null>(null);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ oldPassword: "", newPassword: "" });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    api<GlobalSettings>("/super/settings")
      .then(setS)
      .catch((e) => setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true }));
  }, []);

  if (!s) return <div className="text-sm text-slate-500">Yuklanmoqda…</div>;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api<GlobalSettings>("/super/settings", {
        method: "PUT",
        body: {
          platformName: s.platformName,
          supportPhone: s.supportPhone,
          supportTelegram: s.supportTelegram,
          trialDays: Number(s.trialDays) || 14,
        },
      });
      setS(updated);
      setMsg({ t: "Platforma sozlamalari saqlandi va asosiy sahifada yangilandi", err: false });
    } catch (e2) {
      setMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setSaving(false);
    }
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await api("/auth/password", { method: "POST", body: pw });
      setPw({ oldPassword: "", newPassword: "" });
      setMsg({ t: "SuperAdmin paroli muvaffaqiyatli o'zgartirildi", err: false });
    } catch (e2) {
      setMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setSavingPw(false);
    }
  };

  const fields: Array<[keyof GlobalSettings, string, string?]> = [
    ["platformName", "Platforma nomi"],
    ["supportPhone", "Qo'llab-quvvatlash telefoni"],
    ["supportTelegram", "Telegram manzili"],
    ["trialDays", "Sinov muddati (kun)", "number"],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Platforma sozlamalari</h1>
        <p className="mt-1 text-sm text-slate-500">Barcha markazlar va asosiy sahifa uchun umumiy tizim parametrlari</p>
      </div>

      {msg.t && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-lg border px-4 py-3 text-sm ${
            msg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 font-medium text-emerald-800"
          }`}
        >
          {msg.t}
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          onSubmit={save}
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <h2 className="text-lg font-semibold text-[#0a1330]">Platforma va aloqa ma'lumotlari</h2>
          {fields.map(([key, label, type]) => (
            <label key={key} className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
              <input
                type={type || "text"}
                min={key === "trialDays" ? 1 : undefined}
                max={key === "trialDays" ? 365 : undefined}
                value={s[key] ?? ""}
                onChange={(e) =>
                  setS({
                    ...s,
                    [key]: key === "trialDays" ? Number(e.target.value) : e.target.value,
                  })
                }
                className={INPUT_CLASS}
              />
            </label>
          ))}

          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md active:translate-y-0 disabled:opacity-60"
          >
            {saving ? "Saqlanmoqda…" : "Saqlash"}
          </button>
        </motion.form>

        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: EASE }}
          onSubmit={changePw}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4 transition-all duration-200 hover:border-[#0a1330]/30 hover:shadow-lg hover:shadow-[#0a1330]/5"
        >
          <h2 className="text-lg font-semibold text-[#0a1330]">SuperAdmin parolini o'zgartirish</h2>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Eski parol</span>
            <PasswordInput
              value={pw.oldPassword}
              onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
              required
              className={INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">
              Yangi parol (kamida 8 belgi)
            </span>
            <PasswordInput
              minLength={8}
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              required
              className={INPUT_CLASS}
            />
          </label>
          <button
            type="submit"
            disabled={savingPw}
            className="rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-md active:translate-y-0 disabled:opacity-60"
          >
            {savingPw ? "Saqlanmoqda…" : "Parolni yangilash"}
          </button>
        </motion.form>
      </div>

      <DeviceSyncCard />
    </div>
  );
}

const REQUEST_STATUS: Record<TrialRequest["status"], { label: string; cls: string }> = {
  new: { label: "Yangi", cls: "border-sky-200 bg-sky-50 text-sky-800" },
  contacted: { label: "Bog'lanildi", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  approved: { label: "Tasdiqlandi", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  rejected: { label: "Rad etildi", cls: "border-rose-200 bg-rose-50 text-rose-800" },
};

function makeLoginSlug(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 14);
  return clean ? `${clean}_admin` : "markaz_admin";
}

export function TrialRequests() {
  const [items, setItems] = useState<TrialRequest[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });
  const [approveReq, setApproveReq] = useState<TrialRequest | null>(null);
  const [approveForm, setApproveForm] = useState({
    name: "",
    phone: "",
    city: "",
    planId: "",
    adminName: "",
    adminLogin: "",
    adminPassword: "",
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (q.trim()) qs.set("q", q.trim());
      const s = qs.toString();
      const [reqs, planRes] = await Promise.all([
        api<{ items: TrialRequest[] }>(`/super/trial-requests${s ? `?${s}` : ""}`),
        plans.length ? Promise.resolve({ items: plans }) : api<{ items: Plan[] }>("/super/plans"),
      ]);
      setItems(reqs.items);
      if (!plans.length) setPlans(planRes.items);
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Yuklashda xatolik", err: true });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, q, plans]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const setStatus = async (id: string, status: TrialRequest["status"]) => {
    try {
      await api(`/super/trial-requests/${id}`, { method: "PUT", body: { status } });
      setMsg({ t: "Ariza holati yangilandi", err: false });
      await load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true });
    }
  };

  const remove = async (id: string) => {
    try {
      await api(`/super/trial-requests/${id}`, { method: "DELETE" });
      setMsg({ t: "Ariza o'chirildi", err: false });
      await load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Xatolik", err: true });
    }
  };

  const openApprove = (req: TrialRequest) => {
    setApproveReq(req);
    setApproveForm({
      name: req.centerName,
      phone: req.phone,
      city: req.city || "",
      planId: plans[0]?._id || "",
      adminName: `${req.centerName} admini`,
      adminLogin: makeLoginSlug(req.centerName),
      adminPassword: "",
    });
    setMsg({ t: "", err: false });
  };

  const submitApprove = async (e: FormEvent) => {
    e.preventDefault();
    if (!approveReq) return;
    setBusy(true);
    try {
      await api("/super/centers", {
        method: "POST",
        body: {
          name: approveForm.name,
          phone: approveForm.phone,
          city: approveForm.city,
          planId: approveForm.planId || undefined,
          adminName: approveForm.adminName,
          adminLogin: approveForm.adminLogin,
          adminPassword: approveForm.adminPassword,
        },
      });
      await api(`/super/trial-requests/${approveReq._id}`, {
        method: "PUT",
        body: { status: "approved" },
      });
      setApproveReq(null);
      setMsg({ t: `«${approveForm.name}» markazi ochildi va ariza tasdiqlandi`, err: false });
      await load();
    } catch (e2) {
      setMsg({ t: e2 instanceof Error ? e2.message : "Xatolik", err: true });
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ value: string; label: string }> = [
    { value: "", label: "Barchasi" },
    { value: "new", label: "Yangi" },
    { value: "contacted", label: "Bog'lanildi" },
    { value: "approved", label: "Tasdiqlandi" },
    { value: "rejected", label: "Rad etildi" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">Kelgan arizalar</h1>
        <p className="mt-1 text-sm text-slate-500">
          Asosiy sahifadagi «O'quv markazingizni ulash» shaklidan kelgan barcha so'rovlar
        </p>
      </div>

      {msg.t && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-lg border px-4 py-3 text-sm ${
            msg.err
              ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
              : "border-emerald-200 bg-emerald-50 font-medium text-emerald-800"
          }`}
        >
          {msg.t}
        </motion.div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setStatusFilter(t.value)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === t.value
                  ? "bg-[#0a1330] text-white"
                  : "text-slate-600 hover:text-[#0a1330]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Markaz, telefon yoki shahar…"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Yuklanmoqda…</div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center">
            <Inbox className="mx-auto h-9 w-9 text-slate-300" />
            <div className="mt-2.5 text-sm font-medium text-slate-600">Hozircha kelgan arizalar yo'q</div>
            <div className="mt-1 text-xs text-slate-400">
              Asosiy sahifadan yangi so'rov yuborilganda shu yerda ko'rinadi
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Sana</th>
                  <th className="px-5 py-3.5">O'quv markaz</th>
                  <th className="px-5 py-3.5">Telefon</th>
                  <th className="px-5 py-3.5">Shahar</th>
                  <th className="px-5 py-3.5">Holat</th>
                  <th className="px-5 py-3.5 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r) => {
                  const st = REQUEST_STATUS[r.status] || REQUEST_STATUS.new;
                  return (
                    <tr key={r._id} className="transition-colors hover:bg-slate-50/80">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {fmtDateTime(r.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#0a1330]">{r.centerName}</td>
                      <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap">
                        <a
                          href={`tel:${r.phone}`}
                          className="inline-flex items-center gap-1.5 text-[#0a1330] hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {r.phone}
                        </a>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{r.city || "—"}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {r.status === "new" && (
                            <button
                              type="button"
                              onClick={() => setStatus(r._id, "contacted")}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Bog'lanildi
                            </button>
                          )}
                          {r.status !== "approved" && (
                            <button
                              type="button"
                              onClick={() => openApprove(r)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#142352] whitespace-nowrap"
                            >
                              <Building2 className="h-3.5 w-3.5" />
                              Markaz ochish
                            </button>
                          )}
                          {(r.status === "new" || r.status === "contacted") && (
                            <button
                              type="button"
                              onClick={() => setStatus(r._id, "rejected")}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 whitespace-nowrap"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Rad etish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => remove(r._id)}
                            title="O'chirish"
                            className="inline-flex items-center rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 transition-colors hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {approveReq && (
        <Modal
          title="Ariza asosida markaz ochish"
          subtitle={`${approveReq.centerName} · ${approveReq.phone}`}
          onClose={() => setApproveReq(null)}
        >
          <form onSubmit={submitApprove} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">O'quv markaz nomi</span>
              <input
                required
                value={approveForm.name}
                onChange={(e) => setApproveForm((s) => ({ ...s, name: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Telefon</span>
                <input
                  value={approveForm.phone}
                  onChange={(e) => setApproveForm((s) => ({ ...s, phone: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Shahar</span>
                <input
                  value={approveForm.city}
                  onChange={(e) => setApproveForm((s) => ({ ...s, city: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Tarif</span>
              <select
                value={approveForm.planId}
                onChange={(e) => setApproveForm((s) => ({ ...s, planId: e.target.value }))}
                className={INPUT_CLASS}
              >
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({som(p.price)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Admin ismi</span>
              <input
                value={approveForm.adminName}
                onChange={(e) => setApproveForm((s) => ({ ...s, adminName: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Admin logini</span>
              <input
                required
                value={approveForm.adminLogin}
                onChange={(e) => setApproveForm((s) => ({ ...s, adminLogin: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">
                Admin paroli (kamida 8 belgi)
              </span>
              <PasswordInput
                required
                minLength={8}
                value={approveForm.adminPassword}
                onChange={(e) => setApproveForm((s) => ({ ...s, adminPassword: e.target.value }))}
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApproveReq(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] disabled:opacity-60"
              >
                {busy ? "Ochilmoqda…" : "Markazni ochish"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

