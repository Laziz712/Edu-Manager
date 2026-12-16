import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { cfg } from "./config.js";
import { User, Center } from "./models.js";

export const httpErr = (status, message) => Object.assign(new Error(message), { status });

export async function auth(req, res, next) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) throw httpErr(401, "Kirish talab qilinadi");
  let p;
  try { p = jwt.verify(h.slice(7), cfg.jwt); } catch { throw httpErr(401, "Token yaroqsiz"); }
  const user = await User.findById(p.sub).lean();
  if (!user || !user.active) throw httpErr(401, "Foydalanuvchi topilmadi");

  req.user = user;
  req.impersonating = !!p.imp;
  const cid = user.role === "superadmin" ? p.imp : user.centerId;
  req.centerId = cid ? new Types.ObjectId(String(cid)) : null;
  req.role = req.impersonating ? "admin" : user.role;

  if (req.centerId) {
    const c = await Center.findById(req.centerId).lean();
    if (!c) throw httpErr(403, "Markaz topilmadi");
    if (!req.impersonating) {
      if (c.status === "blocked") throw httpErr(403, "Markaz bloklangan. Qo'llab-quvvatlashga murojaat qiling");
      const ends = c.status === "trial" ? c.trialEndsAt : c.subscriptionEndsAt;
      if (ends && ends < new Date() && req.method !== "GET") throw httpErr(402, "Obuna muddati tugagan");
    }
    req.center = c;
  }
  next();
}

export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.role) ? next() : res.status(403).json({ message: "Ruxsat yo'q" });

export const needCenter = (req, res, next) =>
  req.centerId ? next() : res.status(400).json({ message: "Markaz tanlanmagan" });

export const superOnly = (req, res, next) =>
  req.user.role === "superadmin" && !req.impersonating
    ? next()
    : res.status(403).json({ message: "Faqat SuperAdmin uchun" });

export const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message;
  if (err.code === 11000) { status = 409; message = "Bunday ma'lumot allaqachon mavjud"; }
  else if (err.name === "ValidationError") { status = 400; message = Object.values(err.errors).map((e) => e.message).join(", "); }
  else if (err.name === "CastError") { status = 400; message = "Noto'g'ri qiymat"; }
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? "Serverda xatolik" : message });
};
