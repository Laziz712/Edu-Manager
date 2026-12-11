import path from "path";
import express from "express";
import { fileURLToPath } from "url";
import { app, ensureDbReady } from "./src/server/app";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const faceModelsPath = path.resolve(__dirname, "node_modules/@vladmandic/face-api/model");
app.use("/face-models", express.static(faceModelsPath, { maxAge: "7d" }));

async function start() {
  await ensureDbReady();

  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EduManager server listening on http://localhost:${PORT}`);
  });
}

start();
