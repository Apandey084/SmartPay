"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Phone, Mail, Home } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";

export default function TenantDetailPage() {
  const params = useParams();
  const tenantId = params.id as string;

  const { data, isLoading } = useQuery({
    queryKey: ["tenant", tenantId],
    queryFn: async () => {
      const res = await fetch(`/api/tenants/${tenantId}`);
      if (!res.ok) throw new Error("Failed to load tenant profile");
      return res.json();
    },
  });

  if (isLoading) {
    return <div className="py-12 text-center text-[#4A3728] text-xs">Loading tenant profile...</div>;
  }

  const tenant = data?.tenant;
  const analytics = data?.analytics;
  const rentCycles = tenant?.rentCycles || [];

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      <Link
        href="/owner/tenants"
        className="inline-flex items-center space-x-1.5 text-xs font-bold text-[#4A3728] hover:text-[#C06B1A] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Tenant Directory</span>
      </Link>

      {/* Tenant Profile Card */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="h-16 w-16 rounded-2xl bg-[#FFFDF9] border border-[#E8C98A] text-[#1C1209] flex items-center justify-center font-serif font-bold text-2xl shadow-xs">
              {tenant?.name?.charAt(0) || "T"}
            </div>
            <div>
              <h2 className="font-serif font-bold text-2xl sm:text-3xl text-[#1C1209]">{tenant?.name}</h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#4A3728] mt-1">
                <span className="flex items-center space-x-1">
                  <Home className="h-3.5 w-3.5 text-[#C06B1A]" />
                  <span>{tenant?.roomNo}</span>
                </span>
                <span>•</span>
                <span className="flex items-center space-x-1">
                  <Phone className="h-3.5 w-3.5 text-[#C06B1A]" />
                  <span>{tenant?.phone}</span>
                </span>
                {tenant?.email && (
                  <>
                    <span>•</span>
                    <span className="flex items-center space-x-1">
                      <Mail className="h-3.5 w-3.5 text-[#C06B1A]" />
                      <span>{tenant?.email}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <span className="self-start sm:self-auto text-xs font-bold px-3 py-1 rounded-full bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
            {tenant?.status}
          </span>
        </div>
      </div>

      {/* Analytics Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-[#4A3728] uppercase tracking-wider">Monthly Rent</div>
          <div className="font-serif font-bold text-2xl text-[#1C1209] tabular-nums mt-1">{formatCurrency(tenant?.rentAmount || 0)}</div>
          <p className="text-[11px] text-[#4A3728]">Due {tenant?.dueDateDay}th of each month</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-[#4A3728] uppercase tracking-wider">Total Billed</div>
          <div className="font-serif font-bold text-2xl text-[#1C1209] tabular-nums mt-1">{formatCurrency(analytics?.totalBilled || 0)}</div>
          <p className="text-[11px] text-[#4A3728]">{analytics?.totalCycles || 0} billing cycles</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-[#4A3728] uppercase tracking-wider">Total Paid</div>
          <div className="font-serif font-bold text-2xl text-[#2E5A4E] tabular-nums mt-1">{formatCurrency(analytics?.totalPaid || 0)}</div>
          <p className="text-[11px] text-[#2E5A4E] font-bold">{analytics?.paidCycles || 0} fully settled</p>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="text-[11px] font-bold text-[#4A3728] uppercase tracking-wider">On-Time Reliability</div>
          <div className="font-serif font-bold text-2xl text-[#C06B1A] tabular-nums mt-1">{analytics?.onTimeRatePercent || 100}%</div>
          <p className="text-[11px] text-[#4A3728]">{analytics?.overdueCycles || 0} overdue records</p>
        </div>
      </div>

      {/* Historical Rent Cycles Table */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs space-y-4">
        <div>
          <h3 className="font-serif font-semibold text-xl text-[#1C1209]">Historical Rent Cycles & Trends</h3>
          <p className="text-xs text-[#4A3728] mt-0.5">All invoices and reconciliation history for this tenant.</p>
        </div>

        {rentCycles.length === 0 ? (
          <div className="py-8 text-center text-[#4A3728] text-xs">No billing cycles recorded yet.</div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Billing Period</th>
                  <th className="p-3">Amount Due</th>
                  <th className="p-3">Amount Paid</th>
                  <th className="p-3">Due Date</th>
                  <th className="p-3">Risk Tier</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {rentCycles.map((cycle: any) => (
                  <tr key={cycle.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                    <td className="p-3 font-semibold text-[#1C1209]">{cycle.billingPeriod}</td>
                    <td className="p-3 tabular-nums">{formatCurrency(cycle.amountDue)}</td>
                    <td className="p-3 text-[#2E5A4E] font-bold tabular-nums">{formatCurrency(cycle.amountPaid)}</td>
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
                            : "bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20"
                        }`}
                      >
                        {cycle.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
