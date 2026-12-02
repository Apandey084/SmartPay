"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle,
  Coins,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils";
import { authFetch } from "@/lib/api";

export default function RentCyclesPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // Record Cash Modal state
  const [cashCycle, setCashCycle] = useState<any>(null);
  const [cashAmount, setCashAmount] = useState<number>(0);
  const [cashNote, setCashNote] = useState<string>("");
  const [cashError, setCashError] = useState<string | null>(null);

  // Fetch all Rent Cycles
  const { data: cyclesResponse, isLoading } = useQuery({
    queryKey: ["rent-cycles", statusFilter],
    queryFn: async () => {
      const url = statusFilter === "ALL" ? "/api/rent-cycles" : `/api/rent-cycles?status=${statusFilter}`;
      const res = await authFetch(url);
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  // Record Cash Payment Mutation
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
      setToastType("success");
      setToastMessage(
        status === "PAID"
          ? `✓ Cash payment recorded. Rent cycle marked as PAID. Receipt dispatched via WhatsApp & Email.`
          : `✓ Partial cash payment of ${formatCurrency(data.transaction?.amount || 0)} recorded. Balance remaining: ${formatCurrency(data.rentCycle?.balanceRemaining || 0)}.`
      );
      setTimeout(() => setToastMessage(null), 7000);
    },
    onError: (err: any) => {
      setCashError(err.message || "Failed to record cash payment");
    },
  });

  const cycles = cyclesResponse?.data || [];

  const openCashModal = (cycle: any) => {
    const balance = Math.max(0, cycle.amountDue - cycle.amountPaid);
    setCashCycle(cycle);
    setCashAmount(balance);
    setCashNote("");
    setCashError(null);
  };

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#E8C98A]/50">
        <div>
          <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
            Rent Cycles & Ledger
          </h2>
          <p className="text-xs text-[#4A3728] mt-1">
            Filterable accounting ledger with 1-click UTR approvals and offline cash recording.
          </p>
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1 bg-[#F5EDE0] p-1 rounded-xl border border-[#E8C98A] text-xs font-bold">
          {["ALL", "PENDING", "VERIFICATION_PENDING", "PARTIAL", "PAID"].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === status
                  ? "bg-[#C06B1A] text-white shadow-xs"
                  : "text-[#4A3728] hover:text-[#1C1209]"
              }`}
            >
              {status.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Toast */}
      {toastMessage && (
        <div
          className={`border px-4 py-3 rounded-xl text-xs flex items-center justify-between shadow-xs ${
            toastType === "success"
              ? "bg-[#A8C5B5]/25 border-[#2E5A4E]/30 text-[#2E5A4E]"
              : "bg-[#FDECEC] border-[#9E2A2B]/20 text-[#9E2A2B]"
          }`}
        >
          <div className="flex items-center space-x-2 font-medium">
            <CheckCircle className="h-4 w-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="font-bold text-xs underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Cycles Table Card */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs">
        {isLoading ? (
          <div className="py-12 text-center text-[#4A3728] text-xs">Loading rent cycles...</div>
        ) : cycles.length === 0 ? (
          <div className="py-12 text-center text-[#4A3728] text-xs">
            No rent cycle records found for status &quot;{statusFilter}&quot;.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Tenant & Room</th>
                  <th className="p-3">Billing Period</th>
                  <th className="p-3">Amount Due</th>
                  <th className="p-3">Paid So Far</th>
                  <th className="p-3">Balance</th>
                  <th className="p-3">Due Date</th>
                  <th className="p-3">Risk Tier</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {cycles.map((cycle: any) => {
                  const balance = Math.max(0, cycle.amountDue - cycle.amountPaid);
                  const isPendingOrPartial =
                    cycle.paymentStatus === "PENDING" ||
                    cycle.paymentStatus === "PARTIAL" ||
                    cycle.paymentStatus === "OVERDUE";
                  return (
                    <tr key={cycle.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                      <td className="p-3 font-semibold text-[#1C1209]">
                        <div>{cycle.tenant?.name || "—"}</div>
                        <div className="text-[11px] text-[#4A3728]">{cycle.tenant?.roomNo}</div>
                      </td>
                      <td className="p-3 text-xs text-[#4A3728]">{cycle.billingPeriod}</td>
                      <td className="p-3 font-bold text-[#1C1209] tabular-nums">{formatCurrency(cycle.amountDue)}</td>
                      <td className="p-3 text-[#2E5A4E] font-bold tabular-nums">{formatCurrency(cycle.amountPaid)}</td>
                      <td className="p-3 tabular-nums">
                        {balance > 0 ? (
                          <span className="font-bold text-[#C06B1A]">{formatCurrency(balance)}</span>
                        ) : (
                          <span className="text-[#2E5A4E] font-medium">—</span>
                        )}
                      </td>
                      <td className="p-3 text-xs text-[#4A3728]">{formatDate(cycle.dueDate)}</td>
                      <td className="p-3">
                        {cycle.riskTier === "HIGH_RISK" ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20">
                            HIGH
                          </span>
                        ) : cycle.riskTier === "MEDIUM_RISK" ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20">
                            MED
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
                            LOW
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            cycle.paymentStatus === "PAID"
                              ? "bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20"
                              : cycle.paymentStatus === "PARTIAL"
                              ? "bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20"
                              : cycle.paymentStatus === "VERIFICATION_PENDING"
                              ? "bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/30"
                              : "bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20"
                          }`}
                        >
                          {cycle.paymentStatus?.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {isPendingOrPartial && (
                          <button
                            type="button"
                            onClick={() => openCashModal(cycle)}
                            className="text-xs font-bold h-7 px-2.5 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] hover:bg-[#F5EDE0] inline-flex items-center space-x-1"
                          >
                            <Coins className="h-3.5 w-3.5 text-[#C06B1A]" />
                            <span>Record Cash</span>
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

      {/* Record Cash Payment Modal */}
      <Dialog open={Boolean(cashCycle)} onOpenChange={(open) => !open && setCashCycle(null)}>
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 font-serif text-xl text-[#1C1209]">
            <Coins className="h-5 w-5 text-[#C06B1A]" />
            <span>Record Manual Cash Payment</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Log cash received from <strong>{cashCycle?.tenant?.name || "Tenant"}</strong> for{" "}
            <strong>{cashCycle?.billingPeriod}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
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
              placeholder="e.g. Received at reception."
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
