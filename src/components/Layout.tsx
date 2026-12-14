import { useEffect, useState, type ComponentType } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Building2,
  CalendarCheck,
  CreditCard,
  FileClock,
  GraduationCap,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Receipt,
  ScanFace,
  Settings,
  ShieldAlert,
  Trophy,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "../context/AuthContext";
import { checkServerHealth, isUsingLocalToken, type ServerHealth } from "../lib/api";
import type { UserRole } from "../types/edumanager";

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV: Record<UserRole, NavItem[]> = {
  admin: [
    { to: "/", label: "Bosh sahifa", icon: LayoutDashboard },
    { to: "/students", label: "O'quvchilar", icon: Users },
    { to: "/groups", label: "Guruhlar", icon: Layers },
    { to: "/staff", label: "Xodimlar", icon: UserCheck },
    { to: "/attendance", label: "Davomat (Face ID)", icon: ScanFace },
    { to: "/rating", label: "Reyting", icon: Trophy },
    { to: "/payments", label: "To'lovlar", icon: CreditCard },
    { to: "/debtors", label: "Qarzdorlar", icon: AlertCircle },
    { to: "/sms", label: "SMS Xabarnoma", icon: MessageSquare },
    { to: "/settings", label: "Sozlamalar", icon: Settings },
  ],
  manager: [
    { to: "/", label: "Bosh sahifa", icon: LayoutDashboard },
    { to: "/students", label: "O'quvchilar", icon: Users },
    { to: "/groups", label: "Guruhlar", icon: Layers },
    { to: "/attendance", label: "Davomat", icon: ScanFace },
    { to: "/rating", label: "Reyting", icon: Trophy },
    { to: "/payments", label: "To'lovlar", icon: CreditCard },
    { to: "/debtors", label: "Qarzdorlar", icon: AlertCircle },
    { to: "/sms", label: "SMS Xabarnoma", icon: MessageSquare },
  ],
  teacher: [
    { to: "/attendance", label: "Davomat", icon: ScanFace },
    { to: "/rating", label: "Reyting", icon: Trophy },
    { to: "/groups", label: "Guruhlarim", icon: Layers },
    { to: "/students", label: "O'quvchilar", icon: Users },
  ],
  student: [
    { to: "/", label: "Kabinetim", icon: LayoutDashboard },
    { to: "/student/attendance", label: "Davomatim", icon: CalendarCheck },
    { to: "/student/grades", label: "Baholarim", icon: Award },
    { to: "/student/payments", label: "To'lovlarim", icon: CreditCard },
    { to: "/student/password", label: "Parolni almashtirish", icon: KeyRound },
  ],
  superadmin: [
    { to: "/super", label: "Bosh sahifa", icon: LayoutDashboard },
    { to: "/super/requests", label: "Kelgan arizalar", icon: Inbox },
    { to: "/super/centers", label: "O'quv markazlar", icon: Building2 },
    { to: "/super/plans", label: "Tariflar", icon: Package },
    { to: "/super/payments", label: "To'lovlar", icon: Receipt },
    { to: "/super/users", label: "Foydalanuvchilar", icon: ShieldAlert },
    { to: "/super/audit", label: "Tarix (audit)", icon: FileClock },
    { to: "/super/settings", label: "Sozlamalar", icon: Settings },
  ],
};

const ROLE_UZ: Record<UserRole, string> = {
  superadmin: "SuperAdmin",
  admin: "Markaz admini",
  manager: "Menejer",
  teacher: "O'qituvchi",
  student: "O'quvchi",
};

