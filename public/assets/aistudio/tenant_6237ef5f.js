import { Router } from "express";
import bcrypt from "bcryptjs";
import { Student, Group, Payment, Attendance, User, Plan } from "../models.js";
import { Center } from "../models.js";
import { auth, allow, needCenter, httpErr } from "../middleware.js";
import { crud } from "../crud.js";
import { pick, esc, audit, encrypt, decrypt, monthStr, today, weekday } from "../utils.js";

const r = Router();
r.use(auth, needCenter);

const STAFF = ["admin", "manager"];
const ALL = ["admin", "manager", "teacher"];

const faceAllowed = async (req) => {
  const plan = await Plan.findById(req.center.plan).lean();
  return !!(plan?.faceId && req.center.settings?.faceId?.enabled);
};

const ownGroup = async (req, groupId) => {
  const g = await Group.findOne({ _id: groupId, centerId: req.centerId }).lean();
  if (!g) throw httpErr(404, "Guruh topilmadi");
  if (req.role === "teacher" && String(g.teacherId) !== String(req.user._id)) throw httpErr(403, "Bu guruh sizniki emas");
  return g;
};

/* ---------- O'quvchilar ---------- */
r.post("/students/:id/face", allow(...STAFF), async (req, res) => {
  if (!(await faceAllowed(req))) throw httpErr(403, "Face ID tarifingizda yoqilmagan");
  const { descriptor, consent } = req.body;
  if (consent !== true) throw httpErr(400, "Ota-onaning roziligi kerak");
  if (!Array.isArray(descriptor) || descriptor.length !== 128 || descriptor.some((n) => typeof n !== "number" || !isFinite(n)))
    throw httpErr(400, "Yuz ma'lumoti noto'g'ri");
  const s = await Student.findOneAndUpdate(
    { _id: req.params.id, centerId: req.centerId },
    { faceDescriptor: encrypt(descriptor), faceConsent: true, hasFace: true }, { new: true });
  if (!s) throw httpErr(404, "O'quvchi topilmadi");
  audit(req, "face_enroll", "student", s._id);
  res.json({ ok: true });
});

r.delete("/students/:id/face", allow(...STAFF), async (req, res) => {
  await Student.updateOne({ _id: req.params.id, centerId: req.centerId },
    { $unset: { faceDescriptor: 1 }, faceConsent: false, hasFace: false });
  audit(req, "face_delete", "student", req.params.id);
  res.json({ ok: true });
});

r.use("/students", crud(Student, {
  name: "student",
  fields: ["fullName", "phone", "parentPhone", "birthDate", "status", "note"],
  search: ["fullName", "phone", "parentPhone"],
  filters: ["status"],
  read: ALL, write: STAFF,
  scope: async (req) => {
    if (req.role !== "teacher") return {};
    const gs = await Group.find({ centerId: req.centerId, teacherId: req.user._id }).select("students").lean();
    return { _id: { $in: gs.flatMap((g) => g.students) } };
  },
  check: async (req, d, create) => {
    if (!create) return;
    const plan = await Plan.findById(req.center.plan).lean();
    if (!plan) return;
    const n = await Student.countDocuments({ centerId: req.centerId, status: "active" });
    if (n >= plan.maxStudents) throw httpErr(402, `Tarif limiti tugadi (${plan.maxStudents} o'quvchi). Tarifni oshiring`);
  },
}));

/* ---------- Guruhlar ---------- */
r.use("/groups", crud(Group, {
  name: "group",
  fields: ["name", "course", "teacherId", "days", "time", "room", "monthlyPrice", "students", "status"],
  search: ["name", "course"],
  filters: ["status", "teacherId"],
  populate: [{ path: "teacherId", select: "name" }],
  read: ALL, write: STAFF,
  scope: (req) => (req.role === "teacher" ? { teacherId: req.user._id } : {}),
  check: async (req, d) => {
    if (d.teacherId) {
      const ok = await User.exists({ _id: d.teacherId, centerId: req.centerId, role: "teacher" });
      if (!ok) throw httpErr(400, "O'qituvchi topilmadi");
    }
    if (d.students?.length) {
      const n = await Student.countDocuments({ _id: { $in: d.students }, centerId: req.centerId });
      if (n !== new Set(d.students.map(String)).size) throw httpErr(400, "O'quvchilar ro'yxati noto'g'ri");
    }
  },
}));

