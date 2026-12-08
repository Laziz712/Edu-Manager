import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { cfg } from "../config.js";
import { Plan, Center, User, Student, Group, Payment, Attendance, PlatformPayment, AuditLog, Setting } from "../models.js";
import { auth, superOnly, httpErr } from "../middleware.js";
import { pick, esc, audit } from "../utils.js";

const r = Router();
r.use(auth, superOnly);
const DAY = 86400000;

r.get("/stats", async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [byStatus, students, users, active, newCenters, expiring, revenue] = await Promise.all([
    Center.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Student.countDocuments(),
    User.countDocuments({ role: { $ne: "superadmin" } }),
    Center.find({ status: "active" }).populate("plan", "price").lean(),
    Center.countDocuments({ createdAt: { $gte: monthStart } }),
    Center.find({
      status: { $ne: "blocked" },
      $or: [{ subscriptionEndsAt: { $lte: new Date(+now + 7 * DAY) } }, { status: "trial", trialEndsAt: { $lte: new Date(+now + 7 * DAY) } }],
    }).select("name status trialEndsAt subscriptionEndsAt phone").sort("subscriptionEndsAt").limit(20).lean(),
    PlatformPayment.aggregate([
      { $match: { paidAt: { $gte: new Date(now.getFullYear(), now.getMonth() - 5, 1) } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, sum: { $sum: "$amount" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const counts = Object.fromEntries(byStatus.map((x) => [x._id, x.n]));
  res.json({
    centers: { trial: counts.trial || 0, active: counts.active || 0, blocked: counts.blocked || 0 },
    students, users, newCenters,
    mrr: active.reduce((s, c) => s + (c.plan?.price || 0), 0),
    expiring, revenue,
  });
});

/* ---------- Markazlar ---------- */
r.get("/centers", async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.q) f.$or = ["name", "ownerName", "phone", "city"].map((k) => ({ [k]: new RegExp(esc(req.query.q), "i") }));
  const [items, counts] = await Promise.all([
    Center.find(f).populate("plan", "name price").sort("-createdAt").limit(200).lean(),
    Student.aggregate([{ $group: { _id: "$centerId", n: { $sum: 1 } } }]),
  ]);
  const m = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({ items: items.map((c) => ({ ...c, studentCount: m.get(String(c._id)) || 0 })), total: items.length });
});

r.get("/centers/:id", async (req, res) => {
  const c = await Center.findById(req.params.id).populate("plan").lean();
  if (!c) throw httpErr(404, "Markaz topilmadi");
  const [owners, students, groups, teachers, payments, history, lastLogin] = await Promise.all([
    User.find({ centerId: c._id, role: "admin" }).select("name login phone lastLoginAt active").lean(),
    Student.countDocuments({ centerId: c._id }),
    Group.countDocuments({ centerId: c._id }),
    User.countDocuments({ centerId: c._id, role: "teacher" }),
    PlatformPayment.find({ centerId: c._id }).sort("-paidAt").limit(50).lean(),
    AuditLog.find({ centerId: c._id }).populate("userId", "name").sort("-createdAt").limit(50).lean(),
    User.findOne({ centerId: c._id }).sort("-lastLoginAt").select("lastLoginAt").lean(),
  ]);
  res.json({ center: c, owners, counts: { students, groups, teachers }, payments, history, lastLoginAt: lastLogin?.lastLoginAt });
});

r.post("/centers", async (req, res) => {
  const b = req.body;
  if (!b.name || !b.adminLogin || !b.adminPassword) throw httpErr(400, "Nom, admin login va parol kerak");
  if (b.adminPassword.length < 8) throw httpErr(400, "Parol kamida 8 belgi bo'lsin");
  const setting = await Setting.findOne({ key: "trialDays" }).lean();
  const days = Number(setting?.value) || 14;
  const c = await Center.create({
    ...pick(b, ["name", "ownerName", "phone", "address", "city"]),
    plan: b.planId || undefined, status: "trial", trialEndsAt: new Date(Date.now() + days * DAY),
  });
  try {
    await User.create({
      name: b.adminName || b.ownerName || b.name, login: b.adminLogin, phone: b.phone,
      role: "admin", centerId: c._id, passwordHash: await bcrypt.hash(b.adminPassword, 12),
    });
  } catch (e) { await Center.deleteOne({ _id: c._id }); throw e; }
  audit(req, "create", "center", c._id);
  res.status(201).json(c);
});

r.put("/centers/:id", async (req, res) => {
  const d = pick(req.body, ["name", "ownerName", "phone", "address", "city"]);
  if (req.body.planId) d.plan = req.body.planId;
  const c = await Center.findByIdAndUpdate(req.params.id, d, { new: true, runValidators: true });
  if (!c) throw httpErr(404, "Topilmadi");
  audit({ ...req, centerId: c._id }, "update", "center", c._id, d);
  res.json(c);
});

r.post("/centers/:id/block", async (req, res) => {
  const c = await Center.findByIdAndUpdate(req.params.id, { status: "blocked", blockReason: req.body.reason }, { new: true });
  if (!c) throw httpErr(404, "Topilmadi");
  audit({ ...req, centerId: c._id }, "block", "center", c._id, { reason: req.body.reason });
  res.json(c);
});

r.post("/centers/:id/unblock", async (req, res) => {
  const c = await Center.findByIdAndUpdate(req.params.id, { status: "active", $unset: { blockReason: 1 } }, { new: true });
  if (!c) throw httpErr(404, "Topilmadi");
  audit({ ...req, centerId: c._id }, "unblock", "center", c._id);
  res.json(c);
});

r.delete("/centers/:id", async (req, res) => {
  const id = req.params.id;
  const c = await Center.findById(id);
  if (!c) throw httpErr(404, "Topilmadi");
  await Promise.all([Student, Group, Payment, Attendance, User].map((M) => M.deleteMany({ centerId: id })));
  await Center.deleteOne({ _id: id });
  audit(req, "delete", "center", id, { name: c.name });
  res.json({ ok: true });
});

r.post("/centers/:id/impersonate", async (req, res) => {
  const c = await Center.findById(req.params.id).lean();
  if (!c) throw httpErr(404, "Topilmadi");
  audit({ ...req, centerId: c._id }, "impersonate", "center", c._id);
  res.json({ accessToken: jwt.sign({ sub: req.user._id, imp: c._id }, cfg.jwt, { expiresIn: "1h" }) });
});

/* ---------- Tariflar ---------- */
r.get("/plans", async (req, res) => {
  const items = await Plan.find().sort("price").lean();
  res.json({ items, total: items.length });
});
const planFields = ["name", "price", "maxStudents", "faceId", "active"];
r.post("/plans", async (req, res) => { const p = await Plan.create(pick(req.body, planFields)); audit(req, "create", "plan", p._id); res.status(201).json(p); });
r.put("/plans/:id", async (req, res) => {
  const p = await Plan.findByIdAndUpdate(req.params.id, pick(req.body, planFields), { new: true, runValidators: true });
  if (!p) throw httpErr(404, "Topilmadi");
  res.json(p);
});
r.delete("/plans/:id", async (req, res) => {
  if (await Center.exists({ plan: req.params.id })) throw httpErr(400, "Bu tarifdan foydalanayotgan markazlar bor");
  await Plan.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

/* ---------- Markazlarning platformaga to'lovlari ---------- */
r.get("/platform-payments", async (req, res) => {
  const f = req.query.centerId ? { centerId: req.query.centerId } : {};
  const items = await PlatformPayment.find(f).populate("centerId", "name").populate("planId", "name").sort("-paidAt").limit(200).lean();
  res.json({ items, total: items.length });
});

r.post("/platform-payments", async (req, res) => {
  const { centerId, planId, amount, months = 1, method, note } = req.body;
  const c = await Center.findById(centerId);
  if (!c) throw httpErr(404, "Markaz topilmadi");
  const m = Math.max(1, Math.min(24, Number(months) || 1));
  const base = c.subscriptionEndsAt && c.subscriptionEndsAt > new Date() ? c.subscriptionEndsAt : new Date();
  const periodEnd = new Date(+base + m * 30 * DAY);
  const p = await PlatformPayment.create({ centerId, planId: planId || c.plan, amount: Number(amount), months: m, method, note, periodEnd, createdBy: req.user._id });
  c.subscriptionEndsAt = periodEnd;
  c.status = "active";
  if (planId) c.plan = planId;
  await c.save();
  audit({ ...req, centerId: c._id }, "platform_payment", "center", c._id, { amount, months: m });
  res.status(201).json(p);
});

/* ---------- Foydalanuvchilar, tarix, sozlamalar ---------- */
r.get("/users", async (req, res) => {
  const f = { role: { $ne: "superadmin" } };
  if (req.query.role) f.role = req.query.role;
  if (req.query.centerId) f.centerId = req.query.centerId;
  if (req.query.q) f.$or = ["name", "login", "phone"].map((k) => ({ [k]: new RegExp(esc(req.query.q), "i") }));
  const items = await User.find(f).populate("centerId", "name").sort("-createdAt").limit(200).lean();
  res.json({ items, total: items.length });
});

r.put("/users/:id", async (req, res) => {
  const d = pick(req.body, ["active"]);
  if (req.body.password) {
    if (req.body.password.length < 8) throw httpErr(400, "Parol kamida 8 belgi bo'lsin");
    d.passwordHash = await bcrypt.hash(req.body.password, 12);
    d.$unset = { refreshHash: 1 };
  }
  const u = await User.findOneAndUpdate({ _id: req.params.id, role: { $ne: "superadmin" } }, d, { new: true });
  if (!u) throw httpErr(404, "Topilmadi");
  audit({ ...req, centerId: u.centerId }, "update", "user", u._id);
  res.json({ ok: true });
});

r.get("/audit", async (req, res) => {
  const f = req.query.centerId ? { centerId: req.query.centerId } : {};
  const items = await AuditLog.find(f).populate("userId", "name role").populate("centerId", "name").sort("-createdAt").limit(200).lean();
  res.json({ items, total: items.length });
});

r.get("/settings", async (req, res) => {
  const all = await Setting.find().lean();
  res.json(Object.fromEntries(all.map((s) => [s.key, s.value])));
});

const ALLOWED = ["platformName", "supportPhone", "supportTelegram", "trialDays"];
r.put("/settings", async (req, res) => {
  for (const k of ALLOWED) if (req.body[k] !== undefined)
    await Setting.updateOne({ key: k }, { value: req.body[k] }, { upsert: true });
  audit(req, "update", "global_settings", undefined);
  res.json({ ok: true });
});

export default r;
