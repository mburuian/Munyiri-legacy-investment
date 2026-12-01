// src/components/driver/DriverShell.tsx
"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home, Car, Route, Receipt, Wallet, UserCircle, LogOut,
  Menu, Loader2, ChevronDown,
} from "lucide-react";

const NAV = [
  { label: "Dashboard",   href: "/drivers",          icon: Home },
  { label: "My Vehicle",  href: "/drivers/vehicle",  icon: Car },
  { label: "Trips",       href: "/drivers/trips",    icon: Route },
  { label: "Expenses",    href: "/drivers/expenses", icon: Receipt },
  { label: "Earnings",    href: "/drivers/earnings", icon: Wallet },
  { label: "Profile",     href: "/drivers/profile",  icon: UserCircle },
];

interface Props {
  children: React.ReactNode;
  pageTitle: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
}

interface DriverInfo { fullName: string; driverCode: string; email: string }

export default function DriverShell({ children, pageTitle, pageSubtitle, pageActions }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [driver, setDriver] = useState<DriverInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/driver/me", { credentials: "include" });
        if (res.status === 401 || res.status === 404) {
          router.replace("/auth/login");
          return;
        }
        const data = await res.json();
        if (!cancelled && data.driver) {
          setDriver({
            fullName: data.driver.fullName,
            driverCode: data.driver.driverCode,
            email: data.driver.email,
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  const initials = useMemo(
    () => driver?.fullName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) ?? "??",
    [driver]
  );

  const handleLogout = async () => {
    await fetch("/api/auth/session-logout", { method: "POST", credentials: "include" });
    router.replace("/auth/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className={`fixed inset-y-0 left-0 z-50 w-60 bg-slate-900 text-slate-300 flex flex-col transform transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-800">
          <div className="w-9 h-9 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">
            MLI
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Driver Portal</p>
            <p className="text-[11px] text-slate-400">Munyiri Legacy</p>
          </div>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 text-sm rounded-md transition ${
                  active ? "bg-blue-600 text-white" : "hover:bg-slate-800 hover:text-white"
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {open && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
          <button onClick={() => setOpen(true)} className="p-2 hover:bg-slate-100 rounded-md lg:hidden" aria-label="Open menu">
            <Menu className="w-5 h-5 text-slate-700" />
          </button>

          <div className="flex items-center gap-3 ml-auto">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-900">{driver?.fullName}</p>
              <p className="text-xs text-slate-500">{driver?.driverCode}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">
              {initials}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">{pageTitle}</h1>
              {pageSubtitle && <p className="text-sm text-slate-500 mt-1">{pageSubtitle}</p>}
            </div>
            {pageActions}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}