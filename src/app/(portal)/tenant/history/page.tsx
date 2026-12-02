"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, CheckCircle2, FileText, ArrowDownToLine } from "lucide-react";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils";
import { authFetch } from "@/lib/api";

export default function TenantHistoryPage() {
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);

  // Fetch Tenant's completed transactions and rent cycles
  const { data: cyclesResponse, isLoading } = useQuery({
    queryKey: ["tenant-history"],
    queryFn: async () => {
      const res = await authFetch("/api/rent-cycles?limit=20");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const cycles = cyclesResponse?.data || [];

  const handleDownloadReceipt = (cycle: any) => {
    const paymentMode = cycle.transactions?.[0]?.paymentMethod === "CASH"
      ? "Cash (Handover)"
      : cycle.transactions?.[0]?.paymentMethod === "UPI_DIRECT"
      ? "UPI Direct (Owner QR)"
      : cycle.transactions?.[0]?.paymentMethod === "BANK_TRANSFER"
      ? "Bank Transfer"
      : "UPI (Direct Settlement)";

    const receiptText = `
============================================================
              SMARTPAY OFFICIAL DIGITAL RENT RECEIPT        
============================================================
Receipt No   : RCP-${cycle.id.slice(-8).toUpperCase()}
Date & Time  : ${new Date().toLocaleString("en-IN")}
Tenant Name  : ${cycle.tenant?.name || "Tenant"}
Unit / Room  : ${cycle.tenant?.roomNo || "Room"}
Billing Cycle: ${cycle.billingPeriod}
------------------------------------------------------------
Amount Billed: ${formatCurrency(cycle.amountDue)}
Amount Paid  : ${formatCurrency(cycle.amountPaid)}
Status       : ${cycle.paymentStatus}
Payment Mode : ${paymentMode}
Bank Ref/UTR : ${cycle.transactions?.[0]?.utrNumber || cycle.transactions?.[0]?.transactionRef || `TXN_${cycle.id.slice(-10)}`}
------------------------------------------------------------
Thank you for using SmartPay.
Valid digital acknowledgment under rental agreement terms.
============================================================
`;
    const element = document.createElement("a");
    const file = new Blob([receiptText], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = `SmartPay_Receipt_${cycle.billingPeriod}_${cycle.tenant?.roomNo || "Room"}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      <div className="pb-2 border-b border-[#E8C98A]/50">
        <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
          Payment History & Receipts
        </h2>
        <p className="text-xs text-[#4A3728] mt-1">
          Access your historical accommodation payment statements and download verifiable digital rent receipts.
        </p>
      </div>

      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs">
        {isLoading ? (
          <div className="py-12 text-center text-[#4A3728] text-xs">Loading historical records...</div>
        ) : cycles.length === 0 ? (
          <div className="py-12 text-center text-[#4A3728] text-xs">
            No payment transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Billing Cycle</th>
                  <th className="p-3">Room</th>
                  <th className="p-3">Amount Settled</th>
                  <th className="p-3">Due Date</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {cycles.map((cycle: any) => (
                  <tr key={cycle.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                    <td className="p-3 font-semibold text-[#1C1209]">{cycle.billingPeriod}</td>
                    <td className="p-3 text-xs text-[#4A3728]">{cycle.tenant?.roomNo || "Room"}</td>
                    <td className="p-3 font-bold text-[#2E5A4E] tabular-nums">{formatCurrency(cycle.amountPaid)}</td>
                    <td className="p-3 text-xs text-[#4A3728]">{formatDate(cycle.dueDate)}</td>
                    <td className="p-3">
                      <div className="flex items-center space-x-1.5">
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
                        {cycle.transactions?.[0]?.paymentMethod === "CASH" && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#E8C98A]">
                            CASH
                          </span>
                        )}
                        {cycle.transactions?.[0]?.paymentMethod === "UPI_DIRECT" && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
                            UPI
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      {cycle.amountPaid > 0 ? (
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedReceipt(cycle)}
                            className="px-2.5 py-1 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] hover:bg-[#F5EDE0] text-xs font-semibold inline-flex items-center space-x-1 transition-colors"
                          >
                            <FileText className="h-3 w-3 text-[#C06B1A]" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(cycle)}
                            className="px-2.5 py-1 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] hover:bg-[#F5EDE0] text-xs font-semibold inline-flex items-center space-x-1 transition-colors"
                          >
                            <ArrowDownToLine className="h-3 w-3 text-[#2E5A4E]" />
                            <span>Download</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#4A3728]/60 italic">No receipt</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Digital Receipt Dialog */}
      <Dialog open={Boolean(selectedReceipt)} onOpenChange={(open) => !open && setSelectedReceipt(null)}>
        <DialogHeader>
          <DialogTitle className="text-[#1C1209] font-serif text-xl flex items-center space-x-2">
            <CheckCircle2 className="h-5 w-5 text-[#2E5A4E]" />
            <span>Digital Rent Receipt</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Official payment receipt record for period {selectedReceipt?.billingPeriod}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          <div className="border border-[#E8C98A] bg-[#F5EDE0] rounded-xl p-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#4A3728] font-semibold">Receipt No:</span>
              <span className="font-mono font-bold text-[#1C1209]">
                RCP-{selectedReceipt?.id?.slice(-8).toUpperCase()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4A3728] font-semibold">Tenant Name:</span>
              <span className="font-bold text-[#1C1209]">{selectedReceipt?.tenant?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4A3728] font-semibold">Room Assigned:</span>
              <span className="font-bold text-[#1C1209]">{selectedReceipt?.tenant?.roomNo}</span>
            </div>
            <div className="flex justify-between border-t border-[#E8C98A] pt-2">
              <span className="text-[#4A3728] font-semibold">Amount Settled:</span>
              <span className="font-serif font-bold text-[#2E5A4E] text-base tabular-nums">
                {formatCurrency(selectedReceipt?.amountPaid || 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4A3728] font-semibold">Reconciliation Status:</span>
              <span className="font-bold text-[#2E5A4E] uppercase">{selectedReceipt?.paymentStatus}</span>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setSelectedReceipt(null)} className="rounded-xl border-[#E8C98A] text-xs">
            Close
          </Button>
          <button
            type="button"
            onClick={() => handleDownloadReceipt(selectedReceipt)}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5"
          >
            <Download className="h-4 w-4" />
            <span>Download Copy</span>
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