/* ---------- Xodimlar (menejer, o'qituvchi) ---------- */
r.get("/staff", allow(...STAFF), async (req, res) => {
  const f = { centerId: req.centerId, role: { $in: ["manager", "teacher"] } };
  if (req.query.role) f.role = req.query.role;
  if (req.query.q) f.name = new RegExp(esc(req.query.q), "i");
  const items = await User.find(f).sort("name").lean();
  res.json({ items, total: items.length });
});

r.post("/staff", allow("admin"), async (req, res) => {
  const { password, ...rest } = req.body;
  const d = pick(rest, ["name", "login", "phone", "role"]);
  if (!["manager", "teacher"].includes(d.role)) throw httpErr(400, "Rol noto'g'ri");
  if (!password || password.length < 8) throw httpErr(400, "Parol kamida 8 belgi bo'lsin");
  const u = await User.create({ ...d, centerId: req.centerId, passwordHash: await bcrypt.hash(password, 12) });
  audit(req, "create", "staff", u._id);
  res.status(201).json({ _id: u._id });
});

r.put("/staff/:id", allow("admin"), async (req, res) => {
  const d = pick(req.body, ["name", "phone", "role", "active"]);
  if (d.role && !["manager", "teacher"].includes(d.role)) throw httpErr(400, "Rol noto'g'ri");
  if (req.body.password) {
    if (req.body.password.length < 8) throw httpErr(400, "Parol kamida 8 belgi bo'lsin");
    d.passwordHash = await bcrypt.hash(req.body.password, 12);
  }
  const u = await User.findOneAndUpdate(
    { _id: req.params.id, centerId: req.centerId, role: { $in: ["manager", "teacher"] } }, d, { new: true });
  if (!u) throw httpErr(404, "Topilmadi");
  audit(req, "update", "staff", u._id);
  res.json({ ok: true });
});

r.delete("/staff/:id", allow("admin"), async (req, res) => {
  const u = await User.findOneAndDelete({ _id: req.params.id, centerId: req.centerId, role: { $in: ["manager", "teacher"] } });
  if (!u) throw httpErr(404, "Topilmadi");
  audit(req, "delete", "staff", u._id);
  res.json({ ok: true });
});

/* ---------- To'lovlar ---------- */
async function calcDebtors(centerId, month) {
  const [groups, students, paid] = await Promise.all([
    Group.find({ centerId, status: "active" }).select("name monthlyPrice students").lean(),
    Student.find({ centerId, status: "active" }).select("fullName phone parentPhone").lean(),
    Payment.aggregate([
      { $match: { centerId, month } },
      { $group: { _id: { s: "$studentId", g: "$groupId" }, sum: { $sum: "$amount" } } },
    ]),
  ]);
  const sMap = new Map(students.map((s) => [String(s._id), s]));
  const pMap = new Map(paid.map((p) => [`${p._id.s}|${p._id.g}`, p.sum]));
  const out = [];
  for (const g of groups) for (const sid of g.students) {
    const s = sMap.get(String(sid));
    if (!s) continue;
    const owed = (g.monthlyPrice || 0) - (pMap.get(`${sid}|${g._id}`) || 0);
    if (owed > 0) out.push({ studentId: s._id, fullName: s.fullName, phone: s.phone, parentPhone: s.parentPhone, groupId: g._id, groupName: g.name, owed });
  }
  return out;
}

r.get("/payments/debtors", allow(...STAFF), async (req, res) => {
  const items = await calcDebtors(req.centerId, req.query.month || monthStr());
  res.json({ items, total: items.length });
});

r.use("/payments", crud(Payment, {
  name: "payment",
  fields: ["studentId", "groupId", "amount", "method", "month", "note"],
  filters: ["month", "studentId", "groupId", "method"],
  populate: [{ path: "studentId", select: "fullName" }, { path: "groupId", select: "name" }],
  read: STAFF, write: STAFF,
  check: async (req, d) => {
    d.month = d.month || monthStr();
    if (d.studentId && !(await Student.exists({ _id: d.studentId, centerId: req.centerId }))) throw httpErr(400, "O'quvchi topilmadi");
    if (d.groupId && !(await Group.exists({ _id: d.groupId, centerId: req.centerId }))) throw httpErr(400, "Guruh topilmadi");
  },
}));

/* ---------- Davomat ---------- */
r.get("/attendance", allow(...ALL), async (req, res) => {
  await ownGroup(req, req.query.groupId);
  const items = await Attendance.find({ centerId: req.centerId, groupId: req.query.groupId, date: req.query.date || today() }).lean();
  res.json({ items });
});

