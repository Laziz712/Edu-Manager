import type { Request, Response } from "express";
import { app, ensureDbReady } from "./app";

export default async function handler(req: Request, res: Response) {
  try {
    const parsed = new URL(req.url || "/api", "http://localhost");
    const rwPath = parsed.searchParams.get("__path");
    if (rwPath !== null) {
      parsed.searchParams.delete("__path");
      const clean = rwPath.replace(/^\/+/, "");
      const qs = parsed.searchParams.toString();
      req.url = `/api/${clean}${qs ? `?${qs}` : ""}`;
    } else if (!parsed.pathname.startsWith("/api")) {
      const qs = parsed.searchParams.toString();
      req.url = `/api${parsed.pathname.startsWith("/") ? "" : "/"}${parsed.pathname}${qs ? `?${qs}` : ""}`;
    }
    await ensureDbReady();
    return app(req, res);
  } catch (err) {
    console.error("Serverless API error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        message: err instanceof Error ? err.message : "Ichki server xatoligi",
      });
    }
  }
}
