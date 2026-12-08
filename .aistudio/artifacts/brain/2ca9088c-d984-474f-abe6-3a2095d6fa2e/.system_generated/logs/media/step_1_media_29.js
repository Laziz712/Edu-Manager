import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { cfg } from "./config.js";
import { Plan, Center, User, Student, Group } from "./models.js";

await mongoose.connect(cfg.mongo);

const plans = [
  { name: "Start", price: 149000, maxStudents: 50, faceId: false },
  { name: "Standart", price: 299000, maxStudents: 150, faceId: false },
  { name: "Pro (Face ID)", price: 499000, maxStudents: 1000, faceId: true },
];
for (const p of plans) await Plan.updateOne({ name: p.name }, { $setOnInsert: p }, { upsert: true });

const login = (process.env.SUPERADMIN_LOGIN || "superadmin").toLowerCase();
if (!(await User.exists({ login }))) {
  await User.create({
    name: "SuperAdmin", login, role: "superadmin",
    passwordHash: await bcrypt.hash(process.env.SUPERADMIN_PASSWORD || "ChangeMe12345", 12),
  });
  console.log(`SuperAdmin yaratildi: ${login}`);
}

if (process.argv.includes("--demo") && !(await Center.exists({ name: "Nur ziyo (demo)" }))) {
  const pro = await Plan.findOne({ name: "Pro (Face ID)" });
  const c = await Center.create({
    name: "Nur ziyo (demo)", ownerName: "Dilshod A.", phone: "+998901112233", city: "Toshkent",
    plan: pro._id, status: "active", subscriptionEndsAt: new Date(Date.now() + 30 * 86400000),
  });
  const hash = await bcrypt.hash("demo12345", 12);
  await User.create({ name: "Dilshod A.", login: "demo", role: "admin", centerId: c._id, passwordHash: hash });
  const t = await User.create({ name: "Madina Karimova", login: "madina", role: "teacher", centerId: c._id, passwordHash: hash });
  const sts = await Student.insertMany(["Aziz Rahimov", "Malika Nazarova", "Bekzod Ismoilov", "Zilola Qodirova"]
    .map((fullName) => ({ centerId: c._id, fullName, status: "active" })));
  await Group.create({ centerId: c._id, name: "Ingliz tili B1", course: "Ingliz tili", teacherId: t._id,
    days: ["Du", "Ch", "Ju"], time: "09:00", room: "2-xona", monthlyPrice: 850000, students: sts.map((s) => s._id) });
  console.log("Demo markaz yaratildi. Kirish: demo / demo12345");
}

await mongoose.disconnect();