r.get("/attendance/faces", allow(...ALL), async (req, res) => {
  const g = await ownGroup(req, req.query.groupId);
  const faceEnabled = await faceAllowed(req);
  const students = await Student.find({ _id: { $in: g.students }, centerId: req.centerId, status: "active" })
    .select("fullName hasFace faceConsent +faceDescriptor").sort("fullName").lean();
  res.json({
    faceEnabled,
    settings: req.center.settings.faceId,
    students: students.map((s) => ({
      _id: s._id, fullName: s.fullName, hasFace: s.hasFace,
      descriptor: faceEnabled && s.faceConsent && s.faceDescriptor ? decrypt(s.faceDescriptor) : null,
    })),
  });
});

r.post("/attendance/bulk", allow(...ALL), async (req, res) => {
  const { groupId, date = today(), records } = req.body;
  const g = await ownGroup(req, groupId);
  if (!Array.isArray(records)) throw httpErr(400, "Ro'yxat noto'g'ri");
  const members = new Set(g.students.map(String));
  const ops = records
    .filter((x) => members.has(String(x.studentId)) && ["present", "late", "absent", "excused"].includes(x.status))
    .map((x) => ({
      updateOne: {
        filter: { groupId: g._id, studentId: x.studentId, date },
        update: { $set: { centerId: req.centerId, status: x.status, method: x.method === "face" ? "face" : "manual", markedBy: req.user._id } },
        upsert: true,
      },
    }));
  if (ops.length) await Attendance.bulkWrite(ops);
  audit(req, "attendance", "group", g._id, { date, count: ops.length });
  res.json({ saved: ops.length });
});

/* ---------- Bosh sahifa ---------- */
r.get("/dashboard", allow(...STAFF), async (req, res) => {
  const c = req.centerId, month = monthStr(), d = today();
  const monthStart = new Date(month + "-01T00:00:00+05:00");
  const [students, newStudents, revenue, debtors, groups, att] = await Promise.all([
    Student.countDocuments({ centerId: c, status: "active" }),
    Student.countDocuments({ centerId: c, createdAt: { $gte: monthStart } }),
    Payment.aggregate([{ $match: { centerId: c, month } }, { $group: { _id: null, sum: { $sum: "$amount" } } }]),
    calcDebtors(c, month),
    Group.find({ centerId: c, status: "active", days: weekday() }).populate("teacherId", "name").sort("time").lean(),
    Attendance.aggregate([{ $match: { centerId: c, date: d } }, { $group: { _id: { g: "$groupId", s: "$status" }, n: { $sum: 1 } } }]),
  ]);
  const per = {};
  let came = 0, marked = 0;
  for (const a of att) {
    const k = String(a._id.g);
    per[k] ||= { came: 0, marked: 0 };
    per[k].marked += a.n; marked += a.n;
    if (a._id.s === "present" || a._id.s === "late") { per[k].came += a.n; came += a.n; }
  }
  res.json({
    students, newStudents,
    revenue: revenue[0]?.sum || 0,
    debtorsCount: new Set(debtors.map((x) => String(x.studentId))).size,
    debtorsSum: debtors.reduce((s, x) => s + x.owed, 0),
    attendancePercent: marked ? Math.round((came / marked) * 100) : null,
    lessons: groups.map((g) => ({
      _id: g._id, name: g.name, time: g.time, room: g.room, teacher: g.teacherId?.name,
      total: g.students.length, came: per[String(g._id)]?.came ?? null,
    })),
    debtors: debtors.slice(0, 8),
  });
});

/* ---------- Markaz sozlamalari ---------- */
r.get("/settings", allow(...STAFF), async (req, res) => {
  const c = await Center.findById(req.centerId).populate("plan", "name price maxStudents faceId").lean();
  res.json(c);
});

r.put("/settings", allow("admin"), async (req, res) => {
  const d = pick(req.body, ["name", "phone", "address", "city"]);
  const f = req.body.settings?.faceId;
  if (f) {
    if (f.enabled !== undefined) d["settings.faceId.enabled"] = !!f.enabled;
    if (f.requireBlink !== undefined) d["settings.faceId.requireBlink"] = !!f.requireBlink;
    if (f.threshold !== undefined) {
      const t = Number(f.threshold);
      if (!(t >= 0.3 && t <= 0.8)) throw httpErr(400, "Aniqlik chegarasi 0.3 va 0.8 orasida bo'lsin");
      d["settings.faceId.threshold"] = t;
    }
  }
  const c = await Center.findByIdAndUpdate(req.centerId, d, { new: true, runValidators: true }).lean();
  audit(req, "update", "settings", req.centerId);
  res.json(c);
});

export default r;
