import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Check, GraduationCap, Menu, Phone, Send, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../lib/api";

const PLANS = [
  {
    name: "Start",
    audience: "Yangi ochilgan kichik markazlar uchun",
    price: "149 000 so'm",
    cadence: "oyiga",
    limit: "50 tagacha faol o'quvchi",
    faceId: "Face ID kiritilmagan (qo'lda davomat)",
    features: [
      "O'quvchilar va guruhlar bazasi",
      "To'lovlar va qarzdorlar nazorati",
      "Admin va o'qituvchi rollari",
    ],
    featured: false,
  },
  {
    name: "Standart",
    audience: "Barqaror o'sib borayotgan markazlar uchun",
    price: "299 000 so'm",
    cadence: "oyiga",
    limit: "150 tagacha faol o'quvchi",
    faceId: "Face ID kiritilmagan (qo'lda davomat)",
    features: [
      "Cheksiz guruhlar va dars jadvallari",
      "Menejer va o'qituvchi kirish huquqlari",
      "Oylik tushum va qarzdorlik hisobotlari",
    ],
    featured: false,
  },
  {
    name: "Pro (Face ID)",
    audience: "Katta akademiya va ko'p filialli markazlar uchun",
    price: "499 000 so'm",
    cadence: "oyiga",
    limit: "1 000 tagacha faol o'quvchi",
    faceId: "Face ID + jonli ko'z qisish tekshiruvi kiritilgan",
    features: [
      "Kamera orqali avtomatik davomat",
      "AES-256-GCM shifrlangan yuz shablonlari",
      "To'liq audit tarixi va kengaytirilgan nazorat",
    ],
    featured: true,
  },
];

interface PublicSettings {
  platformName: string;
  supportPhone: string;
  supportTelegram: string;
  trialDays: number;
}

const DEFAULT_SETTINGS: PublicSettings = {
  platformName: "EduManager",
  supportPhone: "+998 88 260 71 51",
  supportTelegram: "@lazizshavkatov712",
  trialDays: 14,
};

const EASE = [0.22, 1, 0.36, 1] as const;

