import type { Request, Response } from "express";
import { app, ensureDbReady } from "./app";

export default async function handler(req: Request, res: Response) {
  try {
    if (req.url && !req.url.startsWith("/api")) {
      req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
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
