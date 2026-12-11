import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Crown,
  Medal,
  Plus,
  Search,
  Trash2,
  Trophy,
} from "lucide-react";
import { motion } from "motion/react";
import { ConfirmModal, Modal } from "../components/Modal";
import { api } from "../lib/api";
import type {
  Group,
  RatingOverview,
  Student,
  StudentRatingRow,
  StudentScoreItem,
} from "../types/edumanager";

const EASE = [0.22, 1, 0.36, 1] as const;

const TIER_STYLES: Record<StudentRatingRow["tier"], string> = {
  "A'lochi": "border-emerald-200 bg-emerald-50 text-emerald-800",
  Faol: "border-sky-200 bg-sky-50 text-sky-800",
  "O'rta": "border-amber-200 bg-amber-50 text-amber-800",
  "E'tibor kerak": "border-rose-200 bg-rose-50 text-rose-800",
};

export default function Rating() {
  const [data, setData] = useState<RatingOverview | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [groupFilter, setGroupFilter] = useState("");
  const [sortBy, setSortBy] = useState<"rating" | "score" | "attendance">("rating");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ t: string; err: boolean }>({ t: "", err: false });

  // Single score modal
  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [scoreForm, setScoreForm] = useState({
    studentId: "",
    groupId: "",
    title: "",
    score: "90",
    maxScore: "100",
    date: new Date().toLocaleDateString("en-CA"),
    note: "",
  });
  const [savingScore, setSavingScore] = useState(false);

  // Bulk group grading modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkGroupId, setBulkGroupId] = useState("");
  const [bulkTitle, setBulkTitle] = useState("");
  const [bulkMaxScore, setBulkMaxScore] = useState("100");
  const [bulkDate, setBulkDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [bulkInputs, setBulkInputs] = useState<Record<string, { score: string; note: string }>>({});
  const [savingBulk, setSavingBulk] = useState(false);

  // Detail modal
  const [detailStudent, setDetailStudent] = useState<StudentRatingRow | null>(null);
  const [deleteScoreTarget, setDeleteScoreTarget] = useState<StudentScoreItem | null>(null);
  const [deletingScore, setDeletingScore] = useState(false);

  const loadAux = useCallback(async () => {
    try {
      const [gRes, sRes] = await Promise.all([
        api<{ items: Group[] }>("/groups?status=active"),
        api<{ items: Student[] }>("/students?status=active"),
      ]);
      setGroups(gRes.items);
      setStudents(sRes.items);
      setBulkGroupId((prev) => prev || gRes.items[0]?._id || "");
    } catch {
      // Auxiliary data errors surfaced via main load if needed
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (groupFilter) qs.set("groupId", groupFilter);
      if (search.trim()) qs.set("q", search.trim());
      if (sortBy) qs.set("sort", sortBy);
      const res = await api<RatingOverview>(`/rating?${qs.toString()}`);
      setData(res);
      setDetailStudent((prev) =>
        prev ? res.items.find((x) => x.studentId === prev.studentId) || null : null
      );
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Yuklashda xatolik", err: true });
    } finally {
      setLoading(false);
    }
  }, [groupFilter, search, sortBy]);

  useEffect(() => {
    loadAux();
  }, [loadAux]);

  useEffect(() => {
    load();
  }, [load]);

  const openSingleScore = (studentId?: string) => {
    setScoreForm({
      studentId: studentId || students[0]?._id || "",
      groupId: groupFilter || "",
      title: "",
      score: "90",
      maxScore: "100",
      date: new Date().toLocaleDateString("en-CA"),
      note: "",
    });
    setScoreModalOpen(true);
  };

  const openBulkGrading = () => {
    const gid = groupFilter || bulkGroupId || groups[0]?._id || "";
    setBulkGroupId(gid);
    const grp = groups.find((g) => g._id === gid);
    const initial: Record<string, { score: string; note: string }> = {};
    if (grp) {
      for (const sid of grp.students) {
        initial[sid] = { score: "", note: "" };
      }
    }
    setBulkInputs(initial);
    setBulkTitle("");
    setBulkOpen(true);
  };

  const handleBulkGroupChange = (gid: string) => {
    setBulkGroupId(gid);
    const grp = groups.find((g) => g._id === gid);
    const next: Record<string, { score: string; note: string }> = {};
    if (grp) {
      for (const sid of grp.students) {
        next[sid] = { score: "", note: "" };
      }
    }
    setBulkInputs(next);
  };

  const submitSingleScore = async (e: FormEvent) => {
    e.preventDefault();
    setSavingScore(true);
    setMsg({ t: "", err: false });
    try {
      await api("/rating/scores", {
        method: "POST",
        body: {
          studentId: scoreForm.studentId,
          groupId: scoreForm.groupId || undefined,
          title: scoreForm.title,
          score: Number(scoreForm.score),
          maxScore: Number(scoreForm.maxScore) || 100,
          date: scoreForm.date,
          note: scoreForm.note || undefined,
        },
      });
      setScoreModalOpen(false);
      setMsg({ t: "O'quvchi bali saqlandi", err: false });
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Saqlashda xatolik", err: true });
    } finally {
      setSavingScore(false);
    }
  };

  const submitBulkGrading = async (e: FormEvent) => {
    e.preventDefault();
    if (!bulkGroupId) return;
    const entries = Object.entries(bulkInputs)
      .filter(([, v]) => v.score.trim() !== "")
      .map(([studentId, v]) => ({
        studentId,
        score: Number(v.score),
        note: v.note.trim() || undefined,
      }));
    if (entries.length === 0) {
      setMsg({ t: "Kamida bitta o'quvchiga ball kiriting", err: true });
      return;
    }
    setSavingBulk(true);
    setMsg({ t: "", err: false });
    try {
      const res = await api<{ saved: number }>("/rating/scores/bulk", {
        method: "POST",
        body: {
          groupId: bulkGroupId,
          title: bulkTitle,
          maxScore: Number(bulkMaxScore) || 100,
          date: bulkDate,
          items: entries,
        },
      });
      setBulkOpen(false);
      setMsg({ t: `${res.saved} ta o'quvchining bahosi saqlandi`, err: false });
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "Saqlashda xatolik", err: true });
    } finally {
      setSavingBulk(false);
    }
  };

  const confirmDeleteScore = async () => {
    if (!deleteScoreTarget) return;
    setDeletingScore(true);
    try {
      await api(`/rating/scores/${deleteScoreTarget._id}`, { method: "DELETE" });
      setDeleteScoreTarget(null);
      load();
    } catch (e) {
      setMsg({ t: e instanceof Error ? e.message : "O'chirishda xatolik", err: true });
    } finally {
      setDeletingScore(false);
    }
  };

  const items = data?.items || [];
  const top3 = items.slice(0, 3);
  const selectedBulkGroup = groups.find((g) => g._id === bulkGroupId);
  const bulkStudents = selectedBulkGroup
    ? students.filter((s) => selectedBulkGroup.students.includes(s._id))
    : [];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0a1330]">
            O'quvchilar reytingi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            O'zlashtirish baholari (60%) va dars davomat faolligi (40%) asosida umumiy jadval
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openBulkGrading}
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0a1330] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <ClipboardList className="h-4 w-4" />
            Guruhni baholash
          </button>
          <button
            type="button"
            onClick={() => openSingleScore()}
            className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-lg hover:shadow-[#0a1330]/20 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Ball qo'shish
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

      {/* Summary KPIs */}
      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Reytingdagi o'quvchilar",
              value: String(data.summary.totalStudents),
              sub: data.summary.topStudentName ? `Yetakchi: ${data.summary.topStudentName}` : "Faol o'quvchilar",
              dark: true,
            },
            {
              label: "O'rtacha reyting",
              value: `${data.summary.avgRating}%`,
              sub: "O'zlashtirish + faollik",
              dark: false,
            },
            {
              label: "O'rtacha o'zlashtirish",
              value: `${data.summary.avgScore}%`,
              sub: "Test va nazorat ishlari",
              dark: false,
            },
            {
              label: "O'rtacha davomat",
              value: `${data.summary.avgAttendance}%`,
              sub: "Darslarda qatnashish ko'rsatkichi",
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
              <div className={`mt-1 truncate text-xs ${card.dark ? "text-slate-300" : "text-slate-500"}`}>
                {card.sub}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {top3.map((row, idx) => {
            const isFirst = idx === 0;
            return (
              <motion.button
                key={row.studentId}
                type="button"
                onClick={() => setDetailStudent(row)}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: idx * 0.07, ease: EASE }}
                className={`group text-left rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${
                  isFirst
                    ? "border-[#0a1330] bg-[#0a1330] text-white shadow-md shadow-[#0a1330]/20"
                    : "border-slate-200 bg-white text-[#0a1330]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl font-mono text-sm font-bold ${
                        isFirst
                          ? "bg-white text-[#0a1330]"
                          : idx === 1
                          ? "bg-slate-100 text-[#0a1330]"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {isFirst ? (
                        <Crown className="h-5 w-5" />
                      ) : idx === 1 ? (
                        <Medal className="h-5 w-5" />
                      ) : (
                        <Award className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <div
                        className={`text-[11px] font-semibold uppercase tracking-wider ${
                          isFirst ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        {row.rank}-o'rin
                      </div>
                      <div className="text-base font-bold leading-snug">{row.fullName}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-sm font-bold ${
                      isFirst ? "bg-white/15 text-white" : "bg-slate-100 text-[#0a1330]"
                    }`}
                  >
                    {row.rating}%
                  </span>
                </div>

                <div
                  className={`mt-4 grid grid-cols-2 gap-2 rounded-xl p-3 text-xs ${
                    isFirst ? "bg-white/10" : "bg-slate-50"
                  }`}
                >
                  <div>
                    <div className={isFirst ? "text-slate-300" : "text-slate-500"}>
                      O'zlashtirish
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold">
                      {row.scoresCount > 0 ? `${row.avgScore}%` : "—"}
                    </div>
                  </div>
                  <div>
                    <div className={isFirst ? "text-slate-300" : "text-slate-500"}>Davomat</div>
                    <div className="mt-0.5 font-mono text-sm font-bold">
                      {row.totalSessions > 0 ? `${row.attendancePercent}%` : "—"}
                    </div>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Filter bar + Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            >
              <option value="">Barcha guruhlar</option>
              {groups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.name}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5">
              {[
                ["rating", "Umumiy reyting"],
                ["score", "O'zlashtirish"],
                ["attendance", "Davomat"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSortBy(id as "rating" | "score" | "attendance")}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    sortBy === id
                      ? "bg-[#0a1330] text-white"
                      : "text-slate-600 hover:text-[#0a1330]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="O'quvchi ismini qidirish..."
              className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-3.5 text-xs text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Yuklanmoqda…</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-[#0a1330]">O'quvchilar topilmadi</p>
            <p className="mt-1 text-xs text-slate-500">
              Filtrlarni o'zgartiring yoki yangi o'quvchi va baholar qo'shing
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 w-20">O'rin</th>
                  <th className="px-4 py-3">O'quvchi</th>
                  <th className="px-4 py-3">O'zlashtirish (60%)</th>
                  <th className="px-4 py-3">Faollik / Davomat (40%)</th>
                  <th className="px-4 py-3">Reyting</th>
                  <th className="px-4 py-3">Daraja</th>
                  <th className="px-5 py-3 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <tr key={row.studentId} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                          row.rank === 1
                            ? "bg-[#0a1330] text-white"
                            : row.rank === 2
                            ? "bg-slate-200 text-[#0a1330]"
                            : row.rank === 3
                            ? "bg-amber-100 text-amber-900"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => setDetailStudent(row)}
                        className="text-left font-semibold text-[#0a1330] hover:underline"
                      >
                        {row.fullName}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {row.groupNames.length ? row.groupNames.join(", ") : "Guruh biriktirilmagan"}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0a1330] w-10">
                          {row.scoresCount > 0 ? `${row.avgScore}%` : "—"}
                        </span>
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#0a1330]"
                            style={{ width: `${row.scoresCount > 0 ? row.avgScore : 0}%` }}
                          />
                        </div>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {row.scoresCount} ta baho
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0a1330] w-10">
                          {row.totalSessions > 0 ? `${row.attendancePercent}%` : "—"}
                        </span>
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{
                              width: `${row.totalSessions > 0 ? row.attendancePercent : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {row.presentCount} keldi · {row.lateCount} kech · {row.absentCount} yo'q
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-base font-bold text-[#0a1330]">
                        {row.rating}%
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          TIER_STYLES[row.tier]
                        }`}
                      >
                        {row.tier}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSingleScore(row.studentId)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0a1330] transition-colors hover:bg-slate-100 whitespace-nowrap"
                        >
                          + Ball
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailStudent(row)}
                          className="rounded-lg bg-[#0a1330] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
                        >
                          Tarix
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Single Score Modal */}
      {scoreModalOpen && (
        <Modal
          title="O'quvchiga ball qo'shish"
          subtitle="Test, nazorat ishi yoki darsdagi faollik bahosi"
          onClose={() => setScoreModalOpen(false)}
        >
          <form onSubmit={submitSingleScore} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">O'quvchi</label>
              <select
                required
                value={scoreForm.studentId}
                onChange={(e) => setScoreForm((f) => ({ ...f, studentId: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              >
                <option value="">— tanlang —</option>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                  Guruh (ixtiyoriy)
                </label>
                <select
                  value={scoreForm.groupId}
                  onChange={(e) => setScoreForm((f) => ({ ...f, groupId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                >
                  <option value="">— umumiy —</option>
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">Sana</label>
                <input
                  type="date"
                  required
                  value={scoreForm.date}
                  onChange={(e) => setScoreForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                Baholash mavzusi / imtihon nomi
              </label>
              <input
                type="text"
                required
                value={scoreForm.title}
                onChange={(e) => setScoreForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Masalan: Unit 5 Nazorat ishi"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">Olgan balli</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={Number(scoreForm.maxScore) || 100}
                  value={scoreForm.score}
                  onChange={(e) => setScoreForm((f) => ({ ...f, score: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                  Maksimal ball
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={scoreForm.maxScore}
                  onChange={(e) => setScoreForm((f) => ({ ...f, maxScore: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                Izoh (ixtiyoriy)
              </label>
              <input
                type="text"
                value={scoreForm.note}
                onChange={(e) => setScoreForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="Qisqacha fikr..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setScoreModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={savingScore}
                className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {savingScore ? "Saqlanmoqda…" : "Saqlash"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Bulk Group Grading Modal */}
      {bulkOpen && (
        <Modal
          wide
          title="Guruhni bir yo'la baholash"
          subtitle="Butun guruh uchun imtihon yoki test natijalarini tez kiritish"
          onClose={() => setBulkOpen(false)}
        >
          <form onSubmit={submitBulkGrading} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">Guruh</label>
                <select
                  required
                  value={bulkGroupId}
                  onChange={(e) => handleBulkGroupChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                >
                  <option value="">— tanlang —</option>
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">
                  Imtihon / Test nomi
                </label>
                <input
                  type="text"
                  required
                  value={bulkTitle}
                  onChange={(e) => setBulkTitle(e.target.value)}
                  placeholder="Masalan: Haftalik yakuniy test"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">Maks. ball</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={bulkMaxScore}
                    onChange={(e) => setBulkMaxScore(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0a1330]">Sana</label>
                  <input
                    type="date"
                    required
                    value={bulkDate}
                    onChange={(e) => setBulkDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 font-mono text-xs text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {bulkStudents.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Ushbu guruhda faol o'quvchilar yo'q
                </div>
              ) : (
                bulkStudents.map((st) => {
                  const val = bulkInputs[st._id] || { score: "", note: "" };
                  return (
                    <div
                      key={st._id}
                      className="grid grid-cols-1 gap-2 px-4 py-2.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-5 text-sm font-semibold text-[#0a1330]">
                        {st.fullName}
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="number"
                          min={0}
                          max={Number(bulkMaxScore) || 100}
                          placeholder={`Ball (0–${bulkMaxScore})`}
                          value={val.score}
                          onChange={(e) =>
                            setBulkInputs((prev) => ({
                              ...prev,
                              [st._id]: { ...val, score: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          placeholder="Izoh (ixtiyoriy)"
                          value={val.note}
                          onChange={(e) =>
                            setBulkInputs((prev) => ({
                              ...prev,
                              [st._id]: { ...val, note: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0a1330] focus:border-[#0a1330] focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={savingBulk}
                className="inline-flex items-center gap-2 rounded-full bg-[#0a1330] px-5 py-2 text-sm font-semibold text-white hover:bg-[#142352] disabled:opacity-60"
              >
                <BookOpenCheck className="h-4 w-4" />
                {savingBulk ? "Saqlanmoqda…" : "Barchasini saqlash"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Student Score History Modal */}
      {detailStudent && (
        <Modal
          title={detailStudent.fullName}
          subtitle={`${detailStudent.rank}-o'rin · ${detailStudent.tier} · Reyting: ${detailStudent.rating}%`}
          onClose={() => setDetailStudent(null)}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <div>
                <div className="text-[11px] text-slate-500">O'zlashtirish</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0a1330]">
                  {detailStudent.scoresCount > 0 ? `${detailStudent.avgScore}%` : "—"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Davomat</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0a1330]">
                  {detailStudent.totalSessions > 0 ? `${detailStudent.attendancePercent}%` : "—"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Umumiy</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0a1330]">
                  {detailStudent.rating}%
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0a1330]">
                Baholar tarixi ({detailStudent.recentScores.length})
              </h3>
              <button
                type="button"
                onClick={() => openSingleScore(detailStudent.studentId)}
                className="inline-flex items-center gap-1 rounded-full bg-[#0a1330] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142352]"
              >
                <Plus className="h-3.5 w-3.5" />
                Ball qo'shish
              </button>
            </div>

            {detailStudent.recentScores.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                Hali baholar kiritilmagan
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detailStudent.recentScores.map((sc) => (
                  <div
                    key={sc._id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0a1330] truncate">{sc.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {sc.date}
                        {sc.groupName ? ` · ${sc.groupName}` : ""}
                        {sc.note ? ` · ${sc.note}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-bold text-[#0a1330]">
                        {sc.score} / {sc.maxScore}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteScoreTarget(sc)}
                        title="O'chirish"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {deleteScoreTarget && (
        <ConfirmModal
          title="Bahoni o'chirish"
          message={`«${deleteScoreTarget.title}» (${deleteScoreTarget.score}/${deleteScoreTarget.maxScore}) bahosini o'chirmoqchimisiz?`}
          confirmLabel="O'chirish"
          busy={deletingScore}
          onConfirm={confirmDeleteScore}
          onClose={() => setDeleteScoreTarget(null)}
        />
      )}
    </div>
  );
}
