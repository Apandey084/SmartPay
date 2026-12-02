"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  QrCode,
  Users,
  FileSpreadsheet,
  CheckCircle2,
  ArrowUpRight,
  Smartphone,
  Receipt,
  BadgePercent,
  Layers,
} from "lucide-react";

export default function HomePage() {
  const [activeActor, setActiveActor] = useState<"owner" | "tenant">("owner");

  return (
    <div className="min-h-screen bg-[#FFF8F2] text-[#1C1209] flex flex-col font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-[#FFF8F2]/95 backdrop-blur-md border-b border-[#E8C98A]">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A] shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif font-bold text-2xl tracking-tight text-[#1C1209]">SmartPay</span>
              <span className="text-[10px] font-bold text-[#C06B1A] uppercase tracking-widest ml-2 px-2 py-0.5 rounded bg-[#F5EDE0] border border-[#E8C98A]">
                Fintech
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center space-x-8 text-[15px] font-medium text-[#4A3728]">
            <a href="#how-it-works" className="hover:text-[#C06B1A] transition-colors">How It Works</a>
            <a href="#capabilities" className="hover:text-[#C06B1A] transition-colors">Capabilities</a>
            <a href="#security" className="hover:text-[#C06B1A] transition-colors">Security</a>
          </nav>

          <div className="flex items-center space-x-3">
            <Link
              href="/login"
              className="text-xs font-semibold px-4 py-2.5 rounded-lg border border-[#C06B1A] text-[#C06B1A] hover:bg-[#F5EDE0] transition-colors"
            >
              Log In
            </Link>
            <Link
              href="/register?role=OWNER"
              className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-[#C06B1A] text-white hover:bg-[#A65912] shadow-sm transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Headlines & CTAs */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-[#F5EDE0] border border-[#E8C98A] text-[#C06B1A] text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-[#C06B1A]" />
              <span>Modern Hospitality & PG Ledger Platform</span>
            </div>

            <h1 className="font-serif font-bold text-4xl sm:text-5xl text-[#1C1209] leading-[1.15] tracking-tight">
              Collect Rent Direct to UPI. Zero Commission.
            </h1>

            <p className="text-[17px] text-[#4A3728] leading-relaxed max-w-2xl">
              Predict late payers with ML, automate WhatsApp reminders, and verify UPI or cash rent in one ledger.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/register?role=OWNER"
                className="inline-flex items-center space-x-2 text-sm font-semibold px-6 py-3.5 rounded-xl bg-[#C06B1A] text-white hover:bg-[#A65912] shadow-sm transition-all"
              >
                <span>Start as Property Owner</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register?role=TENANT"
                className="inline-flex items-center space-x-2 text-sm font-semibold px-6 py-3.5 rounded-xl bg-[#F5EDE0] border border-[#E8C98A] text-[#1C1209] hover:bg-[#E8C98A]/30 transition-all"
              >
                <span>Join via Owner Code</span>
                <ArrowUpRight className="h-4 w-4 text-[#C06B1A]" />
              </Link>
            </div>

            <div className="pt-4 flex items-center space-x-6 text-xs text-[#4A3728]">
              <span className="flex items-center space-x-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
                <span>NPCI Direct Settlement</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
                <span>Zero Intermediary Escrow</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
                <span>Automated Audit Receipts</span>
              </span>
            </div>
          </div>

          {/* Right Column: Live Payment & Risk Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-[#F5EDE0] rounded-2xl border border-[#E8C98A] p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E8C98A]/70">
                <div className="flex items-center space-x-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-[#2E5A4E] animate-pulse" />
                  <span className="text-xs font-semibold text-[#1C1209]">Live Settlement Node</span>
                </div>
                <span className="text-[11px] font-bold text-[#2E5A4E] bg-[#A8C5B5]/40 px-2 py-0.5 rounded-full border border-[#2E5A4E]/20">
                  0% Fee • Direct UPI
                </span>
              </div>

              {/* Payment Beam SVG */}
              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A]/80 p-4">
                <div className="flex items-center justify-between text-xs text-[#4A3728]">
                  <div className="flex items-center space-x-1.5">
                    <Smartphone className="h-4 w-4 text-[#C06B1A]" />
                    <span className="font-semibold text-[#1C1209]">Tenant App</span>
                  </div>
                  <div className="flex-1 mx-3 flex items-center">
                    <div className="w-full h-0.5 bg-gradient-to-r from-[#C06B1A] via-[#E8C98A] to-[#2E5A4E] relative">
                      <div className="absolute right-0 -top-1 h-2 w-2 rounded-full bg-[#2E5A4E]" />
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <Building2 className="h-4 w-4 text-[#2E5A4E]" />
                    <span className="font-semibold text-[#1C1209]">Owner Bank</span>
                  </div>
                </div>
                <p className="text-[11px] text-center text-[#4A3728] mt-2 font-mono">
                  upi://pay?pa=atul@okhdfcbank&pn=SmartPay
                </p>
              </div>

              {/* Room Occupancy Chip */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A]/80 p-3">
                  <span className="text-[11px] text-[#4A3728] block">Room 101 Status</span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="font-serif font-bold text-base text-[#1C1209]">2 / 3 Beds</span>
                    <span className="text-[11px] font-bold text-[#2E5A4E] bg-[#A8C5B5]/40 px-2 py-0.5 rounded">
                      PARTIAL
                    </span>
                  </div>
                </div>

                <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A]/80 p-3">
                  <span className="text-[11px] text-[#4A3728] block">ML Delay Risk</span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="font-serif font-bold text-base text-[#9E2A2B]">63.0%</span>
                    <span className="text-[11px] font-bold text-[#9E2A2B] bg-[#FDECEC] px-2 py-0.5 rounded">
                      HIGH
                    </span>
                  </div>
                </div>
              </div>

              {/* UTR Verification Action */}
              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A]/80 p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#4A3728] tracking-wider block">
                    Pending Verification
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#1C1209] tabular-nums">
                    UTR #794725970914
                  </span>
                  <span className="text-[11px] text-[#4A3728] block mt-0.5">₹12,000 • Rahul K.</span>
                </div>
                <button
                  type="button"
                  className="px-3.5 py-1.5 rounded-lg bg-[#2E5A4E] text-white text-xs font-bold hover:bg-[#24483e] transition-colors shadow-xs"
                >
                  Approve
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Value Strip */}
      <section className="border-y border-[#E8C98A] bg-[#F5EDE0] py-12">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#C06B1A]">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="font-sans font-bold text-lg text-[#1C1209]">Zero Follow-Up Stress</h3>
              <p className="text-[15px] text-[#4A3728] leading-relaxed">
                ML risk-aware WhatsApp & Email reminders dispatched automatically.
              </p>
            </div>

            <div className="space-y-2">
              <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#2E5A4E]">
                <BadgePercent className="h-5 w-5" />
              </div>
              <h3 className="font-sans font-bold text-lg text-[#1C1209]">0% Gateway Fee</h3>
              <p className="text-[15px] text-[#4A3728] leading-relaxed">
                Direct NPCI upi://pay transfer with 12-digit UTR uniqueness guard.
              </p>
            </div>

            <div className="space-y-2">
              <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#C06B1A]">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="font-sans font-bold text-lg text-[#1C1209]">Unified Property Ledger</h3>
              <p className="text-[15px] text-[#4A3728] leading-relaxed">
                Track multi-roommate beds, UPI approvals, and cash rent in real time.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Card Capabilities Grid */}
      <section id="capabilities" className="max-w-7xl mx-auto px-6 py-20 w-full space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="font-serif font-semibold text-3xl text-[#1C1209]">
            Engineered for Scalable Hostels & PGs
          </h2>
          <p className="text-[15px] text-[#4A3728]">
            Complete control over beds, payments, and risk from one modern dashboard.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 space-y-3 hover:border-[#C06B1A] transition-colors">
            <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#C06B1A]">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="font-sans font-bold text-base text-[#1C1209]">ML Delay Prediction</h3>
            <p className="text-[14px] text-[#4A3728] leading-normal">
              Flags Low, Medium, and High-risk payers early before due dates.
            </p>
          </div>

          <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 space-y-3 hover:border-[#C06B1A] transition-colors">
            <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#2E5A4E]">
              <QrCode className="h-5 w-5" />
            </div>
            <h3 className="font-sans font-bold text-base text-[#1C1209]">Direct UPI & Cash</h3>
            <p className="text-[14px] text-[#4A3728] leading-normal">
              QR payment + 12-digit UTR guard + offline cash entry.
            </p>
          </div>

          <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 space-y-3 hover:border-[#C06B1A] transition-colors">
            <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#C06B1A]">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="font-sans font-bold text-base text-[#1C1209]">Room & Bed Matrix</h3>
            <p className="text-[14px] text-[#4A3728] leading-normal">
              Multi-roommate tracking with live Vacant/Partial/Full status.
            </p>
          </div>

          <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 space-y-3 hover:border-[#C06B1A] transition-colors">
            <div className="h-10 w-10 rounded-lg bg-[#FFFDF9] border border-[#E8C98A] flex items-center justify-center text-[#2E5A4E]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="font-sans font-bold text-base text-[#1C1209]">Bulk Excel & Invite Code</h3>
            <p className="text-[14px] text-[#4A3728] leading-normal">
              Import 100+ tenants via .xlsx or onboard via ownerCode.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Dual-Actor Toggle */}
      <section id="how-it-works" className="bg-[#F5EDE0] border-y border-[#E8C98A] py-18">
        <div className="max-w-5xl mx-auto px-6 space-y-8">
          <div className="text-center space-y-4">
            <h2 className="font-serif font-semibold text-3xl text-[#1C1209]">
              How SmartPay Works
            </h2>
            <div className="inline-flex rounded-xl p-1 bg-[#FFFDF9] border border-[#E8C98A]">
              <button
                type="button"
                onClick={() => setActiveActor("owner")}
                className={`px-5 py-2 text-xs font-bold rounded-lg transition-all ${
                  activeActor === "owner"
                    ? "bg-[#C06B1A] text-white shadow-xs"
                    : "text-[#4A3728] hover:text-[#1C1209]"
                }`}
              >
                For Property Owners
              </button>
              <button
                type="button"
                onClick={() => setActiveActor("tenant")}
                className={`px-5 py-2 text-xs font-bold rounded-lg transition-all ${
                  activeActor === "tenant"
                    ? "bg-[#C06B1A] text-white shadow-xs"
                    : "text-[#4A3728] hover:text-[#1C1209]"
                }`}
              >
                For Tenants
              </button>
            </div>
          </div>

          {activeActor === "owner" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  1
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">Set Personal UPI & Rooms</h3>
                <p className="text-[14px] text-[#4A3728]">
                  Configure your bank UPI ID once. Set up room capacities and invite codes.
                </p>
              </div>

              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  2
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">Automate Reminders</h3>
                <p className="text-[14px] text-[#4A3728]">
                  ML engine calculates risk scores and triggers WhatsApp payment links.
                </p>
              </div>

              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  3
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">1-Click UTR Verification</h3>
                <p className="text-[14px] text-[#4A3728]">
                  Match the 12-digit bank reference in 1 click or record offline cash.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  1
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">Enter Owner Invite Code</h3>
                <p className="text-[14px] text-[#4A3728]">
                  Join your PG in seconds using the shareable code provided by your owner.
                </p>
              </div>

              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  2
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">Pay via GPay, PhonePe, Paytm</h3>
                <p className="text-[14px] text-[#4A3728]">
                  Scan dynamic QR or tap direct deep link without extra platform fees.
                </p>
              </div>

              <div className="bg-[#FFFDF9] rounded-xl border border-[#E8C98A] p-6 space-y-3">
                <div className="inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#C06B1A] text-white text-xs font-bold">
                  3
                </div>
                <h3 className="font-sans font-bold text-base text-[#1C1209]">Instant WhatsApp Receipt</h3>
                <p className="text-[14px] text-[#4A3728]">
                  Receive an official digital rent receipt with UTR directly to your WhatsApp.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Security & Trust Footer */}
      <footer id="security" className="bg-[#1C1209] text-[#FFF8F2] pt-16 pb-12 border-t border-[#E8C98A]">
        <div className="max-w-7xl mx-auto px-6 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-10 border-b border-[#4A3728]">
            <div className="flex items-center space-x-3">
              <ShieldCheck className="h-6 w-6 text-[#E8C98A]" />
              <span className="text-sm font-semibold">Direct Bank Settlement</span>
            </div>
            <div className="flex items-center space-x-3">
              <ShieldCheck className="h-6 w-6 text-[#E8C98A]" />
              <span className="text-sm font-semibold">Duplicate UTR Guard (NPCI)</span>
            </div>
            <div className="flex items-center space-x-3">
              <Receipt className="h-6 w-6 text-[#E8C98A]" />
              <span className="text-sm font-semibold">Auto WhatsApp & Email Receipts</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 text-xs text-[#E8C98A]/80">
            <div className="flex items-center space-x-2">
              <span className="font-serif font-bold text-base text-[#FFF8F2]">SmartPay</span>
              <span>© 2026. Warm Luxury Hospitality Fintech.</span>
            </div>
            <div className="flex items-center space-x-6">
              <Link href="/login" className="hover:text-white transition-colors">Portal Login</Link>
              <Link href="/register?role=OWNER" className="hover:text-white transition-colors">Owner Setup</Link>
              <Link href="/register?role=TENANT" className="hover:text-white transition-colors">Tenant Signup</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
