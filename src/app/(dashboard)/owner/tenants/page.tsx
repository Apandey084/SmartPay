"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  UserPlus,
  Search,
  Upload,
  Download,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  Clock,
  DoorClosed,
  AlertCircle,
  FileSpreadsheet,
  Edit2,
  Trash2,
  LogOut,
  Sparkles,
} from "lucide-react";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/utils";
import { authFetch } from "@/lib/api";

export default function TenantsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"ACTIVE" | "PENDING_APPROVAL" | "OFFBOARDED">("ACTIVE");
  const [searchTerm, setSearchTerm] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkResult, setBulkResult] = useState<any | null>(null);
  const [bulkUploading, setBulkUploading] = useState(false);

  // Tenant Action Modals
  const [editingTenant, setEditingTenant] = useState<any | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: "",
    phone: "",
    email: "",
    roomId: "",
    roomNo: "",
    rentAmount: 10000,
    dueDateDay: 5,
  });

  const [approvingTenant, setApprovingTenant] = useState<any | null>(null);
  const [approvalData, setApprovalData] = useState({
    roomId: "",
    roomNo: "",
    rentAmount: 10000,
    dueDateDay: 5,
  });

  // Add Tenant Form State
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    roomNo: "",
    roomId: "",
    rentAmount: 10000,
    dueDateDay: 5,
    leaseStart: new Date().toISOString().slice(0, 10),
  });

  const [formError, setFormError] = useState<string | null>(null);

  // 1. Fetch Owner Profile & Invite Code
  const { data: tokenData } = useQuery({
    queryKey: ["owner-token-profile"],
    queryFn: async () => {
      const res = await authFetch("/api/auth/token");
      if (!res.ok) return null;
      return res.json();
    },
  });

  const ownerCode = tokenData?.owner?.ownerCode || "SP-TEST-6565";

  // 2. Fetch Rooms for allocation dropdowns
  const { data: roomsResponse } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => {
      const res = await authFetch("/api/rooms");
      if (!res.ok) return { data: [] };
      return res.json();
    },
  });

  const rooms: any[] = roomsResponse?.data || [];

  // 3. Fetch Tenants according to Tab & Search
  const { data: tenantsResponse, isLoading } = useQuery({
    queryKey: ["tenants", activeTab, searchTerm],
    queryFn: async () => {
      let url = `/api/tenants?search=${encodeURIComponent(searchTerm)}`;
      if (activeTab === "PENDING_APPROVAL") {
        url += "&onboardingStatus=PENDING_APPROVAL";
      } else if (activeTab === "OFFBOARDED") {
        url += "&lifecycleStatus=OFFBOARDED";
      } else {
        url += "&lifecycleStatus=ACTIVE&onboardingStatus=APPROVED";
      }
      const res = await authFetch(url);
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  const tenants: any[] = tenantsResponse?.data || [];

  // Count pending approvals badge
  const { data: pendingApprovalsResponse } = useQuery({
    queryKey: ["pending-approvals-count"],
    queryFn: async () => {
      const res = await authFetch("/api/tenants?onboardingStatus=PENDING_APPROVAL&limit=100");
      if (!res.ok) return { total: 0 };
      return res.json();
    },
    refetchInterval: 15000,
  });

  const pendingCount = pendingApprovalsResponse?.total || 0;

  // Add Tenant Mutation
  const createTenantMutation = useMutation({
    mutationFn: async (payload: typeof formData) => {
      const res = await authFetch("/api/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create tenant");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setIsAddModalOpen(false);
      setFormData({
        name: "",
        phone: "",
        email: "",
        roomNo: "",
        roomId: "",
        rentAmount: 10000,
        dueDateDay: 5,
        leaseStart: new Date().toISOString().slice(0, 10),
      });
      setFormError(null);
      setNotice("✓ Tenant added and bed allocated successfully!");
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      setFormError(err.message);
    },
  });

  // Edit / Shift Room Mutation
  const updateTenantMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await authFetch(`/api/tenants/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Failed to update tenant");
      return resData;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setEditingTenant(null);
      setNotice(`✓ Tenant updated! Room shifted to ${data.tenant?.roomNo || "new room"}.`);
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      setFormError(err.message);
    },
  });

  // Soft Offboard Mutation
  const offboardMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/tenants/${id}/offboard`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to offboard tenant");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setNotice(`✓ ${data.message || "Tenant offboarded and bed freed successfully!"}`);
      setTimeout(() => setNotice(null), 6000);
    },
    onError: (err: any) => {
      alert(`Offboard failed: ${err.message}`);
    },
  });

  // Hard Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async ({ id, force }: { id: string; force?: boolean }) => {
      const res = await authFetch(`/api/tenants/${id}${force ? "?force=true" : ""}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete tenant");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setNotice("✓ Tenant records permanently deleted.");
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      alert(`Delete error: ${err.message}`);
    },
  });

  // Approve / Reject Tenant Mutation
  const approveMutation = useMutation({
    mutationFn: async (payload: { tenantId: string; action: "APPROVE" | "REJECT"; roomId?: string; roomNo?: string; rentAmount?: number; dueDateDay?: number }) => {
      const res = await authFetch("/api/tenants/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval action failed");
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["tenants"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["pending-approvals-count"] });
      setApprovingTenant(null);
      setNotice(`✓ ${data.message || "Tenant approval processed successfully!"}`);
      setTimeout(() => setNotice(null), 6000);
    },
    onError: (err: any) => {
      setFormError(err.message);
    },
  });

  const handleCopyCode = () => {
    navigator.clipboard.writeText(ownerCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkUploading(true);
    setBulkResult(null);

    const formDataUpload = new FormData();
    formDataUpload.append("file", file);

    try {
      const res = await authFetch("/api/tenants/bulk-import", {
        method: "POST",
        body: formDataUpload,
      });
      const data = await res.json();
      setBulkResult(data);
      if (res.ok) {
        queryClient.invalidateQueries({ queryKey: ["tenants"] });
        queryClient.invalidateQueries({ queryKey: ["rooms"] });
      }
    } catch (err: any) {
      setBulkResult({ error: err.message });
    } finally {
      setBulkUploading(false);
    }
  };

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Notice Banner */}
      {notice && (
        <div className="bg-[#A8C5B5]/25 border border-[#2E5A4E]/30 text-[#2E5A4E] px-4 py-3 rounded-xl text-xs flex items-center justify-between shadow-xs">
          <span className="font-medium">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-[#2E5A4E] font-bold text-xs underline">Dismiss</button>
        </div>
      )}

      {/* Owner Invite Code Banner */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-[#C06B1A] text-xs font-bold uppercase tracking-wider mb-1">
            <Sparkles className="h-4 w-4 text-[#C06B1A]" />
            <span>Shareable Invite Code</span>
          </div>
          <h2 className="font-serif font-bold text-2xl text-[#1C1209]">
            Onboard Tenants via Code
          </h2>
          <p className="text-xs text-[#4A3728] mt-1 max-w-xl">
            Tenants register at <code className="bg-[#FFFDF9] border border-[#E8C98A] px-1.5 py-0.5 rounded text-[#1C1209] font-mono">/register</code> with this code. Submissions appear in your Approval Queue.
          </p>
        </div>

        <div className="flex items-center space-x-3 bg-[#FFFDF9] border border-[#E8C98A] p-3 rounded-xl shadow-xs">
          <span className="font-mono text-xl font-bold tracking-wider text-[#1C1209] px-2 tabular-nums">
            {ownerCode}
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="px-3.5 py-1.5 rounded-lg bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors flex items-center space-x-1"
          >
            {copiedCode ? (
              <>
                <Check className="h-3.5 w-3.5 text-white" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Header & Main Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#E8C98A]/50">
        <div>
          <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
            Tenant Directory & Lifecycle
          </h2>
          <p className="text-xs text-[#4A3728] mt-1">
            Multi-roommate allocations, Excel bulk onboarding, approval queues, and offboarding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/tenants/template"
            download
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-xs font-bold text-[#4A3728] hover:bg-[#F5EDE0] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Template</span>
          </a>

          <button
            type="button"
            onClick={() => setIsBulkModalOpen(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-xs font-bold text-[#1C1209] hover:bg-[#F5EDE0] transition-colors shadow-xs"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#2E5A4E]" />
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add Tenant</span>
          </button>
        </div>
      </div>

      {/* 3 Tabs + Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="inline-flex rounded-xl p-1 bg-[#F5EDE0] border border-[#E8C98A]">
          <button
            type="button"
            onClick={() => setActiveTab("ACTIVE")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              activeTab === "ACTIVE"
                ? "bg-[#C06B1A] text-white shadow-xs"
                : "text-[#4A3728] hover:text-[#1C1209]"
            }`}
          >
            Active Residents
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("PENDING_APPROVAL")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center space-x-1.5 ${
              activeTab === "PENDING_APPROVAL"
                ? "bg-[#C06B1A] text-white shadow-xs"
                : "text-[#4A3728] hover:text-[#1C1209]"
            }`}
          >
            <span>Approval Queue</span>
            {pendingCount > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${activeTab === "PENDING_APPROVAL" ? "bg-white text-[#C06B1A]" : "bg-[#C06B1A] text-white"}`}>
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("OFFBOARDED")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              activeTab === "OFFBOARDED"
                ? "bg-[#C06B1A] text-white shadow-xs"
                : "text-[#4A3728] hover:text-[#1C1209]"
            }`}
          >
            Offboarded History
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-[#4A3728] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by name, room, phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
          />
        </div>
      </div>

      {/* Tenants Table */}
      <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-6 shadow-xs">
        {isLoading ? (
          <div className="py-12 text-center text-[#4A3728] text-xs">Loading tenant records...</div>
        ) : tenants.length === 0 ? (
          <div className="py-12 text-center text-[#4A3728] text-xs space-y-2">
            <p>No tenants found in <strong>{activeTab.replace("_", " ")}</strong>.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8C98A] bg-[#FFFDF9]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5EDE0] text-[#1C1209] font-bold border-b border-[#E8C98A]">
                <tr>
                  <th className="p-3">Tenant Name</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Assigned Room</th>
                  <th className="p-3">Monthly Rent</th>
                  <th className="p-3">Due Day</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8C98A]/50">
                {tenants.map((t: any) => (
                  <tr key={t.id} className="hover:bg-[#F5EDE0]/30 transition-colors">
                    <td className="p-3 font-semibold text-[#1C1209]">
                      <div>{t.name}</div>
                      <div className="text-[11px] text-[#4A3728] font-mono">{t.email || "No email"}</div>
                    </td>
                    <td className="p-3 text-xs text-[#4A3728] font-mono">{t.phone}</td>
                    <td className="p-3 font-semibold text-[#1C1209]">
                      <span className="bg-[#F5EDE0] px-2 py-0.5 rounded border border-[#E8C98A] text-[11px]">
                        {t.roomNo}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-[#1C1209] tabular-nums">
                      {formatCurrency(t.rentAmount)}
                    </td>
                    <td className="p-3 text-xs text-[#4A3728] tabular-nums">Day {t.dueDateDay}</td>
                    <td className="p-3">
                      {t.onboardingStatus === "PENDING_APPROVAL" ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/30">
                          PENDING
                        </span>
                      ) : t.lifecycleStatus === "OFFBOARDED" ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#4A3728]/10 text-[#4A3728]">
                          OFFBOARDED
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
                          ACTIVE
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      {activeTab === "PENDING_APPROVAL" ? (
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setApprovingTenant(t);
                              setApprovalData({
                                roomId: t.roomId || "",
                                roomNo: t.roomNo || "",
                                rentAmount: t.rentAmount || 10000,
                                dueDateDay: t.dueDateDay || 5,
                              });
                            }}
                            className="bg-[#2E5A4E] hover:bg-[#24483e] text-white px-3 py-1 rounded-lg text-xs font-bold transition-colors"
                          >
                            Review & Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Reject self-signup request from ${t.name}?`)) {
                                approveMutation.mutate({ tenantId: t.id, action: "REJECT" });
                              }
                            }}
                            className="text-[#9E2A2B] hover:bg-[#FDECEC] border border-[#9E2A2B]/30 px-2 py-1 rounded-lg text-xs font-bold transition-colors"
                          >
                            Reject
                          </button>
                        </div>
                      ) : activeTab === "ACTIVE" ? (
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTenant(t);
                              setEditFormData({
                                name: t.name,
                                phone: t.phone,
                                email: t.email || "",
                                roomId: t.roomId || "",
                                roomNo: t.roomNo || "",
                                rentAmount: t.rentAmount,
                                dueDateDay: t.dueDateDay,
                              });
                            }}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#1C1209] hover:bg-[#F5EDE0] inline-flex items-center space-x-1"
                          >
                            <Edit2 className="h-3 w-3 text-[#C06B1A]" />
                            <span>Shift Room</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Soft offboard ${t.name}? Financial records will be preserved and the room bed will be freed.`)) {
                                offboardMutation.mutate(t.id);
                              }
                            }}
                            className="text-xs font-semibold px-2 py-1 rounded-lg border border-[#E8C98A] bg-[#FFFDF9] text-[#C06B1A] hover:bg-[#F5EDE0] inline-flex items-center space-x-1"
                          >
                            <LogOut className="h-3 w-3" />
                            <span>Offboard</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Permanently delete ${t.name}?`)) {
                                deleteMutation.mutate({ id: t.id });
                              }
                            }}
                            className="p-1 text-[#4A3728] hover:text-[#9E2A2B] transition-colors"
                            title="Delete Tenant"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end space-x-2">
                          <span className="text-[11px] text-[#4A3728]">
                            Offboarded {t.offboardedAt ? formatDate(t.offboardedAt) : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Force delete offboarded tenant ${t.name} and cascade all records?`)) {
                                deleteMutation.mutate({ id: t.id, force: true });
                              }
                            }}
                            className="p-1 text-[#4A3728] hover:text-[#9E2A2B] transition-colors"
                            title="Force Cascade Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Tenant Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-[#1C1209]">Add Single Tenant</DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Assign room and bed allocation. Capacity is enforced in real time.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          {formError && (
            <div className="p-3 bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] text-xs rounded-xl">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Full Name</label>
            <input
              type="text"
              required
              placeholder="Rohan Sharma"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">WhatsApp Phone</label>
              <input
                type="tel"
                required
                placeholder="9876543210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Email</label>
              <input
                type="email"
                placeholder="rohan@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Assign to Room</label>
            <select
              value={formData.roomId}
              onChange={(e) => {
                const selected = rooms.find((r) => r.id === e.target.value);
                setFormData({
                  ...formData,
                  roomId: e.target.value,
                  roomNo: selected ? selected.roomNo : formData.roomNo,
                });
              }}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            >
              <option value="">Select Room...</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id} disabled={r.occupancyStatus === "FULL"}>
                  {r.roomNo} ({r.occupiedBeds}/{r.capacity} beds) {r.occupancyStatus === "FULL" ? "- FULL" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Monthly Rent (₹)</label>
              <input
                type="number"
                value={formData.rentAmount}
                onChange={(e) => setFormData({ ...formData, rentAmount: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Due Date Day (1-28)</label>
              <input
                type="number"
                min="1"
                max="28"
                value={formData.dueDateDay}
                onChange={(e) => setFormData({ ...formData, dueDateDay: parseInt(e.target.value) || 5 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setIsAddModalOpen(false)} className="rounded-xl border-[#E8C98A] text-xs">
            Cancel
          </Button>
          <button
            type="button"
            onClick={() => createTenantMutation.mutate(formData)}
            disabled={createTenantMutation.isPending}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors"
          >
            {createTenantMutation.isPending ? "Creating..." : "Save Tenant"}
          </button>
        </DialogFooter>
      </Dialog>

      {/* Bulk Excel Modal */}
      <Dialog open={isBulkModalOpen} onOpenChange={setIsBulkModalOpen}>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-[#1C1209]">Bulk Import Excel Engine</DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Upload .xlsx sheet with 100+ tenants. Batch O(1) deduplication & non-blocking ML scoring.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          <div className="p-6 border-2 border-dashed border-[#E8C98A] bg-[#FFFDF9] rounded-xl text-center space-y-2">
            <Upload className="h-8 w-8 mx-auto text-[#C06B1A]" />
            <div className="text-xs font-semibold text-[#1C1209]">
              Select .xlsx or .csv tenant spreadsheet
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              disabled={bulkUploading}
              className="text-xs text-[#4A3728] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#C06B1A] file:text-white hover:file:bg-[#A65912]"
            />
          </div>

          {bulkUploading && (
            <div className="text-center py-4 text-xs font-bold text-[#C06B1A]">
              Uploading and processing batch records...
            </div>
          )}

          {bulkResult && (
            <div className="p-4 rounded-xl bg-[#F5EDE0] border border-[#E8C98A] space-y-2 text-xs">
              <div className="font-bold text-[#1C1209]">
                Imported: {bulkResult.importedCount} / {bulkResult.totalRows} rows (Server: {bulkResult.processingTimeMs || 0}ms)
              </div>
              {bulkResult.errors?.length > 0 && (
                <div className="text-[11px] text-[#9E2A2B] space-y-0.5">
                  <span className="font-bold">Errors ({bulkResult.errors.length}):</span>
                  {bulkResult.errors.slice(0, 3).map((err: any, idx: number) => (
                    <div key={idx}>Row {err.row}: {err.error}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsBulkModalOpen(false)} className="rounded-xl border-[#E8C98A] text-xs">
            Close
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Edit / Shift Room Modal */}
      <Dialog open={Boolean(editingTenant)} onOpenChange={(open) => !open && setEditingTenant(null)}>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-[#1C1209]">
            Edit / Shift Room: {editingTenant?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Shift roommate to another room with automatic capacity check.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">New Room Assignment</label>
            <select
              value={editFormData.roomId}
              onChange={(e) => {
                const selected = rooms.find((r) => r.id === e.target.value);
                setEditFormData({
                  ...editFormData,
                  roomId: e.target.value,
                  roomNo: selected ? selected.roomNo : editFormData.roomNo,
                });
              }}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            >
              <option value="">Keep Current ({editingTenant?.roomNo})</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id} disabled={r.occupancyStatus === "FULL" && r.id !== editingTenant?.roomId}>
                  {r.roomNo} ({r.occupiedBeds}/{r.capacity} beds) {r.occupancyStatus === "FULL" && r.id !== editingTenant?.roomId ? "- FULL" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Monthly Rent (₹)</label>
              <input
                type="number"
                value={editFormData.rentAmount}
                onChange={(e) => setEditFormData({ ...editFormData, rentAmount: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Due Day</label>
              <input
                type="number"
                min="1"
                max="28"
                value={editFormData.dueDateDay}
                onChange={(e) => setEditFormData({ ...editFormData, dueDateDay: parseInt(e.target.value) || 5 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setEditingTenant(null)} className="rounded-xl border-[#E8C98A] text-xs">
            Cancel
          </Button>
          <button
            type="button"
            onClick={() => updateTenantMutation.mutate({ id: editingTenant.id, data: editFormData })}
            disabled={updateTenantMutation.isPending}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors"
          >
            {updateTenantMutation.isPending ? "Updating..." : "Save & Shift"}
          </button>
        </DialogFooter>
      </Dialog>

      {/* Review & Approve Modal */}
      <Dialog open={Boolean(approvingTenant)} onOpenChange={(open) => !open && setApprovingTenant(null)}>
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-[#1C1209]">
            Approve Tenant: {approvingTenant?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Assign room and confirm rent. Automatically triggers ML risk scoring and first billing cycle.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Assign Room</label>
            <select
              value={approvalData.roomId}
              onChange={(e) => {
                const selected = rooms.find((r) => r.id === e.target.value);
                setApprovalData({
                  ...approvalData,
                  roomId: e.target.value,
                  roomNo: selected ? selected.roomNo : approvalData.roomNo,
                });
              }}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            >
              <option value="">Select Room...</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id} disabled={r.occupancyStatus === "FULL"}>
                  {r.roomNo} ({r.occupiedBeds}/{r.capacity} beds) {r.occupancyStatus === "FULL" ? "- FULL" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Agreed Monthly Rent (₹)</label>
              <input
                type="number"
                value={approvalData.rentAmount}
                onChange={(e) => setApprovalData({ ...approvalData, rentAmount: parseInt(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1C1209] mb-1">Due Day (1-28)</label>
              <input
                type="number"
                min="1"
                max="28"
                value={approvalData.dueDateDay}
                onChange={(e) => setApprovalData({ ...approvalData, dueDateDay: parseInt(e.target.value) || 5 })}
                className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setApprovingTenant(null)} className="rounded-xl border-[#E8C98A] text-xs">
            Cancel
          </Button>
          <button
            type="button"
            onClick={() => {
              approveMutation.mutate({
                tenantId: approvingTenant.id,
                action: "APPROVE",
                roomId: approvalData.roomId || undefined,
                roomNo: approvalData.roomNo || undefined,
                rentAmount: approvalData.rentAmount,
                dueDateDay: approvalData.dueDateDay,
              });
            }}
            disabled={approveMutation.isPending}
            className="px-4 py-2 rounded-xl bg-[#2E5A4E] hover:bg-[#24483e] text-white text-xs font-bold shadow-xs transition-colors"
          >
            {approveMutation.isPending ? "Approving..." : "Confirm & Approve"}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
