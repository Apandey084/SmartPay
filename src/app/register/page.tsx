"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  KeyRound,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Clock,
  AlertCircle,
  Receipt,
  Users,
} from "lucide-react";
import { setAuthToken } from "@/lib/api";

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get("role") === "OWNER" ? "OWNER" : "TENANT";

  const [role, setRole] = useState<"TENANT" | "OWNER">(initialRole);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<boolean>(false);

  useEffect(() => {
    const r = searchParams.get("role");
    if (r === "OWNER" || r === "TENANT") {
      setRole(r);
    }
  }, [searchParams]);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    ownerCode: "",
    roomNo: "Room-101",
    proposedRentAmount: 10000,
    proposedDueDay: 5,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload: any = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role,
      };

      if (role === "TENANT") {
        payload.ownerCode = form.ownerCode.trim().toUpperCase();
        payload.roomNo = form.roomNo.trim();
        payload.proposedRentAmount = Number(form.proposedRentAmount);
        payload.proposedDueDay = Number(form.proposedDueDay);
      }

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || `Registration failed (${res.status})`);
      }

      if (data.token) {
        setAuthToken(data.token);
      }

      if (role === "OWNER") {
        router.replace("/owner/dashboard");
        router.refresh();
      } else {
        if (data.tenant?.onboardingStatus === "PENDING_APPROVAL") {
          setPendingNotice(true);
        } else {
          router.replace("/tenant/dashboard");
          router.refresh();
        }
      }
    } catch (err: any) {
      setError(err.message || "Network error during registration");
    } finally {
      setLoading(false);
    }
  };

  if (pendingNotice) {
    return (
      <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full text-center p-8 border border-[#E8C98A] bg-[#F5EDE0] rounded-2xl shadow-sm space-y-5">
          <div className="h-16 w-16 bg-[#F5EDE0] border border-[#E8C98A] text-[#C06B1A] rounded-full flex items-center justify-center mx-auto shadow-xs">
            <Clock className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h2 className="font-serif font-bold text-2xl text-[#1C1209]">Request Submitted</h2>
            <p className="text-sm text-[#4A3728] leading-relaxed">
              Your profile is pending approval from your property owner. You will receive an automated WhatsApp confirmation once approved.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/login"
              className="inline-flex items-center justify-center w-full px-5 py-3 rounded-xl bg-[#C06B1A] text-white text-xs font-bold hover:bg-[#A65912] transition-colors"
            >
              Return to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF8F2] flex flex-col justify-center py-12 px-6 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <Link href="/" className="inline-flex items-center space-x-2">
          <div className="h-9 w-9 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A]">
            <Building2 className="h-5 w-5" />
          </div>
          <span className="font-serif font-bold text-2xl tracking-tight text-[#1C1209]">SmartPay</span>
        </Link>
        <h2 className="font-serif font-semibold text-2xl text-[#1C1209]">
          {role === "OWNER" ? "Create Owner Account" : "Tenant Self-Signup"}
        </h2>
        <p className="text-xs text-[#4A3728]">
          Already registered?{" "}
          <Link href="/login" className="font-bold text-[#C06B1A] hover:underline">
            Sign In
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="bg-[#F5EDE0] rounded-2xl border border-[#E8C98A] p-8 shadow-sm space-y-6">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#FFFDF9] border border-[#E8C98A]">
            <button
              type="button"
              onClick={() => setRole("OWNER")}
              className={`py-2 text-xs font-bold rounded-lg transition-all ${
                role === "OWNER"
                  ? "bg-[#C06B1A] text-white shadow-xs"
                  : "text-[#4A3728] hover:text-[#1C1209]"
              }`}
            >
              Property Owner
            </button>
            <button
              type="button"
              onClick={() => setRole("TENANT")}
              className={`py-2 text-xs font-bold rounded-lg transition-all ${
                role === "TENANT"
                  ? "bg-[#C06B1A] text-white shadow-xs"
                  : "text-[#4A3728] hover:text-[#1C1209]"
              }`}
            >
              Tenant (with Code)
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] text-xs flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {role === "TENANT" && (
              <div className="p-4 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] space-y-2">
                <label className="block text-xs font-bold text-[#1C1209]">
                  Owner Invite Code (Required)
                </label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-[#C06B1A] absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. SP-ATUL-4829"
                    value={form.ownerCode}
                    onChange={(e) => setForm({ ...form, ownerCode: e.target.value })}
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E8C98A] bg-white text-sm font-mono uppercase tracking-wider text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                  />
                </div>
                <p className="text-[11px] text-[#4A3728]">
                  Obtain this 8-character code from your PG manager or landlord.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Full Name</label>
              <input
                type="text"
                required
                placeholder="Rohan Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#1C1209] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="rohan@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1C1209] mb-1">WhatsApp Phone</label>
                <input
                  type="tel"
                  required
                  placeholder="9876543210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
              />
            </div>

            {role === "TENANT" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-[#1C1209] mb-1">Room No.</label>
                  <input
                    type="text"
                    required
                    placeholder="Room-101"
                    value={form.roomNo}
                    onChange={(e) => setForm({ ...form, roomNo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1C1209] mb-1">Monthly Rent (₹)</label>
                  <input
                    type="number"
                    required
                    value={form.proposedRentAmount}
                    onChange={(e) => setForm({ ...form, proposedRentAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-xs tabular-nums text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1C1209] mb-1">Due Day (1-28)</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    required
                    value={form.proposedDueDay}
                    onChange={(e) => setForm({ ...form, proposedDueDay: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-xs tabular-nums text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#C06B1A] text-white font-bold text-xs hover:bg-[#A65912] shadow-sm transition-all flex items-center justify-center space-x-2 disabled:opacity-50 mt-2"
            >
              <span>{loading ? "Processing..." : role === "OWNER" ? "Launch Owner Account" : "Submit Join Request"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* 3 Concise Highlights */}
          <div className="pt-4 border-t border-[#E8C98A]/70 grid grid-cols-3 gap-2 text-center">
            <div className="space-y-1">
              <ShieldCheck className="h-4 w-4 text-[#2E5A4E] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">0% Fee Direct</span>
              <span className="text-[9px] text-[#4A3728] block">Bank-to-bank</span>
            </div>
            <div className="space-y-1">
              <Receipt className="h-4 w-4 text-[#C06B1A] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">12-Digit Guard</span>
              <span className="text-[9px] text-[#4A3728] block">Anti-fraud UTR</span>
            </div>
            <div className="space-y-1">
              <Users className="h-4 w-4 text-[#2E5A4E] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">Auto Receipts</span>
              <span className="text-[9px] text-[#4A3728] block">WhatsApp instant</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center text-xs">Loading...</div>}>
      <RegisterContent />
    </Suspense>
  );
}
