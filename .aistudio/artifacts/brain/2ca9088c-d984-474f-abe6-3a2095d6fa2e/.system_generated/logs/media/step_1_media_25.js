import "dotenv/config";

const need = (k) => {
  if (!process.env[k]) {
    console.error(`.env faylida ${k} yo'q`);
    process.exit(1);
  }
  return process.env[k];
};

export const cfg = {
  port: +process.env.PORT || 4000,
  mongo: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/edumanager",
  jwt: need("JWT_SECRET"),
  jwtRefresh: need("JWT_REFRESH_SECRET"),
  faceKey: need("FACE_KEY"),
  origin: (process.env.CORS_ORIGIN || "http://localhost:5173").split(","),
};

if (!/^[0-9a-f]{64}$/i.test(cfg.faceKey)) {
  console.error("FACE_KEY aniq 64 ta hex belgidan iborat bo'lishi kerak");
  process.exit(1);
}
