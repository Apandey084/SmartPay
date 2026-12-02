import React from "react";
import { Building2 } from "lucide-react";

export default function GlobalLoading() {
  return (
    <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center font-sans">
      <div className="flex flex-col items-center space-y-3">
        <div className="h-10 w-10 rounded-xl bg-[#1C1209] flex items-center justify-center text-[#E8C98A] shadow-sm animate-pulse">
          <Building2 className="h-5 w-5" />
        </div>
        <div className="flex items-center space-x-1.5">
          <div className="h-2 w-2 rounded-full bg-[#C06B1A] animate-bounce [animation-delay:-0.3s]"></div>
          <div className="h-2 w-2 rounded-full bg-[#C06B1A] animate-bounce [animation-delay:-0.15s]"></div>
          <div className="h-2 w-2 rounded-full bg-[#C06B1A] animate-bounce"></div>
        </div>
        <p className="text-xs font-semibold text-[#4A3728] tracking-wide">
          Loading SmartPay...
        </p>
      </div>
    </div>
  );
}
