import React from "react";

export default function TenantLoading() {
  return (
    <div className="space-y-6 font-sans animate-pulse">
      <div className="h-8 bg-[#E8C98A]/30 rounded-xl w-56"></div>
      <div className="h-44 bg-[#F5EDE0] rounded-2xl border border-[#E8C98A]/50 p-6 space-y-4">
        <div className="h-4 bg-[#E8C98A]/40 rounded w-32"></div>
        <div className="h-8 bg-[#E8C98A]/50 rounded w-44"></div>
        <div className="h-10 bg-[#C06B1A]/40 rounded-xl w-40"></div>
      </div>
      <div className="h-56 bg-[#F5EDE0] rounded-xl border border-[#E8C98A]/50"></div>
    </div>
  );
}
