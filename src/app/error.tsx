"use client";

import React, { useEffect } from "react";
import { AlertCircle, RotateCcw, Home } from "lucide-react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[SmartPay Global Error]", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#FFF8F2] flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-[#F5EDE0] rounded-2xl border border-[#E8C98A] p-8 shadow-sm text-center space-y-5">
        <div className="h-12 w-12 rounded-xl bg-[#FDECEC] border border-[#9E2A2B]/20 flex items-center justify-center text-[#9E2A2B] mx-auto">
          <AlertCircle className="h-6 w-6" />
        </div>
        <div>
          <h2 className="font-serif font-bold text-xl text-[#1C1209]">
            Something went wrong
          </h2>
          <p className="text-xs text-[#4A3728] mt-1.5 line-clamp-3">
            {error.message || "An unexpected application error occurred. Please try again."}
          </p>
        </div>
        <div className="flex items-center justify-center space-x-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#C06B1A] text-white text-xs font-bold hover:bg-[#A65912] shadow-xs transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#FFFDF9] border border-[#E8C98A] text-[#1C1209] text-xs font-bold hover:bg-[#E8C98A]/20 transition-colors"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
