import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CreditCard,
  FileClock,
  GraduationCap,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Receipt,
  ScanFace,
  Settings,
  ShieldAlert,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import type { ComponentType } from "react";
import { useAuth } from "../context/AuthContext";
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
};

export default function Layout() {
  const { user, center, impersonating, logout, stopImpersonate } = useAuth();
  const nav = useNavigate();
  const location = useLocation();

  if (!user) return null;

  const isSuper = user.role === "superadmin";
  const items = NAV[user.role] || [];

  const handleExitImpersonate = async () => {
    await stopImpersonate();
    nav("/super/centers");
  };

  const handleLogout = async () => {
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

        {/* Mobile navigation */}
        <header className="sticky top-0 z-30 flex flex-col gap-2 bg-[#0a1330] px-4 py-2.5 text-white md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-white text-[#0a1330]">
                <GraduationCap className="h-4 w-4" />
              </span>
              <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
                EduManager
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#0a1330] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Chiqish
            </button>
          </div>
          <nav className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {items.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/" || to === "/super"}
                className={({ isActive }) =>
                  `rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? "bg-white text-[#0a1330] font-semibold"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </header>

        <div className="min-w-0 flex-1">
          <main className="w-full max-w-none px-5 py-6 sm:px-8 sm:py-8 lg:px-10">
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
