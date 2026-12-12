import { app, ensureDbReady } from "../src/server/app";

// Vercel serverless entry: the Express app is exported (not started with listen()).
// Make sure the DB connection is ready on cold start; per-request refresh is handled by app middleware.
ensureDbReady().catch((err) => console.error("ensureDbReady failed:", err));

export default app;
