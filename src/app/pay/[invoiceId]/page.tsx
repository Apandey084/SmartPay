"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  CreditCard,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Building,
  Smartphone,
  ArrowRight,
  ShieldCheck,
  FileText,
  Copy,
  Check,
} from "lucide-react";

export default function DeepPaymentPage() {
  const params = useParams();
  const invoiceId = params.invoiceId as string;
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [utrNumber, setUtrNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!invoiceId) return;

    fetch(`/api/invoices/${invoiceId}/public`)
      .then((res) => {
        if (!res.ok) throw new Error("Rent invoice not found");
        return res.json();
      })
      .then((data) => {
        if (!data || !data.id) {
          throw new Error("Invoice details could not be retrieved");
        }
        setCycle(data);
      })
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [invoiceId]);

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanUtr = utrNumber.trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      setSubmitError("Please enter a valid 12-digit numeric Bank Reference / UTR Number");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/invoices/${cycle.id}/submit-utr`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          utrNumber: cleanUtr,
          amountPaid: cycle.balanceDue > 0 ? cycle.balanceDue : cycle.amountDue,
          notes: notes.trim() || undefined,
        }),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Failed to submit UTR reference");
      }

      setSubmitSuccess(true);
      setCycle((prev: any) => ({
        ...prev,
        paymentStatus: "VERIFICATION_PENDING",
      }));
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-[#C06B1A] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-medium text-[#736152]">Loading SmartPay Payment Portal...</p>
        </div>
      </div>
    );
  }

  if (error || !cycle) {
    return (
      <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#F5EDE0] rounded-2xl p-8 text-center shadow-lg">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h2 className="font-serif text-2xl font-bold text-[#1C1209] mb-2">Invoice Not Found</h2>
          <p className="text-sm text-[#736152] mb-6">{error || "This rent invoice is invalid or has expired."}</p>
          <button
            onClick={() => router.push("/login?role=TENANT")}
            className="w-full py-3 bg-[#C06B1A] hover:bg-[#A85810] text-white font-bold rounded-xl transition-all shadow-md"
          >
            Go to Tenant Portal
          </button>
        </div>
      </div>
    );
  }

  const effectiveDue = cycle.balanceDue > 0 ? cycle.balanceDue : cycle.amountDue;
  const upiVpa = cycle.owner?.upiId || "";
  const upiName = cycle.owner?.upiDisplayName || cycle.owner?.name || "SmartPay Property";
  const isUpiConfigured = Boolean(cycle.owner?.isOwnerUpiConfigured && cycle.upiIntent?.upiUri);
  const upiUri = cycle.upiIntent?.upiUri || "";

  const handleCopyUpi = () => {
    if (!upiVpa) return;
    navigator.clipboard.writeText(upiVpa);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const isPaid = cycle.paymentStatus === "PAID";
  const isPendingVerify = cycle.paymentStatus === "VERIFICATION_PENDING";

  return (
    <div className="min-h-screen bg-[#FFF8F2] py-10 px-4 flex flex-col justify-center items-center">
      <div className="max-w-lg w-full bg-white border border-[#F5EDE0] rounded-3xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#1C1209] text-white p-6 sm:p-8 text-center relative">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C06B1A]/20 border border-[#C06B1A]/40 text-[#E8C98A] text-xs font-bold tracking-wider uppercase mb-3">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C06B1A]" />
            Direct UPI Protocol
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white mb-1">SmartPay Rent Checkout</h1>
          <p className="text-xs sm:text-sm text-[#E8C98A]">
            Zero-commission settlement directly to {upiName}
          </p>
        </div>

        {/* Invoice Summary Card */}
        <div className="p-6 sm:p-8">
          <div className="bg-[#FFF8F2] border border-[#F5EDE0] rounded-2xl p-5 mb-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-[#736152] font-semibold">Tenant & Unit</span>
                <h3 className="font-serif text-lg font-bold text-[#1C1209]">
                  {cycle.tenant?.name || "Tenant"}
                </h3>
                <p className="text-xs text-[#736152] flex items-center gap-1 mt-0.5">
                  <Building className="w-3.5 h-3.5 text-[#C06B1A]" />
                  {cycle.tenant?.roomNo || "Room"} &bull; Period: {cycle.billingPeriod}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs uppercase tracking-wider text-[#736152] font-semibold">Status</span>
                <div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold mt-1 ${
                      isPaid
                        ? "bg-emerald-100 text-emerald-800"
                        : isPendingVerify
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {cycle.paymentStatus}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F5EDE0] flex justify-between items-baseline">
              <div>
                <span className="text-xs text-[#736152]">Amount Due:</span>
                {cycle.lateFeeAmount > 0 && (
                  <span className="block text-[11px] text-rose-600 font-semibold">
                    (Includes ₹{cycle.lateFeeAmount} late fee)
                  </span>
                )}
              </div>
              <span className="text-2xl sm:text-3xl font-bold text-[#1C1209] tabular-nums">
                ₹{effectiveDue.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          {/* Payment Actions */}
          {isPaid ? (
            <div className="text-center py-6">
              <CheckCircle2 className="w-16 h-16 text-emerald-600 mx-auto mb-3" />
              <h3 className="font-serif text-xl font-bold text-[#1C1209] mb-1">Rent Settled in Full</h3>
              <p className="text-xs text-[#736152] mb-6">Your payment has been verified by the property owner.</p>
              <a
                href={`/api/invoices/${cycle.id}/receipt`}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#1C1209] hover:bg-[#2A1B0E] text-white font-bold rounded-xl transition-all shadow-md text-sm"
              >
                <FileText className="w-4 h-4 text-[#E8C98A]" />
                Download HRA Tax Receipt
              </a>
            </div>
          ) : isPendingVerify || submitSuccess ? (
            <div className="text-center py-6">
              <div className="w-14 h-14 bg-amber-50 border border-amber-200 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8 text-amber-600" />
              </div>
              <h3 className="font-serif text-xl font-bold text-[#1C1209] mb-1">Verification Pending</h3>
              <p className="text-xs text-[#736152] max-w-sm mx-auto mb-6">
                Your 12-digit UTR claim has been received. The owner will confirm bank credit in 1 click.
              </p>
              <a
                href={`/api/invoices/${cycle.id}/receipt`}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-[#C06B1A] text-[#C06B1A] hover:bg-[#FFF8F2] font-bold rounded-xl transition-all text-sm"
              >
                <FileText className="w-4 h-4" />
                View Provisional Receipt
              </a>
            </div>
          ) : (
            <div>
              {/* Dynamic QR Code & 1-Tap App Payment */}
              {isUpiConfigured ? (
                <>
                  <div className="text-center mb-5">
                    <div className="p-4 bg-white border-2 border-dashed border-[#C06B1A]/40 rounded-2xl inline-block shadow-sm">
                      <QRCodeSVG value={upiUri} size={180} level="M" />
                    </div>
                    <p className="text-xs text-[#736152] mt-2 font-medium">
                      Scan via any UPI App (GPay, PhonePe, Paytm, BHIM)
                    </p>
                  </div>

                  {/* Verified Payee Name + UPI ID Display & Copy Fallback */}
                  <div className="bg-[#FFF8F2] border border-[#E8C98A]/60 rounded-xl p-3.5 mb-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider font-bold text-[#736152]">
                        Verified Payee Details
                      </p>
                      <p className="text-sm font-bold text-[#1C1209] truncate">{upiName}</p>
                      <p className="text-xs font-mono text-[#C06B1A] truncate">{upiVpa}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E8C98A] text-xs font-bold text-[#1C1209] hover:bg-[#F5EDE0] transition-colors"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#C06B1A]" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="mb-6">
                    <a
                      href={upiUri}
                      className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#C06B1A] hover:bg-[#A85810] text-white font-bold rounded-xl transition-all shadow-md text-sm"
                    >
                      <Smartphone className="w-4 h-4" />
                      Pay via UPI App
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>
                </>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 text-center">
                  <p className="text-xs font-semibold text-amber-900">
                    Owner has not configured a verified UPI ID yet. Please contact {upiName} before paying.
                  </p>
                </div>
              )}

              {/* UTR Submission Form */}
              <div className="pt-6 border-t border-[#F5EDE0]">
                <h4 className="text-xs uppercase tracking-wider font-bold text-[#1C1209] mb-2">
                  Step 2: Enter 12-Digit Bank Reference (UTR)
                </h4>
                <p className="text-xs text-[#736152] mb-3">
                  After completing the transfer in your UPI app, paste the 12-digit numeric reference here:
                </p>

                <form onSubmit={handleSubmitUtr} className="space-y-3">
                  <input
                    type="text"
                    maxLength={12}
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 849201746392"
                    className="w-full px-4 py-3 bg-[#FFF8F2] border border-[#F5EDE0] rounded-xl text-base font-bold text-[#1C1209] tracking-widest placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#C06B1A]"
                  />

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional payment note (e.g. Paid via GPay)"
                    className="w-full px-4 py-2.5 bg-[#FFF8F2] border border-[#F5EDE0] rounded-xl text-xs text-[#1C1209] placeholder:text-[#A09388] focus:outline-none focus:ring-2 focus:ring-[#C06B1A]"
                  />

                  {submitError && (
                    <p className="text-xs text-rose-600 font-semibold">{submitError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || utrNumber.length !== 12}
                    className="w-full py-3 bg-[#1C1209] hover:bg-[#2A1B0E] disabled:bg-[#A09388] text-white font-bold rounded-xl transition-all text-sm shadow-sm"
                  >
                    {submitting ? "Submitting..." : "Submit UTR for Verification"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
