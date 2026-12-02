"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  RefreshCw,
  BellRing,
  Sparkles,
  QrCode,
  ShieldAlert,
  Check,
  X,
  Coins,
  AlertCircle,
  Download,
  Calendar,
  Mail,
  MessageSquare,
  Clock,
  BedDouble,
  FileSpreadsheet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { authFetch } from "@/lib/api";
import Link from "next/link";

export default function OwnerDashboardPage() {
  const queryClient = useQueryClient();
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<string>("ALL");
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Cash modal state
  const [cashCycle, setCashCycle] = useState<any>(null);
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [cashNote, setCashNote] = useState<string>("");
  const [cashError, setCashError] = useState<string | null>(null);

  // 1. Fetch Owner UPI Settings
  const { data: upiSettings } = useQuery({
    queryKey: ["owner-upi-settings"],
    queryFn: async () => {
      const res = await authFetch("/api/owner/upi-settings");
      if (!res.ok) return { isConfigured: false };
      return res.json();
    },
  });

  // 2. Fetch Pending UTR Claims
  const { data: pendingUtrsData } = useQuery({
    queryKey: ["pending-utrs"],
    queryFn: async () => {
      const res = await authFetch("/api/payments/verify-utr");
      if (!res.ok) return { totalPending: 0, data: [] };
      return res.json();
    },
    refetchInterval: 10000,
  });

  // 3. Mutation: Approve UTR
  const approveUtrMutation = useMutation({
    mutationFn: async (transactionId: string) => {
      const res = await authFetch("/api/payments/verify-utr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId, action: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["pending-utrs"] });
      queryClient.invalidateQueries({ queryKey: ["rent-cycles"] });
      setActionMessage(`✓ UTR ${data.utrNumber} APPROVED! Rent marked PAID & receipt dispatched.`);
      setTimeout(() => setActionMessage(null), 6000);
    },
  });

  // 4. Mutation: Reject UTR
  const rejectUtrMutation = useMutation({
    mutationFn: async ({ transactionId, reason }: { transactionId: string; reason: string }) => {
      const res = await authFetch("/api/payments/verify-utr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId, action: "REJECT", rejectionReason: reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pending-utrs"] });
      queryClient.invalidateQueries({ queryKey: ["rent-cycles"] });
      setActionMessage("✓ UTR claim rejected. Claim lock released for tenant re-submission.");
      setTimeout(() => setActionMessage(null), 6000);
    },
  });

  // 5. Mutation: Record Cash Payment
  const recordCashMutation = useMutation({
    mutationFn: async ({ rentCycleId, amountPaid, notes }: { rentCycleId: string; amountPaid: number; notes?: string }) => {
      const res = await authFetch("/api/payments/record-cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rentCycleId, amountPaid, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record cash payment");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["rent-cycles"] });
      setCashCycle(null);
      setCashAmount(0);
      setCashNote("");
      setCashError(null);
      const status = data.rentCycle?.paymentStatus;
      setActionMessage(
        status === "PAID"
          ? `✓ Cash recorded. ${data.rentCycle?.billingPeriod} marked PAID. Receipt dispatched.`
          : `✓ Partial cash of ${formatCurrency(data.transaction?.amount || 0)} recorded.`
      );
      setTimeout(() => setActionMessage(null), 7000);
    },
    onError: (err: any) => {
      setCashError(err.message);
    },
  });

  // 6. Fetch Rent Cycles
  const { data: cyclesData, isLoading: loadingCycles } = useQuery({
    queryKey: ["rent-cycles"],
    queryFn: async () => {
      const res = await authFetch("/api/rent-cycles?limit=50");
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  // 7. Mutation: Bulk-Generate Rent Cycles with ML Scoring
  const generateCyclesMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/rent-cycles/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingPeriod: "2026-11" }),
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["rent-cycles"] });
      setActionMessage(`✓ Generated ${data.generatedCount || 0} invoices with automated ML risk scoring!`);
      setTimeout(() => setActionMessage(null), 5000);
    },
  });

  // 8. Mutation: Trigger Automated Risk-Aware Reminders
  const cronTriggerMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/cron/send-reminders", {
        method: "POST",
        headers: {
          Authorization: `Bearer smartpay_cron_secret_auth_2026`,
        },
      });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["notification-logs"] });
      setActionMessage(`✓ Automated reminder escalation complete! (${data.sentCount || 0} dispatched)`);
      setTimeout(() => setActionMessage(null), 5000);
    },
  });

  // 9. Fetch Rooms for Occupancy Rate
  const { data: roomsData } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => {
      const res = await authFetch("/api/rooms");
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  // 10. Fetch Notification Audit Logs
  const { data: notifLogsData } = useQuery({
    queryKey: ["notification-logs"],
    queryFn: async () => {
      const res = await authFetch("/api/notifications/logs?limit=8");
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  const rentCycles = cyclesData?.data || [];
  const rooms = roomsData?.data || [];
  const notifLogs = notifLogsData?.data || [];

  // Metrics Calculations
  const totalBilled = rentCycles.reduce((sum: number, c: any) => sum + (c.amountDue || 0), 0);
  const totalCollected = rentCycles.reduce((sum: number, c: any) => sum + (c.amountPaid || 0), 0);
  const totalPending = Math.max(0, totalBilled - totalCollected);
  const highRiskCount = rentCycles.filter((c: any) => c.riskTier === "HIGH_RISK").length;
  const collectionPercent = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  // Occupancy metrics
  const totalBedCapacity = rooms.reduce((sum: number, r: any) => sum + (r.capacity || 0), 0);
  const totalOccupiedBeds = rooms.reduce((sum: number, r: any) => sum + (r.occupiedBeds || 0), 0);
  const occupancyPercent = totalBedCapacity > 0 ? Math.round((totalOccupiedBeds / totalBedCapacity) * 100) : 0;

  // Filtered Spotlight Table
  const filteredCycles = rentCycles.filter((c: any) => {
    if (selectedRiskFilter === "ALL") return true;
    return c.riskTier === selectedRiskFilter;
  });

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Top Bar with Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#E8C98A]/50">
        <div>
          <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
            Portfolio Overview
          </h2>
          <p className="text-xs text-[#4A3728] mt-1">
            Real-time rent tracking, delay risk predictions, and direct UPI settlements.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <a
            href="/api/rent-cycles/export-csv"
            download
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E8C98A] text-xs font-bold text-[#1C1209] hover:bg-[#F5EDE0] transition-colors shadow-xs"
          >
            <Download className="h-3.5 w-3.5 text-[#C06B1A]" />
            <span>Export CSV</span>
          </a>

          <button
            type="button"
            onClick={() => cronTriggerMutation.mutate()}
            disabled={cronTriggerMutation.isPending}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-xs font-bold text-[#1C1209] hover:bg-[#F5EDE0] transition-colors disabled:opacity-50"
          >
            <BellRing className="h-4 w-4 text-[#C06B1A]" />
            <span>{cronTriggerMutation.isPending ? "Dispatching..." : "Send AI Reminders"}</span>
          </button>

          <button
            type="button"
            onClick={() => generateCyclesMutation.mutate()}
            disabled={generateCyclesMutation.isPending}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[#E8C98A]" />
            <span>{generateCyclesMutation.isPending ? "Scoring..." : "Run Monthly Rent"}</span>
          </button>
        </div>
      </div>

      {/* Action Notification Toast/Banner */}
      {actionMessage && (
        <div className="bg-[#A8C5B5]/25 border border-[#2E5A4E]/30 text-[#2E5A4E] px-4 py-3 rounded-xl text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center space-x-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
            <span>{actionMessage}</span>
          </div>
          <button onClick={() => setActionMessage(null)} className="text-[#2E5A4E] font-bold text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Warning Banner: Direct UPI Payout Not Configured */}
      {upiSettings && !upiSettings.isConfigured && (
        <div className="bg-[#F5EDE0] border border-[#C06B1A] text-[#1C1209] p-4 rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-[#FFFDF9] rounded-lg text-[#C06B1A] border border-[#E8C98A]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-[#1C1209]">Setup Direct UPI Payout</h4>
              <p className="text-[11px] text-[#4A3728] mt-0.5">
                Configure your personal UPI ID so tenants can transfer rent directly to your bank account with zero fees.
              </p>
            </div>
          </div>
          <Link
            href="/owner/settings"
            className="px-3.5 py-1.5 bg-[#C06B1A] hover:bg-[#A65912] text-white rounded-lg text-xs font-bold shadow-xs shrink-0"
          >
            Configure UPI →
          </Link>
        </div>
      )}

      {/* Pending UPI Verifications Approval Queue */}
      {pendingUtrsData && pendingUtrsData.totalPending > 0 && (
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E8C98A]/60">
            <div className="flex items-center space-x-2">
              <ShieldAlert className="h-5 w-5 text-[#C06B1A]" />
              <h3 className="font-serif font-semibold text-lg text-[#1C1209]">
                Pending Direct UPI Verifications ({pendingUtrsData.totalPending})
              </h3>
            </div>
            <span className="text-[10px] font-bold text-[#C06B1A] bg-[#FFFDF9] border border-[#E8C98A] px-2.5 py-1 rounded-full animate-pulse">
              1-Click Verification Required
            </span>
          </div>
          <p className="text-xs text-[#4A3728]">
            Tenants paid to your personal UPI ID and submitted 12-digit UTR references. Verify credit in your bank app and approve.
          </p>

          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Tenant & Room</th>
                  <th className="p-3">Claimed Amount</th>
                  <th className="p-3">12-Digit Bank UTR</th>
                  <th className="p-3">Cycle</th>
                  <th className="p-3">Submitted</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {pendingUtrsData.data.map((claim: any) => (
                  <tr key={claim.transactionId} className="hover:bg-[#F5EDE0]/40 transition-colors">
                    <td className="p-3 font-semibold text-[#1C1209]">
                      <div>{claim.tenantName}</div>
                      <div className="text-[11px] text-[#4A3728]">{claim.roomNo}</div>
                    </td>
                    <td className="p-3 font-bold text-[#2E5A4E] tabular-nums">
                      {formatCurrency(claim.amount)}
                    </td>
                    <td className="p-3">
                      <span className="font-mono bg-white px-2 py-0.5 rounded border border-[#E8C98A] text-[#1C1209] font-bold text-xs tracking-wider tabular-nums">
                        {claim.utrNumber || claim.transactionRef}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-[#4A3728]">{claim.billingPeriod}</td>
                    <td className="p-3 text-xs text-[#4A3728]">{formatDate(claim.paidAt)}</td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          type="button"
                          onClick={() => approveUtrMutation.mutate(claim.transactionId)}
                          disabled={approveUtrMutation.isPending}
                          className="bg-[#2E5A4E] hover:bg-[#24483e] text-white text-xs font-bold h-7 px-3 rounded-lg flex items-center space-x-1 shadow-xs transition-colors"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve & Receipt</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const reason = prompt("Enter rejection reason for tenant (e.g., Credit not found in bank statement):");
                            if (reason !== null) {
                              rejectUtrMutation.mutate({ transactionId: claim.transactionId, reason: reason || "Credit not reflected in owner bank account" });
                            }
                          }}
                          disabled={rejectUtrMutation.isPending}
                          className="text-[#9E2A2B] hover:bg-[#FDECEC] border border-[#9E2A2B]/30 text-xs font-bold h-7 px-2.5 rounded-lg flex items-center space-x-1 transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5 Uniform KPI & Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Total Billed</span>
            <DollarSign className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl md:text-3xl text-[#1C1209] tabular-nums">
            {formatCurrency(totalBilled)}
          </div>
          <p className="text-[11px] text-[#4A3728]">Period: 2026-11</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Rent Collected</span>
            <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
          </div>
          <div className="font-serif font-bold text-2xl md:text-3xl text-[#2E5A4E] tabular-nums">
            {formatCurrency(totalCollected)}
          </div>
          <p className="text-[11px] text-[#2E5A4E] font-bold">{collectionPercent}% settled to bank</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Pending Dues</span>
            <TrendingUp className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl md:text-3xl text-[#C06B1A] tabular-nums">
            {formatCurrency(totalPending)}
          </div>
          <p className="text-[11px] text-[#4A3728]">Awaiting verification</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Occupancy Rate</span>
            <BedDouble className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl md:text-3xl text-[#1C1209] tabular-nums">
            {occupancyPercent}%
          </div>
          <p className="text-[11px] text-[#4A3728] font-semibold">
            {totalOccupiedBeds} of {totalBedCapacity} beds filled
          </p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A3728] font-bold uppercase tracking-wider">
            <span>High Risk</span>
            <AlertTriangle className="h-4 w-4 text-[#9E2A2B]" />
          </div>
          <div className="font-serif font-bold text-2xl md:text-3xl text-[#9E2A2B] tabular-nums">
            {highRiskCount}
          </div>
          <p className="text-[11px] text-[#9E2A2B] font-bold">Delay Prob &ge; 65%</p>
        </div>
      </div>

      {/* Cash-Flow Analytics Card */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-[#1C1209] text-sm">Monthly Cash-Flow Analytics</span>
            <p className="text-[11px] text-[#4A3728]">Collected bank settlements vs. outstanding tenant balances</p>
          </div>
          <div className="flex items-center space-x-4 text-xs font-semibold">
            <span className="flex items-center space-x-1 text-[#2E5A4E]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2E5A4E] inline-block" />
              <span>Collected: {formatCurrency(totalCollected)}</span>
            </span>
            <span className="flex items-center space-x-1 text-[#C06B1A]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C06B1A] inline-block" />
              <span>Pending: {formatCurrency(totalPending)}</span>
            </span>
          </div>
        </div>

        {/* Dual Stacked Progress Bar */}
        <div className="w-full bg-[#FFFDF9] border border-[#E8C98A] rounded-full h-4 overflow-hidden flex p-0.5">
          <div
            className="bg-[#2E5A4E] h-full rounded-l-full transition-all duration-500"
            style={{ width: `${Math.min(100, collectionPercent)}%` }}
            title={`Collected: ${collectionPercent}%`}
          />
          <div
            className="bg-[#C06B1A]/80 h-full rounded-r-full transition-all duration-500"
            style={{ width: `${Math.min(100 - collectionPercent, 100)}%` }}
            title={`Pending: ${100 - collectionPercent}%`}
          />
        </div>
      </div>

      {/* Risk Intelligence Spotlight Table */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[#E8C98A]/60">
          <div>
            <h3 className="font-serif font-semibold text-xl text-[#1C1209] flex items-center space-x-2">
              <Sparkles className="h-4 w-4 text-[#C06B1A]" />
              <span>Risk Intelligence Spotlight</span>
            </h3>
            <p className="text-xs text-[#4A3728] mt-0.5">
              Supervised delay classification predicting payment risks per tenant before due date.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center space-x-1 bg-[#FFFDF9] p-1 rounded-xl border border-[#E8C98A] text-xs font-bold">
            {["ALL", "HIGH_RISK", "MEDIUM_RISK", "LOW_RISK"].map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setSelectedRiskFilter(filter)}
                className={`px-3 py-1 rounded-lg transition-all ${
                  selectedRiskFilter === filter
                    ? "bg-[#C06B1A] text-white shadow-xs"
                    : "text-[#4A3728] hover:text-[#1C1209]"
                }`}
              >
                {filter.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>

        {loadingCycles ? (
          <div className="py-8 text-center text-[#4A3728] text-xs">Loading risk intelligence records...</div>
        ) : filteredCycles.length === 0 ? (
          <div className="py-8 text-center text-[#4A3728] text-xs">
            No rent cycles found for filter <strong>{selectedRiskFilter}</strong>. Click{" "}
            <strong>&quot;Run Monthly ML Scoring&quot;</strong> to generate cycles.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Tenant & Room</th>
                  <th className="p-3">Billing Period</th>
                  <th className="p-3">Amount Due</th>
                  <th className="p-3">Delay Prob</th>
                  <th className="p-3">Risk Tier</th>
                  <th className="p-3">Operational Action</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Cash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {filteredCycles.map((cycle: any) => {
                  const prob = (cycle.delayProbability * 100).toFixed(1);
                  return (
                    <tr key={cycle.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                      <td className="p-3 font-semibold text-[#1C1209]">
                        <div>{cycle.tenant?.name || "Tenant"}</div>
                        <div className="text-[11px] text-[#4A3728]">{cycle.tenant?.roomNo || "Room"}</div>
                      </td>
                      <td className="p-3 text-xs text-[#4A3728]">{cycle.billingPeriod}</td>
                      <td className="p-3 font-bold text-[#1C1209] tabular-nums">{formatCurrency(cycle.amountDue)}</td>
                      <td className="p-3 font-mono font-bold text-xs tabular-nums">{prob}%</td>
                      <td className="p-3">
                        {cycle.riskTier === "HIGH_RISK" ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20">
                            HIGH RISK
                          </span>
                        ) : cycle.riskTier === "MEDIUM_RISK" ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20">
                            MEDIUM RISK
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
                            LOW RISK
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-[#4A3728] max-w-xs">
                        {cycle.riskTier === "HIGH_RISK"
                          ? "Early personal manager call & split-payment warning."
                          : cycle.riskTier === "MEDIUM_RISK"
                          ? "WhatsApp prompt with 1-click UPI quick pay."
                          : "Polite upcoming due-date reminder."}
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            cycle.paymentStatus === "PAID"
                              ? "bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20"
                              : cycle.paymentStatus === "PARTIAL"
                              ? "bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20"
                              : "bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20"
                          }`}
                        >
                          {cycle.paymentStatus}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {(cycle.paymentStatus === "PENDING" || cycle.paymentStatus === "PARTIAL" || cycle.paymentStatus === "OVERDUE") && (
                          <button
                            type="button"
                            onClick={() => {
                              const bal = Math.max(0, (cycle.amountDue || 0) - (cycle.amountPaid || 0));
                              setCashCycle(cycle);
                              setCashAmount(bal);
                              setCashNote("");
                              setCashError(null);
                            }}
                            className="text-xs font-bold h-7 px-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] hover:bg-[#F5EDE0] inline-flex items-center space-x-1"
                          >
                            <Coins className="h-3.5 w-3.5 text-[#C06B1A]" />
                            <span>Cash</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Multi-Channel Automated Reminder Audit Timeline */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#E8C98A]/60">
          <div>
            <h3 className="font-serif font-semibold text-lg text-[#1C1209] flex items-center space-x-2">
              <Clock className="h-4 w-4 text-[#C06B1A]" />
              <span>Multi-Channel Reminder Escalation Audit Log</span>
            </h3>
            <p className="text-xs text-[#4A3728] mt-0.5">
              Automated T-3, T-0, and T+3 reminder dispatches via Meta WhatsApp Cloud API and Nodemailer Email.
            </p>
          </div>
          <span className="text-[11px] font-bold text-[#2E5A4E] bg-[#A8C5B5]/25 px-2.5 py-1 rounded-full border border-[#2E5A4E]/30">
            {notifLogs.length} Events Logged
          </span>
        </div>

        {notifLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#4A3728] bg-[#FFFDF9] rounded-xl border border-[#E8C98A]">
            No reminder logs recorded yet. Click <strong>&quot;Send AI Reminders&quot;</strong> in the top bar to trigger the escalation engine.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Tenant & Unit</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Escalation Stage</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Recipient Address</th>
                  <th className="p-3">Sent Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {notifLogs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                    <td className="p-3 font-semibold text-[#1C1209]">
                      <div>{log.rentCycle?.tenant?.name || "Tenant"}</div>
                      <div className="text-[11px] text-[#4A3728]">{log.rentCycle?.tenant?.roomNo || "Room"}</div>
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center space-x-1 font-bold text-[11px] text-[#1C1209]">
                        {log.channel === "WHATSAPP" ? (
                          <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            WhatsApp
                          </span>
                        ) : (
                          <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            Email
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20">
                        {log.stage === "T_MINUS_3"
                          ? "T-3 UPCOMING"
                          : log.stage === "T_ZERO"
                          ? "T-0 DUE TODAY"
                          : log.stage === "T_PLUS_3"
                          ? "T+3 OVERDUE"
                          : log.stage}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          log.status === "SENT"
                            ? "bg-emerald-100 text-emerald-800"
                            : log.status === "MOCKED"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#4A3728]">
                      {log.recipient}
                    </td>
                    <td className="p-3 text-xs text-[#4A3728] tabular-nums">
                      {formatDate(log.sentAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Cash Payment Dialog */}
      <Dialog open={Boolean(cashCycle)} onOpenChange={(open) => !open && setCashCycle(null)}>
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 text-[#1C1209] font-serif text-xl">
            <Coins className="h-5 w-5 text-[#C06B1A]" />
            <span>Record Cash Payment</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Record cash received from <strong>{cashCycle?.tenant?.name}</strong> for cycle{" "}
            <strong>{cashCycle?.billingPeriod}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-3 font-sans">
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="bg-[#F5EDE0] border border-[#E8C98A] rounded-xl p-3">
              <div className="text-[#4A3728] mb-1 font-semibold">Total Due</div>
              <div className="font-bold text-[#1C1209] tabular-nums">{formatCurrency(cashCycle?.amountDue || 0)}</div>
            </div>
            <div className="bg-[#A8C5B5]/20 border border-[#2E5A4E]/30 rounded-xl p-3">
              <div className="text-[#2E5A4E] mb-1 font-semibold">Already Paid</div>
              <div className="font-bold text-[#2E5A4E] tabular-nums">{formatCurrency(cashCycle?.amountPaid || 0)}</div>
            </div>
            <div className="bg-[#F5EDE0] border border-[#C06B1A]/40 rounded-xl p-3">
              <div className="text-[#C06B1A] mb-1 font-semibold">Balance Due</div>
              <div className="font-bold text-[#C06B1A] tabular-nums">
                {formatCurrency(Math.max(0, (cashCycle?.amountDue || 0) - (cashCycle?.amountPaid || 0)))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1.5">
              Cash Amount Handed Over (₹)
            </label>
            <input
              type="number"
              min="1"
              max={Math.max(0, (cashCycle?.amountDue || 0) - (cashCycle?.amountPaid || 0))}
              value={cashAmount}
              onChange={(e) => setCashAmount(Number(e.target.value))}
              className="w-full border border-[#E8C98A] bg-[#FFFDF9] rounded-xl px-3 py-2 text-sm text-[#1C1209] focus:outline-none focus:border-[#C06B1A] tabular-nums"
              placeholder="Enter amount"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1.5">Notes (Optional)</label>
            <textarea
              maxLength={120}
              value={cashNote}
              onChange={(e) => setCashNote(e.target.value)}
              rows={2}
              className="w-full border border-[#E8C98A] bg-[#FFFDF9] rounded-xl px-3 py-2 text-xs text-[#1C1209] resize-none focus:outline-none focus:border-[#C06B1A]"
              placeholder="e.g. Received directly at hostel desk."
            />
          </div>

          {cashError && (
            <div className="flex items-center space-x-2 bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] rounded-xl p-3 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{cashError}</span>
            </div>
          )}

          <p className="text-[11px] text-[#4A3728]">
            An official digital receipt with an audit ID will be dispatched via WhatsApp and Email upon confirmation.
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setCashCycle(null)} className="rounded-xl border-[#E8C98A] text-xs">
            Cancel
          </Button>
          <button
            type="button"
            onClick={() => {
              if (!cashCycle || cashAmount <= 0) {
                setCashError("Please enter a valid amount.");
                return;
              }
              recordCashMutation.mutate({ rentCycleId: cashCycle.id, amountPaid: cashAmount, notes: cashNote || undefined });
            }}
            disabled={recordCashMutation.isPending || cashAmount <= 0}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5"
          >
            {recordCashMutation.isPending ? (
              <><RefreshCw className="h-4 w-4 animate-spin" /><span>Recording...</span></>
            ) : (
              <><Coins className="h-4 w-4" /><span>Confirm Cash Receipt</span></>
            )}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
