"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  Receipt,
  Users,
} from "lucide-react";
import { setAuthToken, clearAuthToken } from "@/lib/api";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoleParam = searchParams.get("role");
  const [role, setRole] = useState<"OWNER" | "TENANT">(
    initialRoleParam === "TENANT" ? "TENANT" : "OWNER"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const r = searchParams.get("role");
    if (r === "OWNER" || r === "TENANT") {
      setRole(r);
    }
  }, [searchParams]);

  const handleRoleChange = (newRole: "OWNER" | "TENANT") => {
    setRole(newRole);
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    // Clear any stale tokens/cookies before fresh login to prevent role bleed
    clearAuthToken();

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password, expectedRole: role }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || `Login failed (${res.status})`);
      }

      if (data.token) {
        setAuthToken(data.token);
      }

      const target = data.redirectUrl || (data.user?.role === "OWNER" ? "/owner/dashboard" : "/tenant/dashboard");
      router.replace(target);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Network error while signing in");
    } finally {
      setLoading(false);
    }
  };

  // Quick 1-click demo login helper using seeded credentials (auto-seeds if missing)
  const handleQuickDemo = async (demoRole: "OWNER" | "TENANT") => {
    setLoading(true);
    setError(null);
    clearAuthToken();
    try {
      const demoEmail = demoRole === "OWNER" ? "owner@smartpay.demo" : "amit@smartpay.demo";
      const demoPassword = demoRole === "OWNER" ? "Owner@1234" : "Tenant@1234";

      const attemptLogin = async () => {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: demoEmail,
            password: demoPassword,
            expectedRole: demoRole,
          }),
        });
        const json = await res.json().catch(() => ({}));
        return { res, json };
      };

      let { res, json: data } = await attemptLogin();

      if (res.status === 401 || res.status === 404) {
        await fetch("/api/auth/demo-seed", { method: "POST" });
        const retry = await attemptLogin();
        res = retry.res;
        data = retry.json;
      }

      if (!res.ok) {
        throw new Error(data.error || `Demo authentication failed (${res.status})`);
      }

      if (data.token) {
        setAuthToken(data.token);
      }
      const target = data.redirectUrl || (demoRole === "OWNER" ? "/owner/dashboard" : "/tenant/dashboard");
      router.replace(target);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Network error during demo login");
    } finally {
      setLoading(false);
    }
  };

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
          Sign In to SmartPay
        </h2>
        <p className="text-xs text-[#4A3728]">
          New property or tenant?{" "}
          <Link href={`/register?role=${role}`} className="font-bold text-[#C06B1A] hover:underline">
            Register Account
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#F5EDE0] rounded-2xl border border-[#E8C98A] p-8 shadow-sm space-y-6">
          {/* Crisp Role Tab Selector */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#FFFDF9] border border-[#E8C98A]">
            <button
              type="button"
              id="role-tab-owner"
              onClick={() => handleRoleChange("OWNER")}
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
              id="role-tab-tenant"
              onClick={() => handleRoleChange("TENANT")}
              className={`py-2 text-xs font-bold rounded-lg transition-all ${
                role === "TENANT"
                  ? "bg-[#C06B1A] text-white shadow-xs"
                  : "text-[#4A3728] hover:text-[#1C1209]"
              }`}
            >
              Tenant
            </button>
          </div>

          {error && (
            <div
              id="login-error-alert"
              className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] text-xs flex items-center space-x-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Email Address</label>
              <input
                id="login-email-input"
                type="email"
                required
                placeholder={role === "OWNER" ? "owner@smartpay.demo" : "amit@smartpay.demo"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-[#1C1209]">Password</label>
              </div>
              <input
                id="login-password-input"
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
              />
            </div>

            <button
              id="login-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-[#C06B1A] text-white font-bold text-xs hover:bg-[#A65912] shadow-sm transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <span>{loading ? "Authenticating..." : `Sign In as ${role === "OWNER" ? "Owner" : "Tenant"}`}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Recruiter / Evaluator 1-Click Demo Mode */}
          <div className="pt-4 border-t border-[#E8C98A] text-center space-y-2.5">
            <div className="flex items-center justify-center space-x-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2E5A4E] animate-ping" />
              <span className="text-xs font-bold text-[#1C1209] uppercase tracking-wider">
                Recruiter & Evaluator Demo Mode
              </span>
            </div>
            <p className="text-[11px] text-[#4A3728]">
              Instant zero-setup access with realistic multi-unit properties and invoices:
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                id="quick-demo-owner-btn"
                onClick={() => handleQuickDemo("OWNER")}
                disabled={loading}
                className="py-2.5 px-3 text-xs font-bold rounded-xl bg-white border-2 border-[#C06B1A] text-[#C06B1A] hover:bg-[#FFF8F2] shadow-xs transition-all flex items-center justify-center space-x-1.5 disabled:opacity-50"
              >
                <span>👑 Try Demo Owner</span>
              </button>
              <button
                type="button"
                id="quick-demo-tenant-btn"
                onClick={() => handleQuickDemo("TENANT")}
                disabled={loading}
                className="py-2.5 px-3 text-xs font-bold rounded-xl bg-white border-2 border-[#2E5A4E] text-[#2E5A4E] hover:bg-[#A8C5B5]/15 shadow-xs transition-all flex items-center justify-center space-x-1.5 disabled:opacity-50"
              >
                <span>🏠 Try Demo Tenant</span>
              </button>
            </div>
          </div>

          {/* 3 Concise Highlights */}
          <div className="pt-3 border-t border-[#E8C98A]/70 grid grid-cols-3 gap-2 text-center">
            <div className="space-y-0.5">
              <ShieldCheck className="h-4 w-4 text-[#2E5A4E] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">0% Fee Direct</span>
            </div>
            <div className="space-y-0.5">
              <Receipt className="h-4 w-4 text-[#C06B1A] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">12-Digit Guard</span>
            </div>
            <div className="space-y-0.5">
              <Users className="h-4 w-4 text-[#2E5A4E] mx-auto" />
              <span className="text-[10px] font-bold text-[#1C1209] block">Auto Receipts</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center text-[#1C1209]">Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}
