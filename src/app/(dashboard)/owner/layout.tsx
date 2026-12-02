"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Users,
  Receipt,
  ShieldCheck,
  Building2,
  ExternalLink,
  QrCode,
  DoorClosed,
  Copy,
  Check,
  KeyRound,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { authFetch, clearAuthToken } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/owner/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/owner/rooms", label: "Rooms & Occupancy", icon: DoorClosed },
  { href: "/owner/tenants", label: "Tenants", icon: Users },
  { href: "/owner/rent-cycles", label: "Rent Cycles & Ledger", icon: Receipt },
  { href: "/owner/settings", label: "UPI Payout Setup", icon: QrCode },
];

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [ownerCode, setOwnerCode] = useState<string>("SP-ATUL-2026");
  const [copied, setCopied] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let isMounted = true;
    authFetch("/api/auth/token")
      .then((res) => {
        if (!res.ok) {
          router.replace("/login?role=OWNER");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (!data || !isMounted) return;
        if (data.user?.role === "TENANT") {
          router.replace("/tenant/dashboard");
          return;
        }
        if (data.owner?.ownerCode) {
          setOwnerCode(data.owner.ownerCode);
        }
        setAuthorized(true);
      })
      .catch(() => {
        if (isMounted) router.replace("/login?role=OWNER");
      });

    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(ownerCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLogout = () => {
    clearAuthToken();
    queryClient.clear();
    router.replace("/login?role=OWNER");
  };

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center space-y-4">
          <div className="h-10 w-10 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A] animate-pulse">
            <Building2 className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold text-[#4A3728] tracking-wide">
            Verifying Owner Session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#FFF8F2] font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Rich Espresso Sidebar */}
      <aside className="w-64 bg-[#1C1209] text-[#FFF8F2] flex flex-col justify-between shrink-0 border-r border-[#E8C98A]/30 shadow-md">
        <div>
          {/* Logo & Header */}
          <div className="p-6 border-b border-[#E8C98A]/20 flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-[#FFF8F2] flex items-center justify-center text-[#1C1209] shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif font-bold text-xl tracking-tight text-[#FFF8F2] block">
                SmartPay
              </span>
              <span className="text-[10px] text-[#E8C98A] font-semibold tracking-wider uppercase block">
                Owner Ledger
              </span>
            </div>
          </div>

          {/* 1-Click Copy Invite Code Pill */}
          <div className="p-4 mx-4 my-4 rounded-xl bg-[#4A3728]/40 border border-[#E8C98A]/40 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#E8C98A] uppercase tracking-wider flex items-center space-x-1">
                <KeyRound className="h-3 w-3" />
                <span>Invite Code</span>
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="text-[10px] font-bold text-[#E8C98A] hover:text-white flex items-center space-x-1 bg-[#1C1209]/60 px-2 py-0.5 rounded border border-[#E8C98A]/30 transition-colors"
                title="Copy code to share with new tenants"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#A8C5B5]" />
                    <span className="text-[#A8C5B5]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <p className="font-mono font-bold text-sm text-[#FFF8F2] tracking-wider">
              {ownerCode}
            </p>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all",
                    isActive
                      ? "bg-[#C06B1A] text-white font-bold shadow-xs"
                      : "text-[#FFF8F2]/70 hover:text-white hover:bg-[#4A3728]/40"
                  )}
                >
                  <Icon className={cn("h-4 w-4", isActive ? "text-white" : "text-[#E8C98A]")} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-[#E8C98A]/20 space-y-3">
          <div className="bg-[#4A3728]/30 p-3 rounded-xl border border-[#E8C98A]/20 text-[11px] text-[#FFF8F2]/80 space-y-1">
            <div className="flex items-center space-x-1.5 font-bold text-[#A8C5B5]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#A8C5B5]" />
              <span>ML Risk Classifier Active</span>
            </div>
            <p className="text-[10px] text-[#FFF8F2]/60">FastAPI Port 8001</p>
          </div>

          <Link
            href="/tenant/dashboard"
            className="flex items-center justify-between px-3 py-2 text-xs font-medium text-[#E8C98A] hover:text-white hover:bg-[#4A3728]/40 rounded-xl transition-colors border border-[#E8C98A]/30"
          >
            <span>Tenant Rent Portal</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            id="owner-logout-btn"
            onClick={handleLogout}
            className="w-full flex items-center justify-center space-x-2 px-3 py-2 text-xs font-bold text-[#FFF8F2]/80 hover:text-white hover:bg-[#9E2A2B]/40 rounded-xl transition-colors border border-[#E8C98A]/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#FFF8F2]">
        <header className="h-16 border-b border-[#E8C98A] bg-[#FFF8F2]/90 backdrop-blur-md sticky top-0 z-30 px-8 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="font-serif font-bold text-base text-[#1C1209]">Property Owner Ledger</span>
          </div>
          <div className="flex items-center space-x-3">
            <span className="text-[11px] font-mono font-bold bg-[#F5EDE0] text-[#C06B1A] px-2.5 py-1 rounded-lg border border-[#E8C98A]">
              Code: {ownerCode}
            </span>
            <span className="text-[11px] font-bold bg-[#A8C5B5]/30 text-[#2E5A4E] px-2.5 py-1 rounded-lg border border-[#2E5A4E]/20">
              Verified Node
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-[#9E2A2B] hover:text-[#7A1E1F] font-bold flex items-center space-x-1 ml-2 px-2.5 py-1 rounded-lg hover:bg-[#FDECEC] transition-colors"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <div className="flex-1 p-6 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
