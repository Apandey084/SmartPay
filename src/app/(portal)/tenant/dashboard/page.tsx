"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import {
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  ExternalLink,
  Copy,
  Check,
  Smartphone,
  ArrowRight,
} from "lucide-react";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils";
import { authFetch } from "@/lib/api";

export default function TenantDashboardPage() {
  const queryClient = useQueryClient();
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [utrNumber, setUtrNumber] = useState("");
  const [payAmount, setPayAmount] = useState<number>(0);
  const [copySuccess, setCopySuccess] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Fetch Current Rent Cycle for the active Tenant
  const { data: cyclesResponse, isLoading } = useQuery({
    queryKey: ["tenant-rent-cycles"],
    queryFn: async () => {
      const res = await authFetch("/api/rent-cycles?limit=1");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  // Fetch Tenant Profile to check Onboarding & Approval Status
  const { data: profileResponse } = useQuery({
    queryKey: ["tenant-profile-status"],
    queryFn: async () => {
      const res = await authFetch("/api/tenants?limit=1");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const tenantProfile = profileResponse?.data?.[0];

  const activeCycle = cyclesResponse?.data?.[0];
  const balanceRemaining = activeCycle
    ? Math.max(0, activeCycle.amountDue - activeCycle.amountPaid)
    : 0;

  // Fetch Dynamic UPI Intent for the active cycle
  const { data: upiIntent, isLoading: isUpiLoading } = useQuery({
    queryKey: ["upi-intent", activeCycle?.id],
    queryFn: async () => {
      if (!activeCycle?.id) return null;
      const res = await authFetch(`/api/payments/upi-intent?rentCycleId=${activeCycle.id}`);
      if (!res.ok) {
        const err = await res.json();
        return { error: err.error || "Failed to load owner UPI intent", isOwnerUpiConfigured: false };
      }
      return res.json();
    },
    enabled: !!activeCycle?.id,
  });

  // Submit UTR Mutation
  const submitUtrMutation = useMutation({
    mutationFn: async () => {
      setSubmissionError(null);
      const cleanUtr = utrNumber.trim();

      if (!/^\d{12}$/.test(cleanUtr)) {
        throw new Error("Bank UTR / UPI Reference must be exactly 12 numeric digits.");
      }

      const res = await authFetch("/api/payments/submit-utr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rentCycleId: activeCycle?.id,
          utrNumber: cleanUtr,
          amountPaid: payAmount || balanceRemaining,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit UTR reference");
      }
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tenant-rent-cycles"] });
      setIsPayModalOpen(false);
      setUtrNumber("");
      setSuccessNotice(
        `UTR ${data.utrNumber} submitted successfully! Your payment is now VERIFICATION PENDING. The property owner has been alerted.`
      );
    },
    onError: (err: any) => {
      setSubmissionError(err.message || "Failed to submit UTR");
    },
  });

  const handleCopyUpi = () => {
    if (upiIntent?.upiId) {
      navigator.clipboard.writeText(upiIntent.upiId);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const isPendingVerification = activeCycle?.paymentStatus === "VERIFICATION_PENDING";
  const isPaid = activeCycle?.paymentStatus === "PAID";

  // Guard: Show Pending Approval State if Tenant is waiting for Owner Approval
  if (tenantProfile && tenantProfile.onboardingStatus !== "APPROVED") {
    return (
      <div className="space-y-6 font-sans">
        <div className="pb-2 border-b border-[#E8C98A]/50">
          <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
            Tenant Rent Portal
          </h2>
          <p className="text-xs text-[#4A3728] mt-1">
            Accommodation profile and payment dashboard.
          </p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-8 text-center max-w-xl mx-auto my-8 shadow-xs space-y-4">
          <div className="h-16 w-16 bg-[#FFFDF9] border border-[#E8C98A] text-[#C06B1A] rounded-full flex items-center justify-center mx-auto shadow-xs">
            <Clock className="h-8 w-8" />
          </div>
          <h3 className="font-serif font-bold text-2xl text-[#1C1209]">Application Pending Owner Approval</h3>
          <p className="text-xs text-[#4A3728] max-w-md mx-auto leading-relaxed">
            Your self-signup request for <strong>{tenantProfile.roomNo || "Room"}</strong> has been registered.
            Your property owner is reviewing your bed allocation. Once approved, your rent invoice,
            live UPI QR code, and receipts will activate automatically here.
          </p>
          <div className="pt-2">
            <span className="inline-flex items-center space-x-2 bg-[#FFFDF9] px-3.5 py-1.5 rounded-xl border border-[#E8C98A] text-xs text-[#1C1209] font-bold">
              <span>Status:</span>
              <span className="font-mono text-[#C06B1A]">{tenantProfile.onboardingStatus}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Title */}
      <div className="pb-2 border-b border-[#E8C98A]/50">
        <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
          My Rent & Quick Pay
        </h2>
        <p className="text-xs text-[#4A3728] mt-1">
          Direct-to-owner digital rent payments via UPI QR, instant mobile intent, and bank UTR verification.
        </p>
      </div>

      {/* Success Notification Banner */}
      {successNotice && (
        <div className="bg-[#A8C5B5]/25 border border-[#2E5A4E]/30 text-[#2E5A4E] p-4 rounded-xl shadow-xs flex items-start space-x-3 text-xs">
          <CheckCircle2 className="h-5 w-5 text-[#2E5A4E] shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-xs text-[#1C1209]">UTR Reference Registered</h4>
            <p className="mt-0.5">{successNotice}</p>
          </div>
          <button
            onClick={() => setSuccessNotice(null)}
            className="text-xs font-bold text-[#2E5A4E] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Verification In Progress Banner */}
      {isPendingVerification && (
        <div className="bg-[#F5EDE0] border border-[#C06B1A] text-[#1C1209] p-5 rounded-xl shadow-xs flex items-start space-x-3 text-xs">
          <Clock className="h-5 w-5 text-[#C06B1A] shrink-0 mt-0.5 animate-pulse" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center space-x-2">
              <h4 className="font-bold text-xs text-[#1C1209]">Payment Verification In Progress</h4>
              <span className="text-[10px] uppercase font-bold bg-[#FFFDF9] border border-[#E8C98A] px-2 py-0.5 rounded text-[#C06B1A]">
                Under Owner Review
              </span>
            </div>
            <p className="text-[11px] text-[#4A3728] leading-relaxed">
              Your 12-digit UTR reference has been forwarded to your property owner for 1-click verification. As soon as
              the owner verifies the credit, your rent invoice will be stamped as PAID and an official receipt will be sent via WhatsApp & Email.
            </p>
          </div>
        </div>
      )}

      {/* Active Rent Due Card */}
      {isLoading ? (
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-12 text-center text-[#4A3728] text-xs">
          Loading active invoice details...
        </div>
      ) : activeCycle ? (
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded uppercase ${
                    isPaid
                      ? "bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/30"
                      : isPendingVerification
                      ? "bg-[#FFFDF9] text-[#C06B1A] border border-[#E8C98A]"
                      : "bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20"
                  }`}
                >
                  {isPaid
                    ? "Settled & Paid"
                    : isPendingVerification
                    ? "Verification Pending"
                    : `Payment ${activeCycle.paymentStatus}`}
                </span>
                <span className="text-xs text-[#4A3728] font-medium">Cycle: {activeCycle.billingPeriod}</span>
              </div>

              <div className="font-serif font-bold text-4xl sm:text-5xl text-[#1C1209] tracking-tight tabular-nums">
                {formatCurrency(balanceRemaining)}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#4A3728]">
                <span className="flex items-center space-x-1">
                  <Calendar className="h-3.5 w-3.5 text-[#C06B1A]" />
                  <span>Due Date: {formatDate(activeCycle.dueDate)}</span>
                </span>
                <span>•</span>
                <span>Room: {activeCycle.tenant?.roomNo || "Room-101"}</span>
                <span>•</span>
                <span>Billed: {formatCurrency(activeCycle.amountDue)}</span>
                {activeCycle.amountPaid > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-[#2E5A4E] font-bold">
                      Paid: {formatCurrency(activeCycle.amountPaid)}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:items-end gap-2">
              {isPaid ? (
                <div className="flex items-center space-x-2 text-[#2E5A4E] font-bold bg-[#A8C5B5]/30 px-4 py-2.5 rounded-xl border border-[#2E5A4E]/30 text-xs shadow-xs">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Rent Fully Settled for {activeCycle.billingPeriod}</span>
                </div>
              ) : isPendingVerification ? (
                <button
                  type="button"
                  onClick={() => {
                    setPayAmount(balanceRemaining);
                    setIsPayModalOpen(true);
                  }}
                  className="px-5 py-2.5 rounded-xl border border-[#C06B1A] bg-[#FFFDF9] text-[#C06B1A] hover:bg-[#F5EDE0] text-xs font-bold shadow-xs transition-colors flex items-center space-x-2"
                >
                  <Clock className="h-4 w-4 text-[#C06B1A]" />
                  <span>View Submitted UTR / Resubmit</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPayAmount(balanceRemaining);
                    setSubmissionError(null);
                    setIsPayModalOpen(true);
                  }}
                  className="px-6 py-3 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-2"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Pay Direct to Owner (UPI)</span>
                </button>
              )}
              <p className="text-[11px] text-[#4A3728] flex items-center space-x-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2E5A4E]" />
                <span>Direct NPCI Transfer • Zero intermediary fee</span>
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-12 text-center text-[#4A3728] text-xs">
          No active rent invoices found. Please contact your property manager.
        </div>
      )}

      {/* Pay Now Interactive Modal */}
      <Dialog open={isPayModalOpen} onOpenChange={setIsPayModalOpen}>
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 font-serif text-xl text-[#1C1209]">
            <Smartphone className="h-5 w-5 text-[#C06B1A]" />
            <span>Direct UPI Payment & UTR Verification</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Pay monthly rent directly to your owner&apos;s verified UPI ID and submit your 12-digit UTR reference.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          {/* Summary Box */}
          <div className="bg-[#F5EDE0] p-4 rounded-xl border border-[#E8C98A] grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[#4A3728]">Unit: </span>
              <span className="font-bold text-[#1C1209]">{activeCycle?.tenant?.roomNo || "Room-101"}</span>
            </div>
            <div>
              <span className="text-[#4A3728]">Cycle: </span>
              <span className="font-bold text-[#1C1209]">{activeCycle?.billingPeriod}</span>
            </div>
            <div className="col-span-2 border-t border-[#E8C98A] pt-2 flex justify-between items-center">
              <span className="font-bold text-[#1C1209]">Payable Balance:</span>
              <span className="font-bold text-[#C06B1A] text-base tabular-nums">{formatCurrency(balanceRemaining)}</span>
            </div>
          </div>

          {/* Owner UPI Configuration Check */}
          {upiIntent?.error || (upiIntent && !upiIntent.isOwnerUpiConfigured) ? (
            <div className="bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] p-4 rounded-xl text-xs space-y-1">
              <div className="flex items-center space-x-1.5 font-bold">
                <AlertCircle className="h-4 w-4 text-[#9E2A2B]" />
                <span>Owner UPI ID Not Configured</span>
              </div>
              <p>
                Your property owner has not yet configured their direct UPI payout handle. Please ask them to set up their UPI ID in Settings.
              </p>
            </div>
          ) : isUpiLoading ? (
            <div className="py-8 text-center text-xs text-[#4A3728]">Loading dynamic UPI payment details...</div>
          ) : upiIntent?.upiUri ? (
            <div className="space-y-4">
              {/* Step 1: Scan QR or Click UPI App */}
              <div className="p-4 bg-[#F5EDE0] border border-[#E8C98A] rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1C1209]">
                    Step 1: Scan QR or Open UPI App
                  </span>
                  <span className="text-[10px] font-bold bg-[#A8C5B5]/30 text-[#2E5A4E] px-2 py-0.5 rounded border border-[#2E5A4E]/20">
                    Direct to Owner
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Dynamic QR Code */}
                  <div className="p-3 bg-white rounded-xl shadow-xs border border-[#E8C98A] shrink-0">
                    <QRCodeSVG
                      value={upiIntent.upiUri}
                      size={130}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  {/* Owner UPI Details & Direct Intent Link */}
                  <div className="flex-1 space-y-2 text-center sm:text-left text-xs">
                    <div>
                      <div className="text-[11px] text-[#4A3728]">Verified Payee:</div>
                      <div className="font-bold text-[#1C1209] text-sm">{upiIntent.payeeName}</div>
                    </div>

                    <div>
                      <div className="text-[11px] text-[#4A3728]">Owner UPI Handle:</div>
                      <div className="flex items-center justify-center sm:justify-start space-x-1 mt-0.5">
                        <code className="text-xs font-mono bg-[#FFFDF9] px-2 py-0.5 rounded border border-[#E8C98A] text-[#1C1209] font-bold">
                          {upiIntent.upiId}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="p-1 hover:bg-[#E8C98A]/30 rounded text-[#C06B1A] transition-colors"
                          title="Copy UPI ID"
                        >
                          {copySuccess ? <Check className="h-3.5 w-3.5 text-[#2E5A4E]" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-1">
                      <a
                        href={upiIntent.upiUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#C06B1A] hover:bg-[#A65912] text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Pay via UPI App (GPay / PhonePe / Paytm)</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 2: Submit 12-Digit Bank UTR */}
              <div className="p-4 bg-[#FFFDF9] border border-[#E8C98A] rounded-xl space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1C1209] block">
                  Step 2: Enter 12-Digit Bank UTR Reference
                </span>
                <p className="text-xs text-[#4A3728]">
                  After completing the transfer in your UPI app, enter the 12-digit numeric Reference / UTR Number from your receipt below.
                </p>

                <div className="space-y-2">
                  <div>
                    <label className="text-xs font-bold text-[#1C1209] block mb-1">
                      12-Digit Bank UTR / UPI Reference No. *
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={utrNumber}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, "");
                        setUtrNumber(val);
                        if (submissionError) setSubmissionError(null);
                      }}
                      placeholder="e.g. 432112345678"
                      className="w-full px-3 py-2 text-sm font-mono tracking-widest bg-white border border-[#E8C98A] rounded-xl text-[#1C1209] focus:outline-none focus:border-[#C06B1A]"
                    />
                    <div className="flex justify-between items-center text-[10px] text-[#4A3728] mt-1">
                      <span>Exactly 12 numeric digits</span>
                      <span className={utrNumber.length === 12 ? "text-[#2E5A4E] font-bold" : ""}>
                        {utrNumber.length}/12
                      </span>
                    </div>
                  </div>

                  {submissionError && (
                    <div className="p-2.5 bg-[#FDECEC] border border-[#9E2A2B]/20 rounded-xl text-xs text-[#9E2A2B] flex items-center space-x-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{submissionError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setIsPayModalOpen(false)} className="rounded-xl border-[#E8C98A] text-xs">
            Close
          </Button>
          <button
            type="button"
            onClick={() => submitUtrMutation.mutate()}
            disabled={
              submitUtrMutation.isPending ||
              utrNumber.length !== 12 ||
              !upiIntent?.isOwnerUpiConfigured
            }
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50"
          >
            {submitUtrMutation.isPending ? (
              <span>Submitting Claim...</span>
            ) : (
              <>
                <span>Submit UTR for Verification</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
