"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CreditCard, History, Building2, ExternalLink, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { authFetch, clearAuthToken } from "@/lib/api";

const TENANT_NAV = [
  { href: "/tenant/dashboard", label: "My Rent & Pay", icon: CreditCard },
  { href: "/tenant/history", label: "Payment History & Receipts", icon: History },
];

export default function TenantLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let isMounted = true;
    authFetch("/api/auth/token")
      .then((res) => {
        if (!res.ok) {
          router.replace("/login?role=TENANT");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!data || !isMounted) return;
        if (data.user?.role === "OWNER") {
          router.replace("/owner/dashboard");
          return;
        }
        setAuthorized(true);
      })
      .catch(() => {
        if (isMounted) router.replace("/login?role=TENANT");
      });

    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleLogout = () => {
    clearAuthToken();
    queryClient.clear();
    router.replace("/login?role=TENANT");
  };

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center space-y-4">
          <div className="h-10 w-10 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A] animate-pulse">
            <Building2 className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold text-[#4A3728] tracking-wide">
            Verifying Tenant Session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF8F2] text-[#1C1209] flex flex-col font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Top Navbar */}
      <header className="h-16 border-b border-[#E8C98A] bg-[#FFF8F2]/90 backdrop-blur-md sticky top-0 z-30 px-6 sm:px-8 flex items-center justify-between shadow-xs">
        <div className="flex items-center space-x-8">
          <Link href="/tenant/dashboard" className="flex items-center space-x-3">
            <div className="h-9 w-9 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A] shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif font-bold text-xl tracking-tight text-[#1C1209]">SmartPay</span>
              <span className="text-[10px] text-[#C06B1A] font-bold uppercase tracking-wider ml-2 bg-[#F5EDE0] px-2 py-0.5 rounded border border-[#E8C98A]">
                Tenant Portal
              </span>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center space-x-2">
            {TENANT_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center space-x-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all",
                    isActive
                      ? "bg-[#C06B1A] text-white shadow-xs"
                      : "text-[#4A3728] hover:text-[#1C1209] hover:bg-[#F5EDE0]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            href="/owner/dashboard"
            className="flex items-center space-x-1.5 text-xs text-[#1C1209] font-bold hover:text-[#C06B1A] bg-[#FFFDF9] px-3 py-1.5 rounded-xl border border-[#E8C98A] shadow-xs transition-colors"
          >
            <span>Switch to Owner Portal</span>
            <ExternalLink className="h-3.5 w-3.5 text-[#C06B1A]" />
          </Link>

          <button
            type="button"
            id="tenant-logout-btn"
            onClick={handleLogout}
            className="flex items-center space-x-1.5 text-xs text-[#9E2A2B] hover:text-[#7A1E1F] font-bold bg-[#FDECEC] px-3 py-1.5 rounded-xl border border-[#9E2A2B]/20 transition-colors"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-8">
        {children}
      </main>
    </div>
  );
}
