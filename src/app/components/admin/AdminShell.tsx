// src/components/admin/AdminShell.tsx
"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Activity, Users, Truck, Route, DollarSign, Wallet,
  CreditCard, Receipt, Fuel, Wrench, Link2, FileCheck, UserCog, Shield,
  BarChart3, Bell, Monitor, ScrollText, Settings, UserCircle,
  Menu, Search, LogOut, ChevronDown, Loader2,
} from "lucide-react";

type NavItem = { label: string; href: string; icon: React.ElementType };
type NavGroup = { label: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    label: "Main",
    items: [
      { label: "Dashboard",       href: "/admin",              icon: LayoutDashboard },
      { label: "Drivers",         href: "/admin/driver",       icon: Users },
      { label: "Vehicles",        href: "/admin/vehicles",     icon: Truck },
      { label: "Trips & Mileage", href: "/admin/trips",        icon: Route },
    ],
  },
  {
    label: "Financial",
    items: [
      { label: "Revenue",         href: "/admin/revenue",       icon: DollarSign },
      { label: "Driver Earnings", href: "/admin/earnings",     icon: Wallet },
      { label: "Expenses",        href: "/admin/expenses",     icon: Receipt },
     
    ],
  },
  {
    label: "Fleet",
    items: [
      { label: "Maintenance", href: "/admin/maintenance", icon: Wrench },
      
    ],
  },
  {
    label: "Management",
    items: [
      { label: "Reports",        href: "/admin/reports",        icon: BarChart3 },
      { label: "Notifications",  href: "/admin/notifications",  icon: Bell },
    ],
  },
  {
    label: "System",
    items: [
      { label: "My Profile", href: "/dashboards/admin/profile",    icon: UserCircle },
    ],
  },
];

interface AdminShellProps {
  children: React.ReactNode;
  pageTitle: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
}

interface ProfileData {
  name: string;
  email: string;
  role: string;
}

export default function AdminShell({
  children,
  pageTitle,
  pageSubtitle,
  pageActions,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch("/api/auth/profile", { credentials: "include" });

        if (res.status === 401) {
          router.replace("/auth/login");
          return;
        }

        const data = (await res.json()) as {
          role?: string;
          full_name?: string;
          email?: string;
        };

        if (cancelled) return;

        const role = String(data.role || "").toLowerCase();
        if (role !== "admin" && role !== "manager") {
          router.replace("/auth/login");
          return;
        }

        setProfile({
          name: data.full_name || data.email?.split("@")[0] || "Admin",
          email: data.email || "",
          role,
        });
      } catch (err) {
        console.error("[AdminShell] profile fetch failed:", err);
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/auth/session-logout", {
      method: "POST",
      credentials: "include",
    });
    router.replace("/auth/login");
  };

  const initials = useMemo(() => {
    if (!profile) return "??";
    return profile.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }, [profile]);

  if (loadingProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="admin-shell min-h-screen flex">
      {/* Sidebar */}
      <aside
        className={`
          admin-sidebar fixed inset-y-0 left-0 z-50 w-64 flex flex-col
          transform transition-transform duration-200 lg:translate-x-0
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-700/50">
          <div className="relative w-9 h-9 flex-shrink-0">
            {!logoError ? (
              <Image
                src="/logo.png"
                alt="Logo"
                fill
                sizes="36px"
                className="object-contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">
                MLI
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">MLI Fleet</p>
            <p className="text-[11px] text-slate-400 truncate">Admin Console</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
          {NAV.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboards/admin" && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`
                        flex items-center gap-3 px-3 py-2 text-sm rounded-md transition-colors
                        ${active ? "active" : "text-slate-300"}
                      `}
                    >
                      <item.icon className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 hover:bg-slate-100 rounded-md lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5 text-slate-700" />
            </button>
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="search"
                placeholder="Search drivers, vehicles, trips…"
                className="w-72 lg:w-96 pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboards/admin/notifications"
              className="p-2 hover:bg-slate-100 rounded-md relative"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5 text-slate-600" />
            </Link>

            <div className="relative">
              <button
                onClick={() => setProfileOpen((p) => !p)}
                className="flex items-center gap-2 p-1.5 hover:bg-slate-100 rounded-md"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">
                  {initials}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-sm font-medium text-slate-900 leading-tight">
                    {profile?.name}
                  </p>
                  <p className="text-xs text-slate-500 leading-tight">{profile?.role}</p>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-50">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {profile?.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{profile?.email}</p>
                  </div>
                  <Link
                    href="/dashboards/admin/profile"
                    className="block px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileOpen(false)}
                  >
                    My Profile
                  </Link>
                  <Link
                    href="/dashboards/admin/settings"
                    className="block px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    onClick={() => setProfileOpen(false)}
                  >
                    Settings
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2 border-t border-slate-100"
                  >
                    <LogOut className="w-4 h-4" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">{pageTitle}</h1>
              {pageSubtitle && <p className="text-sm text-slate-500 mt-1">{pageSubtitle}</p>}
            </div>
            {pageActions && <div className="flex items-center gap-2">{pageActions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}