export default function Layout() {
  const { user, center, impersonating, logout, stopImpersonate } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  const localSession = isUsingLocalToken();

  useEffect(() => {
    if (!user || (user.role !== "superadmin" && user.role !== "admin")) return;
    let active = true;
    void checkServerHealth().then((h) => {
      if (active) setServerHealth(h);
    });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const isSuper = user.role === "superadmin";
  const items = NAV[user.role] || [];
  const showLocalWarning = (isSuper || user.role === "admin") && localSession;
  const showMemoryWarning = isSuper && !localSession && serverHealth?.database === "memory";

  const handleExitImpersonate = async () => {
    setMobileMenuOpen(false);
    await stopImpersonate();
    nav("/super/centers");
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    nav("/");
  };

  return (
    <div className="min-h-screen bg-[#f8faff] text-[#0a1330]">
      {impersonating && (
        <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#0a1330] px-6 py-2.5 text-sm text-white">
          <span className="font-medium">
            Siz «{center?.name}» markazi sifatida kirgansiz · SuperAdmin ko'rinishi
          </span>
          <button
            type="button"
            onClick={handleExitImpersonate}
            className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[#0a1330] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            SuperAdminga qaytish
          </button>
        </div>
      )}

      <div className="flex min-h-screen flex-col md:flex-row">
        {/* Sidebar in #0a1330 paired with Crisp White Main Workspace */}
        <aside className="hidden md:flex md:w-64 lg:w-[276px] md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen bg-[#0a1330] px-4 py-6 text-white">
          <div className="border-b border-white/15 px-2 pb-5">
            <div className="inline-flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[#0a1330]">
                <GraduationCap className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                EduManager
              </span>
            </div>
            <div className="mt-1.5 truncate text-xs text-slate-300">
              {isSuper ? "Platforma boshqaruvi" : center?.name || "O'quv markazi"}
            </div>
          </div>

          <nav className="mt-5 flex flex-1 flex-col gap-1.5 overflow-y-auto">
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/" || to === "/super"}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[15px] font-medium transition-all duration-200 whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-white text-[#0a1330] font-semibold shadow-sm"
                      : "text-slate-300 hover:translate-x-1 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="mt-4 border-t border-white/15 pt-4 px-2">
            <div className="truncate text-sm font-semibold text-white">
              {user.name}
            </div>
            <div className="mt-0.5 text-xs text-slate-300">
              {ROLE_UZ[user.role]}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#0a1330] active:translate-y-0 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Chiqish
            </button>
          </div>
        </aside>

        {/* Mobile top header with Burger Menu */}
        <header className="sticky top-0 z-30 bg-[#0a1330] text-white md:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-[#0a1330]">
                <GraduationCap className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white leading-tight truncate">
                  EduManager
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {isSuper ? "Platforma boshqaruvi" : center?.name || ROLE_UZ[user.role]}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Menyuni yopish" : "Menyuni ochish"}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white hover:text-[#0a1330] shrink-0"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden border-t border-white/15 bg-[#0a1330]"
              >
                <nav className="grid grid-cols-1 gap-1 px-4 py-3 max-h-[75vh] overflow-y-auto">
                  {items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/" || to === "/super"}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? "bg-white text-[#0a1330] font-semibold"
                            : "text-slate-200 hover:bg-white/10 hover:text-white"
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </NavLink>
                  ))}

                  <div className="mt-2 border-t border-white/15 pt-3 space-y-2.5">
                    <div className="px-1">
                      <div className="text-sm font-semibold text-white">{user.name}</div>
                      <div className="text-xs text-slate-300">{ROLE_UZ[user.role]}</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#0a1330]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Tizimdan chiqish
                    </button>
                  </div>
                </nav>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <div className="min-w-0 flex-1">
          {(showLocalWarning || showMemoryWarning) && (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 sm:px-8 lg:px-10">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    {showLocalWarning
                      ? "Siz hozir faqat shu brauzerdagi lokal ma'lumotlarni ko'ryapsiz — telefonda ko'rinishi uchun ma'lumotlarni serverga yuklang yoki qayta kiring."
                      : "Server vaqtinchalik xotirada ishlamoqda (MONGODB_URI ulanmagan) — kompyuter va telefon bitta bazani ko'rishi uchun Sozlamalarni tekshiring."}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isSuper ? (
                    <button
                      type="button"
                      onClick={() => nav("/super/settings")}
                      className="rounded-full bg-[#0a1330] px-3.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
                    >
                      Sinxronizatsiyaga o'tish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="rounded-full bg-[#0a1330] px-3.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#142352] whitespace-nowrap"
                    >
                      Qayta kirish
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <main className="w-full max-w-none px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <Outlet />
            </motion.div>
          </main>
        </div>
      </div>
    </div>
  );
}