export default function Landing() {
  const [pub, setPub] = useState<PublicSettings>(DEFAULT_SETTINGS);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reqForm, setReqForm] = useState({ centerName: "", phone: "", city: "" });
  const [sent, setSent] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api<Partial<PublicSettings>>("/public/settings")
      .then((d) => {
        setPub({
          platformName: d.platformName || DEFAULT_SETTINGS.platformName,
          supportPhone: d.supportPhone || DEFAULT_SETTINGS.supportPhone,
          supportTelegram: d.supportTelegram || DEFAULT_SETTINGS.supportTelegram,
          trialDays: Number(d.trialDays) || DEFAULT_SETTINGS.trialDays,
        });
      })
      .catch(() => {
        // Keep defaults if settings fetch fails
      });
  }, []);

  const handleLead = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = reqForm.phone.replace(/\s+/g, "");
    if (!reqForm.centerName.trim() || cleaned.length < 9) {
      setFormErr("Iltimos, markaz nomi va to'g'ri telefon raqamini kiriting.");
      return;
    }
    setSubmitting(true);
    setFormErr("");
    try {
      await api("/public/trial-request", {
        method: "POST",
        body: reqForm,
      });
      setSent(true);
      setReqForm({ centerName: "", phone: "", city: "" });
    } catch (e2) {
      setFormErr(e2 instanceof Error ? e2.message : "Ariza yuborishda xatolik");
    } finally {
      setSubmitting(false);
    }
  };

  const telegramUsername = pub.supportTelegram.replace(/^@/, "").trim();
  const phoneHref = `tel:${pub.supportPhone.replace(/[^\d+]/g, "")}`;

  return (
    <div className="min-h-screen bg-white text-[#0a1330]">
      {/* Top Bar */}
      <motion.header
        initial={{ y: -14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.35, ease: EASE }}
        className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4 lg:px-10">
          <a
            href="#"
            className="group inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0a1330] whitespace-nowrap shrink-0"
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#0a1330] text-white transition-transform duration-200 group-hover:scale-105">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span>{pub.platformName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {[
              ["#imkoniyatlar", "Imkoniyatlar"],
              ["#face-id", "Face ID"],
              ["#tariflar", "Narxlar"],
              ["#aloqa", "Bog'lanish"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="relative py-1 transition-colors duration-200 hover:text-[#0a1330] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-[#0a1330] after:transition-transform after:duration-200 hover:after:scale-x-100 whitespace-nowrap shrink-0"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/login"
              className="hidden sm:inline-flex rounded-full bg-[#0a1330] px-5 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-lg hover:shadow-[#0a1330]/20 active:translate-y-0 whitespace-nowrap shrink-0"
            >
              Tizimga kirish
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? "Menyuni yopish" : "Menyuni ochish"}
              aria-expanded={mobileNavOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0a1330] md:hidden"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-slate-200 bg-white md:hidden"
            >
              <nav className="flex flex-col gap-1 px-6 py-4">
                {[
                  ["#imkoniyatlar", "Imkoniyatlar"],
                  ["#face-id", "Face ID"],
                  ["#tariflar", "Narxlar"],
                  ["#aloqa", "Bog'lanish"],
                ].map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#0a1330] hover:bg-slate-100"
                  >
                    {label}
                  </a>
                ))}
                <Link
                  to="/login"
                  onClick={() => setMobileNavOpen(false)}
                  className="mt-2 rounded-full bg-[#0a1330] px-5 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Tizimga kirish
                </Link>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.header>

      {/* Clean Centered Hero */}
      <section className="border-b border-slate-200 bg-white bg-[radial-gradient(ellipse_75%_50%_at_50%_0%,rgba(10,19,48,0.06),transparent)]">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center lg:px-10 lg:py-28">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="text-xs font-semibold uppercase tracking-widest text-slate-500"
          >
            O'quv markazlar uchun boshqaruv tizimi · O'zbekiston
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.08, ease: EASE }}
            className="mx-auto mt-5 max-w-3xl font-bold tracking-tight text-[#0a1330]"
            style={{ fontSize: "clamp(2.5rem, 5.2vw, 4.25rem)", lineHeight: 1.08, textWrap: "balance" }}
          >
            Markazingizni tizimli va aniq boshqaring
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.16, ease: EASE }}
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg"
          >
            O'quvchilar, guruhlar, to'lovlar, qarzdorlik va Face ID davomat — bitta joyda.
            Qog'oz jurnal va Excel'lar o'rniga har bir markaz uchun yagona boshqaruv tizimi.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.24, ease: EASE }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3.5"
          >
            <a
              href="#aloqa"
              className="rounded-full bg-[#0a1330] px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#0a1330]/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-xl hover:shadow-[#0a1330]/25 active:translate-y-0 whitespace-nowrap shrink-0"
            >
              Bepul sinab ko'rish
            </a>
            <a
              href="#imkoniyatlar"
              className="rounded-full border border-slate-300 bg-white px-7 py-3.5 text-sm font-semibold text-[#0a1330] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0a1330] hover:bg-slate-50 hover:shadow-md active:translate-y-0 whitespace-nowrap shrink-0"
            >
              Imkoniyatlarni ko'rish
            </a>
          </motion.div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="imkoniyatlar" className="bg-[#f8faff]">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="max-w-2xl"
          >
            <h2 className="text-2xl font-bold tracking-tight text-[#0a1330] sm:text-3xl">
              Markaz kundalik ishini soddalashtiruvchi to'rtta asosiy bo'lim
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Har bir xodim o'z vakolati doirasida ishlaydi: admin to'liq nazoratda, o'qituvchi esa
              faqat o'z guruhlari va davomatida.
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
              whileHover={{ y: -5 }}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-xl hover:shadow-[#0a1330]/5 md:col-span-2"
            >
              <div className="text-xs font-semibold text-[#0a1330]">
                01. O'quvchilar va guruhlar
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#0a1330]">
                Tezkor qidiruv, holatlar va dars jadvali
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                O'quvchining telefon raqami, ota-onasi raqami, tug'ilgan sanasi va joriy holatini
                (faol, muzlatilgan, ketgan) bir joyda yuriting. Guruhlarga o'qituvchi, xona, dars
                kunlari va oylik narx biriktiriladi.
              </p>
              <div className="mt-5 flex flex-wrap gap-6 border-t border-slate-100 pt-4 text-xs font-medium text-slate-600">
                <span>Tarif bo'yicha limit nazorati</span>
                <span>·</span>
                <span>O'qituvchi kesimida filtr</span>
                <span>·</span>
                <span>Bir bosishda guruhga qo'shish</span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
              whileHover={{ y: -5 }}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-xl hover:shadow-[#0a1330]/5"
            >
              <div className="text-xs font-semibold text-[#0a1330]">
                02. To'lovlar va qarzdorlar
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#0a1330]">
                Aniq moliyaviy hisob-kitob
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Naqd, karta, Click, Payme va bank o'tkazmalarini qabul qiling. Tizim joriy oy uchun
                to'lov qilmagan yoki qisman to'lagan qarzdorlarni avtomatik hisoblaydi.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: 0.18, ease: EASE }}
              whileHover={{ y: -5 }}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-xl hover:shadow-[#0a1330]/5"
            >
              <div className="text-xs font-semibold text-[#0a1330]">
                03. Rollar va xavfsizlik
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#0a1330]">
                Aniq chegaralangan kirish
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Admin, Menejer va O'qituvchi rollari alohida ajratilgan. Har bir harakat tizim audit
                jurnaliga vaqt va foydalanuvchi bilan yozib boriladi.
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, delay: 0.24, ease: EASE }}
              whileHover={{ y: -5 }}
              className="rounded-2xl border border-slate-200 bg-white p-6 transition-all duration-200 hover:border-[#0a1330]/35 hover:shadow-xl hover:shadow-[#0a1330]/5 md:col-span-2"
            >
              <div className="text-xs font-semibold text-[#0a1330]">
                04. SuperAdmin platformasi
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#0a1330]">
                Bir nechta o'quv markazlarini yagona markazdan boshqarish
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Platforma egasi barcha o'quv markazlar statistikasini, oylik daromadni (MRR), obunasi
                tugayotgan markazlarni, tariflarni va markazlar to'lovlarini kuzatadi hamda kerak
                bo'lganda markaz paneliga kirib yordam bera oladi.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Face ID Section in Signature #0a1330 Navy */}
      <section id="face-id" className="bg-[#0a1330] text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-16 lg:grid-cols-12 lg:px-10 lg:py-20">
          <motion.div
            initial={{ opacity: 0, x: -18 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="flex flex-col justify-center lg:col-span-6"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Face ID texnologiyasi
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Rasm saqlamasdan, jonli ko'z qisish tekshiruvi bilan davomat
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              O'quvchi ro'yxatga olinganda kameradan 3 ta namuna olinib o'rtacha vektor hisoblanadi
              va serverda shifrlanadi. Davomat paytida rasm yoki video
              orqali aldashni oldini olish uchun Eye Aspect Ratio (EAR) asosida ko'z qisish
              tekshiruvi ishlaydi.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            {[
              [
                "128 ta sonli shablon",
                "Serverda o'quvchining fotosurati saqlanmaydi — faqat matematik deskriptor saqlanadi.",
              ],
              [
                "Ota-ona roziligi",
                "Biometrik rozilik tasdiqlanmaguncha yuz ma'lumoti bazaga yozilmaydi.",
              ],
              [
                "0.30 – 0.80 chegara",
                "Har bir markaz aniqlik chegarasini o'z yorug'lik sharoitiga moslab sozlay oladi.",
              ],
              [
                "Qo'lda zaxira rejimi",
                "Kamera bo'lmagan holatda ham davomatni «Keldi», «Kech», «Yo'q» bilan belgilash mumkin.",
              ],
            ].map(([title, desc], idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.07, ease: EASE }}
                whileHover={{ y: -4 }}
                className="rounded-2xl border border-white/15 bg-white/5 p-5 transition-all duration-200 hover:border-white/35 hover:bg-white/10 hover:shadow-xl"
              >
                <div className="font-mono text-sm font-bold text-white">{title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="tariflar" className="bg-white">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="max-w-2xl"
          >
            <h2 className="text-2xl font-bold tracking-tight text-[#0a1330] sm:text-3xl">
              Markazingiz hajmiga mos tariflar
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Barcha yangi markazlarga tizimni sinab ko'rish uchun {pub.trialDays} kunlik bepul sinov muddati
              beriladi.
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {PLANS.map((plan, idx) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE }}
                whileHover={{ y: -6 }}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-all duration-200 ${
                  plan.featured
                    ? "border-[#0a1330] bg-[#0a1330] text-white shadow-xl shadow-[#0a1330]/15 hover:shadow-2xl hover:shadow-[#0a1330]/30"
                    : "border-slate-200 bg-white text-[#0a1330] hover:border-[#0a1330]/40 hover:shadow-xl hover:shadow-[#0a1330]/5"
                }`}
              >
                <div>
                  <div className="text-base font-bold">{plan.name}</div>
                  <div
                    className={`mt-1 text-xs ${
                      plan.featured ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {plan.audience}
                  </div>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-bold tabular-nums">{plan.price}</span>
                    <span
                      className={`text-xs ${
                        plan.featured ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      / {plan.cadence}
                    </span>
                  </div>

                  <div
                    className={`mt-4 space-y-1.5 border-y py-3 text-xs font-medium ${
                      plan.featured
                        ? "border-white/15 text-slate-200"
                        : "border-slate-100 text-slate-700"
                    }`}
                  >
                    <div>{plan.limit}</div>
                    <div
                      className={
                        plan.featured ? "font-semibold text-white" : "text-slate-500"
                      }
                    >
                      {plan.faceId}
                    </div>
                  </div>

                  <ul
                    className={`mt-4 space-y-2.5 text-sm ${
                      plan.featured ? "text-slate-200" : "text-slate-600"
                    }`}
                  >
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            plan.featured ? "text-white" : "text-[#0a1330]"
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="#aloqa"
                  className={`mt-6 block rounded-full px-4 py-2.5 text-center text-sm font-semibold transition-all duration-200 active:scale-[0.98] ${
                    plan.featured
                      ? "bg-white text-[#0a1330] hover:bg-slate-100 hover:shadow-md"
                      : "bg-[#0a1330] text-white hover:bg-[#142352] hover:shadow-md"
                  }`}
                >
                  Markazni ulash
                </a>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Lead Capture / Contact */}
      <section id="aloqa" className="border-t border-slate-200 bg-[#f8faff]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-16 lg:grid-cols-12 lg:px-10">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="flex flex-col justify-center lg:col-span-6"
          >
            <h2 className="text-2xl font-bold tracking-tight text-[#0a1330]">
              O'quv markazingizni ulash uchun ariza qoldiring
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Mutaxassisimiz siz bilan bog'lanib, markazingiz uchun {pub.trialDays} kunlik sinov hisobini ochib
              beradi va tizimdan foydalanishni ko'rsatib beradi.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 text-sm text-[#0a1330]">
              <a
                href={phoneHref}
                className="group inline-flex w-fit items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0a1330] hover:shadow-md"
              >
                <Phone className="h-4 w-4 text-[#0a1330] transition-transform duration-200 group-hover:scale-110" />
                <span className="text-slate-600">Telefon:</span>
                <span className="font-mono font-semibold text-[#0a1330]">{pub.supportPhone}</span>
              </a>
              <a
                href={`https://t.me/${telegramUsername}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex w-fit items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0a1330] hover:shadow-md"
              >
                <Send className="h-4 w-4 text-[#0a1330] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                <span className="text-slate-600">Telegram:</span>
                <span className="font-mono font-semibold text-[#0a1330]">{pub.supportTelegram}</span>
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.08, ease: EASE }}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow duration-200 hover:shadow-lg lg:col-span-6"
          >
            {sent ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-6 text-center space-y-2"
              >
                <div className="text-base font-bold text-[#0a1330]">Arizangiz qabul qilindi</div>
                <p className="text-sm text-slate-600">
                  Tez orada administratorimiz ko'rsatilgan telefon raqami orqali bog'lanadi.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="mt-3 rounded-full bg-[#0a1330] px-5 py-2 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352]"
                >
                  Yana ariza yuborish
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleLead} className="space-y-4">
                {formErr && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                    {formErr}
                  </div>
                )}
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    O'quv markaz nomi
                  </span>
                  <input
                    required
                    value={reqForm.centerName}
                    onChange={(e) => setReqForm({ ...reqForm, centerName: e.target.value })}
                    placeholder="Masalan: Nur Ziyo Akademiyasi"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10"
                  />
                </label>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-600">
                      Telefon raqam
                    </span>
                    <input
                      required
                      value={reqForm.phone}
                      onChange={(e) => setReqForm({ ...reqForm, phone: e.target.value })}
                      placeholder="+998 90 123 45 67"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-600">Shahar</span>
                    <input
                      value={reqForm.city}
                      onChange={(e) => setReqForm({ ...reqForm, city: e.target.value })}
                      placeholder="Toshkent"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0a1330] transition-colors focus:border-[#0a1330] focus:outline-none focus:ring-2 focus:ring-[#0a1330]/10"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-[#0a1330] px-4 py-2.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#142352] hover:shadow-lg hover:shadow-[#0a1330]/20 active:translate-y-0 disabled:opacity-60"
                >
                  {submitting ? "Yuborilmoqda…" : "Sinov muddatini so'rash"}
                </button>
              </form>
            )}
          </motion.div>
        </div>
      </section>

      <footer className="bg-[#0a1330] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-300 lg:px-10">
          <span>{pub.platformName} · O'quv markazlar boshqaruv tizimi</span>
          <Link to="/login" className="font-semibold text-white transition-colors hover:underline">
            Kabinetga kirish
          </Link>
        </div>
      </footer>
    </div>
  );
}
