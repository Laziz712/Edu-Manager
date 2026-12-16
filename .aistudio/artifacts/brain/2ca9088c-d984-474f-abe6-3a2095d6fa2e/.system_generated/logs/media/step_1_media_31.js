import crypto from "crypto";
import { cfg } from "./config.js";
import { AuditLog } from "./models.js";

const key = Buffer.from(cfg.faceKey, "hex");

export const encrypt = (obj) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
};

export const decrypt = (s) => {
  const [iv, tag, enc] = s.split(".").map((x) => Buffer.from(x, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(enc), d.final()]).toString("utf8"));
};

export const pick = (o = {}, keys) =>
  Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
export const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const TZ = "Asia/Tashkent";
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
export const monthStr = () => today().slice(0, 7);
export const weekday = () => ["Ya", "Du", "Se", "Ch", "Pa", "Ju", "Sh"][new Date(today() + "T12:00:00").getDay()];

export const audit = (req, action, entity, entityId, meta) =>
  AuditLog.create({
    centerId: req.centerId || undefined,
    userId: req.user?._id,
    action, entity, entityId, meta,
    ip: req.ip,
  }).catch(() => {});
