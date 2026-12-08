import { Router } from "express";
import { allow, httpErr } from "./middleware.js";
import { pick, esc, audit } from "./utils.js";

// Har bir markazga (centerId) bog'langan oddiy CRUD yaratadi.
export function crud(Model, o) {
  const { name, fields, search = [], filters = [], populate, sort = "-createdAt", read, write, scope, check } = o;
  const r = Router();

  r.get("/", allow(...read), async (req, res) => {
    const { q, page = 1, limit = 50 } = req.query;
    const f = { centerId: req.centerId, ...(scope ? await scope(req) : {}) };
    for (const k of filters) if (req.query[k] !== undefined && req.query[k] !== "") f[k] = req.query[k];
    if (q && search.length) f.$or = search.map((k) => ({ [k]: new RegExp(esc(q), "i") }));
    const lim = Math.min(+limit || 50, 200);
    const skip = (Math.max(+page || 1, 1) - 1) * lim;
    const [items, total] = await Promise.all([
      Model.find(f).populate(populate || []).sort(sort).skip(skip).limit(lim).lean(),
      Model.countDocuments(f),
    ]);
    res.json({ items, total });
  });

  r.post("/", allow(...write), async (req, res) => {
    const data = pick(req.body, fields);
    if (check) await check(req, data, true);
    const doc = await Model.create({ ...data, centerId: req.centerId, createdBy: req.user._id });
    audit(req, "create", name, doc._id);
    res.status(201).json(doc);
  });

  r.put("/:id", allow(...write), async (req, res) => {
    const data = pick(req.body, fields);
    if (check) await check(req, data, false);
    const doc = await Model.findOneAndUpdate({ _id: req.params.id, centerId: req.centerId }, data, { new: true, runValidators: true });
    if (!doc) throw httpErr(404, "Topilmadi");
    audit(req, "update", name, doc._id);
    res.json(doc);
  });

  r.delete("/:id", allow(...(o.remove || write)), async (req, res) => {
    const doc = await Model.findOneAndDelete({ _id: req.params.id, centerId: req.centerId });
    if (!doc) throw httpErr(404, "Topilmadi");
    audit(req, "delete", name, doc._id);
    res.json({ ok: true });
  });

  return r;
}
