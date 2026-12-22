"use client";

import React from "react";
import { CheckCircle2, Clock, HeartPulse, Users, UserX } from "lucide-react";
import { CircularProgress } from "./CircularProgress";
import type { KpiStats } from "@/lib/types";

interface KpiSectionProps {
  kpi: KpiStats;
  subtitle?: string;
}

export function KpiSection({ kpi, subtitle }: KpiSectionProps) {
  const cards = [
    {
      label: "Total Anggota",
      value: kpi.totalAnggota,
      icon: Users,
      cardClass: "border-slate-200 bg-white",
      iconWrap: "bg-slate-100 text-slate-700",
      valueClass: "text-slate-900",
    },
    {
      label: "Hadir",
      value: kpi.hadir,
      icon: CheckCircle2,
      cardClass: "border-emerald-200/80 bg-white",
      iconWrap: "bg-emerald-50 text-emerald-600",
      valueClass: "text-emerald-700",
    },
    {
      label: "Izin",
      value: kpi.izin,
      icon: Clock,
      cardClass: "border-amber-200/80 bg-white",
      iconWrap: "bg-amber-50 text-amber-600",
      valueClass: "text-amber-700",
    },
    {
      label: "Sakit",
      value: kpi.sakit,
      icon: HeartPulse,
      cardClass: "border-rose-200/80 bg-white",
      iconWrap: "bg-rose-50 text-rose-600",
      valueClass: "text-rose-700",
    },
    {
      label: "Alpa",
      value: kpi.alpa,
      icon: UserX,
      cardClass: "border-slate-200 bg-white",
      iconWrap: "bg-slate-100 text-slate-500",
      valueClass: "text-slate-700",
    },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Circular Progress Ring Card */}
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-4">
        <CircularProgress percentage={kpi.persentase} label="Kehadiran" />
        <div className="mt-4 text-center">
          <div className="text-sm font-bold text-slate-900">
            Persentase Hadir
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {subtitle ||
              `${kpi.hadir} dari ${kpi.totalAnggota} anggota tercatat hadir`}
          </p>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-8 xl:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm ${card.cardClass}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  {card.label}
                </span>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconWrap}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className={`mt-4 text-2xl font-extrabold ${card.valueClass}`}>
                {card.value}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
