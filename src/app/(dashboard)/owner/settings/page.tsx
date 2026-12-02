"use client";

import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QrCode, CheckCircle2, AlertCircle, Save, ShieldCheck } from "lucide-react";
import { authFetch } from "@/lib/api";

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export default function OwnerSettingsPage() {
  const queryClient = useQueryClient();
  const [upiId, setUpiId] = useState("");
  const [upiDisplayName, setUpiDisplayName] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Fetch Owner UPI Settings
  const { data: settingsData, isLoading } = useQuery({
    queryKey: ["owner-upi-settings"],
    queryFn: async () => {
      const res = await authFetch("/api/owner/upi-settings");
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json();
    },
  });

  useEffect(() => {
    if (settingsData) {
      if (settingsData.upiId) setUpiId(settingsData.upiId);
      if (settingsData.upiDisplayName) setUpiDisplayName(settingsData.upiDisplayName);
    }
  }, [settingsData]);

  // Save Settings Mutation
  const saveMutation = useMutation({
    mutationFn: async (payload: { upiId: string; upiDisplayName: string }) => {
      const res = await authFetch("/api/owner/upi-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update UPI settings");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["owner-upi-settings"] });
      setStatusMessage({ type: "success", text: "✓ Direct UPI payout settings updated successfully!" });
      setTimeout(() => setStatusMessage(null), 5000);
    },
    onError: (err: any) => {
      setStatusMessage({ type: "error", text: err.message });
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!UPI_REGEX.test(upiId.trim())) {
      setStatusMessage({
        type: "error",
        text: "Invalid UPI ID. Format must be username@bank (e.g. atul@okhdfcbank or 9876543210@paytm)",
      });
      return;
    }
    saveMutation.mutate({ upiId: upiId.trim(), upiDisplayName: upiDisplayName.trim() });
  };

  return (
    <div className="space-y-8 max-w-3xl font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      <div className="pb-2 border-b border-[#E8C98A]/50">
        <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
          Owner Payout Settings
        </h2>
        <p className="text-xs text-[#4A3728] mt-1">
          Configure your personal UPI Virtual Payment Address (VPA) for zero-commission tenant rent collections.
        </p>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-xs border flex items-center space-x-2 shadow-xs ${
            statusMessage.type === "success"
              ? "bg-[#A8C5B5]/25 border-[#2E5A4E]/30 text-[#2E5A4E]"
              : "bg-[#FDECEC] border-[#9E2A2B]/20 text-[#9E2A2B]"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-[#2E5A4E] shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-[#9E2A2B] shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* UPI Configuration Card */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-[#E8C98A]/60">
          <div className="flex items-center space-x-2">
            <QrCode className="h-5 w-5 text-[#C06B1A]" />
            <h3 className="font-serif font-semibold text-lg text-[#1C1209]">
              Direct-to-Owner UPI Setup
            </h3>
          </div>
          <span
            className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
              settingsData?.isConfigured
                ? "bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/30"
                : "bg-[#FFFDF9] text-[#C06B1A] border border-[#E8C98A]"
            }`}
          >
            {settingsData?.isConfigured ? "Active & Verified" : "Setup Required"}
          </span>
        </div>

        <p className="text-xs text-[#4A3728]">
          When tenants scan the QR code or tap &quot;Pay via UPI&quot;, funds transfer directly to your personal bank account.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">
              Personal UPI VPA / Handle *
            </label>
            <input
              type="text"
              required
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. atul@okhdfcbank or yourphone@paytm"
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] font-mono tracking-wider"
            />
            <p className="text-[11px] text-[#4A3728] mt-1">
              Supported handles: @okhdfcbank, @okaxis, @oksbi, @paytm, @ybl, @ibl, @upi, etc.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">
              Payee Display Name
            </label>
            <input
              type="text"
              value={upiDisplayName}
              onChange={(e) => setUpiDisplayName(e.target.value)}
              placeholder="e.g. Atul Pandey / SmartPay PG"
              className="w-full px-3.5 py-2.5 text-xs border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            />
            <p className="text-[11px] text-[#4A3728] mt-1">
              Name that tenants see on Google Pay, PhonePe, and Paytm before confirming payment.
            </p>
          </div>

          <div className="bg-[#FFFDF9] border border-[#E8C98A] p-4 rounded-xl text-xs text-[#4A3728] space-y-1">
            <div className="font-bold text-[#1C1209] flex items-center space-x-1.5">
              <ShieldCheck className="h-4 w-4 text-[#2E5A4E]" />
              <span>How Verification Works</span>
            </div>
            <p className="leading-relaxed">
              Tenants transfer funds directly to this handle and submit their 12-digit Bank UTR. You confirm credit in your bank app and verify in 1 click on your dashboard.
            </p>
          </div>

          <button
            type="submit"
            disabled={saveMutation.isPending || isLoading}
            className="px-5 py-2.5 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-2 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saveMutation.isPending ? "Saving..." : "Save UPI Settings"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
