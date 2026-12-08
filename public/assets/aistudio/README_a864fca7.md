# EduManager

O'quv markazlar uchun CRM + LMS: SuperAdmin (platforma egasi), Admin (markaz), yuz bilan davomat (Face ID).

## Tuzilma
- `backend/`: Node.js + Express + MongoDB (Mongoose), JWT, rollar (RBAC), multi-tenant (`centerId`)
- `frontend/`: React + Vite (admin va SuperAdmin panellari, Face ID)

## Ishga tushirish
1. MongoDB ishga tushiring (`docker compose up -d mongo`).
2. Backend:
   ```
   cd backend
   cp .env.example .env     # kalitlarni o'zgartiring (README pastida)
   npm install
   npm run seed:demo        # tariflar + SuperAdmin + demo markaz
   npm run dev              # http://localhost:4000
   ```
3. Frontend:
   ```
   cd frontend
   npm install
   npm run dev              # http://localhost:5173
   ```
4. Kirish: SuperAdmin: `.env` dagi SUPERADMIN_LOGIN/PASSWORD. Demo admin: `demo` / `demo12345`, o'qituvchi: `madina` / `demo12345`.

Kalit yaratish: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
(JWT_SECRET, JWT_REFRESH_SECRET va FACE_KEY uchun alohida-alohida).

## Face ID haqida
- Kamera faqat **HTTPS** (yoki localhost) da ishlaydi.
- Yuz modellari CDN'dan yuklanadi (`frontend/src/lib/face.js`). Ishlab chiqarishda o'z serveringizga ko'chiring.
- Serverda yuz **shablonlari** (128 ta son) AES-256-GCM bilan shifrlab saqlanadi, rasm saqlanmaydi.
- Ota-ona roziligi belgilanmasa yuz saqlanmaydi.

## Domen
`edumanager.uz` ni oling, A yozuvini serveringiz IP'siga yo'naltiring, `nginx.example.conf` va Let's Encrypt (certbot) dan foydalaning.

## Hali qilinmagan (keyingi bosqich)
SuperAdmin uchun 2FA (TOTP), Telegram/SMS xabarnomalar, Click/Payme integratsiyasi, o'qituvchi maoshi, lidlar (CRM), LMS (vazifa, baho), avtomatik backup, testlar.
