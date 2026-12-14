import { app, ensureDbReady } from "../src/server/app";

// Vercel serverless entry: Express app export qilinadi (listen() qilinmaydi).
ensureDbReady().catch((err) => console.error("ensureDbReady failed:", err));

export default app;