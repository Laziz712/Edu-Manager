import "express-async-errors";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { cfg } from "./config.js";
import { errorHandler } from "./middleware.js";
import authRoutes from "./routes/auth.js";
import superRoutes from "./routes/super.js";
import tenantRoutes from "./routes/tenant.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: cfg.origin }));
app.use(compression());
app.use(express.json({ limit: "200kb" }));
app.use(morgan("tiny"));

// NoSQL injection'dan himoya: "$" bilan boshlanadigan kalitlarni olib tashlaydi
const strip = (o) => {
  if (!o || typeof o !== "object") return;
  for (const k of Object.keys(o)) {
    if (k.startsWith("$") || k.includes(".")) delete o[k];
    else strip(o[k]);
  }
};
app.use((req, res, next) => { strip(req.body); strip(req.query); strip(req.params); next(); });

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));
app.use("/api", rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use("/api/auth", authRoutes);
app.use("/api/super", superRoutes);
app.use("/api", tenantRoutes);
app.use((req, res) => res.status(404).json({ message: "Topilmadi" }));
app.use(errorHandler);

await mongoose.connect(cfg.mongo);
app.listen(cfg.port, () => console.log(`EduManager API: http://localhost:${cfg.port}`));
