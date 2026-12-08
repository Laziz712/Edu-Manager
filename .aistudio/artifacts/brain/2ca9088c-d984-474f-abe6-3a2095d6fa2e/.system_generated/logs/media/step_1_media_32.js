import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { cfg } from "../config.js";
import { User, Center } from "../models.js";
import { auth, httpErr } from "../middleware.js";
import { sha, audit } from "../utils.js";

const r = Router();
const access = (u) => jwt.sign({ sub: u._id }, cfg.jwt, { expiresIn: "15m" });
const refresh = (u) => jwt.sign({ sub: u._id }, cfg.jwtRefresh, { expiresIn: "7d" });

r.post("/login", async (req, res) => {
  const login = String(req.body.login || "").toLowerCase().trim();
  const password = String(req.body.password || "");
  const u = await User.findOne({ login }).select("+passwordHash");
  if (!u || !u.active) throw httpErr(401, "Login yoki parol noto'g'ri");
  if (u.lockUntil && u.lockUntil > new Date()) throw httpErr(429, "Juda ko'p urinish. 15 daqiqadan keyin qayta urining");

  if (!(await bcrypt.compare(password, u.passwordHash))) {
    u.failed += 1;
    if (u.failed >= 5) { u.lockUntil = new Date(Date.now() + 15 * 60 * 1000); u.failed = 0; }
    await u.save();
    throw httpErr(401, "Login yoki parol noto'g'ri");
  }
  if (u.centerId) {
    const c = await Center.findById(u.centerId).lean();
    if (c?.status === "blocked") throw httpErr(403, "Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling");
  }
  const rt = refresh(u);
  u.failed = 0; u.lockUntil = undefined; u.lastLoginAt = new Date(); u.refreshHash = sha(rt);
  await u.save();
  req.user = u; req.centerId = u.centerId;
  audit(req, "login", "user", u._id);
  res.json({ accessToken: access(u), refreshToken: rt });
});

r.post("/refresh", async (req, res) => {
  let p;
  try { p = jwt.verify(String(req.body.refreshToken || ""), cfg.jwtRefresh); } catch { throw httpErr(401, "Sessiya tugagan"); }
  const u = await User.findById(p.sub).select("+refreshHash");
  if (!u || !u.active || u.refreshHash !== sha(req.body.refreshToken)) throw httpErr(401, "Sessiya tugagan");
  const rt = refresh(u);
  u.refreshHash = sha(rt);
  await u.save();
  res.json({ accessToken: access(u), refreshToken: rt });
});

r.post("/logout", auth, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $unset: { refreshHash: 1 } });
  res.json({ ok: true });
});

r.get("/me", auth, (req, res) => {
  const { _id, name, login, phone } = req.user;
  res.json({
    user: { _id, name, login, phone, role: req.role, realRole: req.user.role },
    impersonating: req.impersonating,
    center: req.center ? { _id: req.center._id, name: req.center.name, status: req.center.status } : null,
  });
});

r.post("/password", auth, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) throw httpErr(400, "Yangi parol kamida 8 belgi bo'lsin");
  const u = await User.findById(req.user._id).select("+passwordHash");
  if (!(await bcrypt.compare(String(oldPassword || ""), u.passwordHash))) throw httpErr(400, "Eski parol noto'g'ri");
  u.passwordHash = await bcrypt.hash(newPassword, 12);
  await u.save();
  res.json({ ok: true });
});

export default r;
