"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DoorClosed,
  Plus,
  Users,
  BedDouble,
  CheckCircle2,
  Edit2,
  Trash2,
  Percent,
} from "lucide-react";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { authFetch } from "@/lib/api";

export default function RoomsPage() {
  const queryClient = useQueryClient();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<any | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    roomNo: "",
    capacity: 2,
    floor: "1st Floor",
  });

  // Fetch Rooms with Live Occupancy
  const { data: roomsResponse, isLoading } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => {
      const res = await authFetch("/api/rooms");
      if (!res.ok) return { data: [], total: 0 };
      return res.json();
    },
  });

  const rooms: any[] = roomsResponse?.data || [];

  // Create Room Mutation
  const createRoomMutation = useMutation({
    mutationFn: async (payload: typeof formData) => {
      const res = await authFetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create room");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setIsAddModalOpen(false);
      setFormData({ roomNo: "", capacity: 2, floor: "1st Floor" });
      setFormError(null);
      setNotice("✓ New room created successfully!");
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      setFormError(err.message);
    },
  });

  // Update Room Mutation
  const updateRoomMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<typeof formData> }) => {
      const res = await authFetch(`/api/rooms/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Failed to update room");
      return resData;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setEditingRoom(null);
      setNotice("✓ Room details updated successfully!");
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      setFormError(err.message);
    },
  });

  // Delete Room Mutation
  const deleteRoomMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/rooms/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete room");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setNotice("✓ Room deleted successfully!");
      setTimeout(() => setNotice(null), 5000);
    },
    onError: (err: any) => {
      alert(`Cannot delete room: ${err.message}`);
    },
  });

  // Aggregated Occupancy Stats
  const totalRooms = rooms.length;
  const totalBeds = rooms.reduce((acc, r) => acc + (r.capacity || 0), 0);
  const occupiedBeds = rooms.reduce((acc, r) => acc + (r.occupiedBeds || 0), 0);
  const vacantBeds = Math.max(0, totalBeds - occupiedBeds);
  const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  return (
    <div className="space-y-8 font-sans selection:bg-[#E8C98A] selection:text-[#1C1209]">
      {/* Top Banner Notice */}
      {notice && (
        <div className="bg-[#A8C5B5]/25 border border-[#2E5A4E]/30 text-[#2E5A4E] px-4 py-3 rounded-xl text-xs flex items-center justify-between shadow-xs">
          <span className="font-medium">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-[#2E5A4E] font-bold text-xs underline">Dismiss</button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#E8C98A]/50">
        <div>
          <h2 className="font-serif font-semibold text-2xl md:text-3xl tracking-tight text-[#1C1209]">
            Rooms & Bed Occupancy Matrix
          </h2>
          <p className="text-xs text-[#4A3728] mt-1">
            Live multi-roommate bed allocation, capacity enforcement, and tenant risk tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Room</span>
        </button>
      </div>

      {/* 5 Uniform KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Total Rooms</span>
            <DoorClosed className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl text-[#1C1209] tabular-nums">{totalRooms}</div>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Total Capacity</span>
            <BedDouble className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl text-[#1C1209] tabular-nums">{totalBeds} Beds</div>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Occupied Beds</span>
            <Users className="h-4 w-4 text-[#1C1209]" />
          </div>
          <div className="font-serif font-bold text-2xl text-[#1C1209] tabular-nums">{occupiedBeds}</div>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Vacant Beds</span>
            <CheckCircle2 className="h-4 w-4 text-[#2E5A4E]" />
          </div>
          <div className="font-serif font-bold text-2xl text-[#2E5A4E] tabular-nums">{vacantBeds}</div>
        </div>

        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-1 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[11px] text-[#4A3728] font-bold uppercase tracking-wider">
            <span>Occupancy Rate</span>
            <Percent className="h-4 w-4 text-[#C06B1A]" />
          </div>
          <div className="font-serif font-bold text-2xl text-[#C06B1A] tabular-nums">{occupancyRate}%</div>
        </div>
      </div>

      {/* Room Cards Grid */}
      {isLoading ? (
        <div className="py-16 text-center text-[#4A3728] text-xs">Loading property rooms & occupancy...</div>
      ) : rooms.length === 0 ? (
        <div className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-12 text-center text-[#4A3728] space-y-3">
          <DoorClosed className="h-12 w-12 mx-auto text-[#C06B1A]/40 mb-2" />
          <h3 className="font-serif font-semibold text-lg text-[#1C1209]">No Rooms Configured</h3>
          <p className="text-xs text-[#4A3728] max-w-sm mx-auto">
            Add your accommodation rooms and bed capacities to begin tracking roommates and occupancy.
          </p>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] text-white text-xs font-bold hover:bg-[#A65912] shadow-xs"
          >
            Add Your First Room
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {rooms.map((room) => {
            const pct = Math.min(100, Math.round((room.occupiedBeds / room.capacity) * 100));
            return (
              <div key={room.id} className="bg-[#F5EDE0] rounded-xl border border-[#E8C98A] p-5 shadow-xs space-y-4 hover:border-[#C06B1A] transition-colors">
                <div className="flex items-center justify-between pb-3 border-b border-[#E8C98A]/60">
                  <div className="flex items-center space-x-2.5">
                    <div className="h-9 w-9 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-[#1C1209] flex items-center justify-center font-serif font-bold text-xs">
                      {room.roomNo.slice(-3)}
                    </div>
                    <div>
                      <h3 className="font-serif font-bold text-base text-[#1C1209]">{room.roomNo}</h3>
                      <span className="text-[11px] text-[#4A3728] block">{room.floor || "General Wing"}</span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    {room.occupancyStatus === "FULL" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1C1209] text-[#FFF8F2]">
                        FULL
                      </span>
                    ) : room.occupancyStatus === "PARTIAL" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FFFDF9] border border-[#C06B1A]/40 text-[#C06B1A]">
                        PARTIAL
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#A8C5B5]/30 border border-[#2E5A4E]/30 text-[#2E5A4E]">
                        VACANT
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoom(room);
                        setFormData({
                          roomNo: room.roomNo,
                          capacity: room.capacity,
                          floor: room.floor || "1st Floor",
                        });
                      }}
                      className="p-1 text-[#4A3728] hover:text-[#C06B1A] transition-colors"
                      title="Edit Room"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete Room ${room.roomNo}?`)) {
                          deleteRoomMutation.mutate(room.id);
                        }
                      }}
                      disabled={room.occupiedBeds > 0}
                      className={`p-1 transition-colors ${
                        room.occupiedBeds > 0
                          ? "text-[#E8C98A] cursor-not-allowed"
                          : "text-[#4A3728] hover:text-[#9E2A2B]"
                      }`}
                      title={room.occupiedBeds > 0 ? "Cannot delete occupied room" : "Delete Room"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bed Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-[#4A3728]">
                    <span className="font-semibold">{room.occupancyLabel}</span>
                    <span className="font-bold tabular-nums">{pct}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#FFFDF9] border border-[#E8C98A] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        room.occupancyStatus === "FULL"
                          ? "bg-[#1C1209]"
                          : room.occupancyStatus === "PARTIAL"
                          ? "bg-[#C06B1A]"
                          : "bg-[#2E5A4E]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Roommate Chips */}
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#4A3728] block">
                    Roommates ({room.roommates.length}/{room.capacity})
                  </span>

                  {room.roommates.length === 0 ? (
                    <div className="py-3 text-center text-xs text-[#4A3728] italic bg-[#FFFDF9] rounded-xl border border-dashed border-[#E8C98A]">
                      All {room.capacity} beds currently vacant.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {room.roommates.map((m: any) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#1C1209]">{m.name}</div>
                            <div className="text-[#4A3728] text-[11px] tabular-nums">
                              {formatCurrency(m.rentAmount)} / mo • Day {m.dueDateDay}
                            </div>
                          </div>

                          <div className="text-right">
                            {m.riskTier === "HIGH_RISK" ? (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FDECEC] text-[#9E2A2B] border border-[#9E2A2B]/20">
                                HIGH
                              </span>
                            ) : m.riskTier === "MEDIUM_RISK" ? (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F5EDE0] text-[#C06B1A] border border-[#C06B1A]/20">
                                MED
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#A8C5B5]/30 text-[#2E5A4E] border border-[#2E5A4E]/20">
                                LOW
                              </span>
                            )}
                            <div className="text-[10px] font-mono text-[#4A3728] mt-0.5 tabular-nums">
                              {(m.delayProbability * 100).toFixed(0)}% delay
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Room Modal */}
      <Dialog
        open={isAddModalOpen || Boolean(editingRoom)}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddModalOpen(false);
            setEditingRoom(null);
            setFormError(null);
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-xl text-[#1C1209]">
            {editingRoom ? `Edit Room: ${editingRoom.roomNo}` : "Create Accommodation Room"}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#4A3728]">
            Configure room identifier, bed capacity, and building wing.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2 font-sans">
          {formError && (
            <div className="p-3 bg-[#FDECEC] border border-[#9E2A2B]/20 text-[#9E2A2B] text-xs rounded-xl">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Room Identifier</label>
            <input
              type="text"
              placeholder="e.g. Room-101 or WingA-204"
              value={formData.roomNo}
              onChange={(e) => setFormData({ ...formData, roomNo: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Bed Capacity</label>
            <input
              type="number"
              min="1"
              max="20"
              value={formData.capacity}
              onChange={(e) => setFormData({ ...formData, capacity: parseInt(e.target.value) || 1 })}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1C1209] mb-1">Floor / Wing</label>
            <input
              type="text"
              placeholder="e.g. 1st Floor, Boys Wing"
              value={formData.floor}
              onChange={(e) => setFormData({ ...formData, floor: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8C98A] bg-[#FFFDF9] text-xs text-[#1C1209] rounded-xl focus:outline-none focus:border-[#C06B1A]"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setIsAddModalOpen(false);
              setEditingRoom(null);
            }}
            className="rounded-xl border-[#E8C98A] text-xs"
          >
            Cancel
          </Button>

          <button
            type="button"
            onClick={() => {
              if (!formData.roomNo.trim()) {
                setFormError("Room number is required.");
                return;
              }
              if (editingRoom) {
                updateRoomMutation.mutate({ id: editingRoom.id, data: formData });
              } else {
                createRoomMutation.mutate(formData);
              }
            }}
            disabled={createRoomMutation.isPending || updateRoomMutation.isPending}
            className="px-4 py-2 rounded-xl bg-[#C06B1A] hover:bg-[#A65912] text-white text-xs font-bold shadow-xs transition-colors"
          >
            {createRoomMutation.isPending || updateRoomMutation.isPending
              ? "Saving..."
              : editingRoom
              ? "Save Changes"
              : "Create Room"}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
