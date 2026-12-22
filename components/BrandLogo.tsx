import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
}

export function BrandLogo({ size = "md", inverted = false }: BrandLogoProps) {
  const iconBox =
    size === "lg"
      ? "h-12 w-12 rounded-2xl"
      : size === "sm"
        ? "h-8 w-8 rounded-xl"
        : "h-10 w-10 rounded-xl";

  const titleClass =
    size === "lg"
      ? "text-xl font-extrabold tracking-tight"
      : size === "sm"
        ? "text-sm font-extrabold tracking-tight"
        : "text-base font-extrabold tracking-tight";

  return (
    <div className="flex items-center gap-3">
      <div
        className={`${iconBox} flex shrink-0 items-center justify-center shadow-sm ${
          inverted
            ? "bg-white/15 text-white ring-1 ring-white/25"
            : "bg-emerald-600 text-white"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={size === "lg" ? "h-7 w-7" : size === "sm" ? "h-4 w-4" : "h-5 w-5"}
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3l7 4v5c0 4.5-3 8.2-7 9-4-.8-7-4.5-7-9V7l7-4z" />
          <path d="M9.5 12.2l1.8 1.8 3.7-4" />
        </svg>
      </div>
      <div className="min-w-0">
        <div
          className={`${titleClass} truncate ${
            inverted ? "text-white" : "text-slate-900"
          }`}
        >
          ABSEN WONGKOTA
        </div>
        <div
          className={`truncate text-xs ${
            inverted ? "text-emerald-100/90" : "text-slate-500"
          }`}
        >
          Daerah Wonogiri Kota
        </div>
      </div>
    </div>
  );
}
