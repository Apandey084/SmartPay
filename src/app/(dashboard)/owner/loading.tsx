import React from "react";

export default function OwnerLoading() {
  return (
    <div className="space-y-6 font-sans animate-pulse">
      <div className="h-8 bg-[#E8C98A]/30 rounded-xl w-64"></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 bg-[#F5EDE0] rounded-xl border border-[#E8C98A]/50 p-5 space-y-3"
          >
            <div className="h-3 bg-[#E8C98A]/40 rounded w-20"></div>
            <div className="h-6 bg-[#E8C98A]/50 rounded w-28"></div>
          </div>
        ))}
      </div>
      <div className="h-72 bg-[#F5EDE0] rounded-xl border border-[#E8C98A]/50"></div>
    </div>
  );
}
