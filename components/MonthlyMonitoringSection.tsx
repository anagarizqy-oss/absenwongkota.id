"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  Building2,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Clock,
  HeartPulse,
  Home,
  MessageCircle,
  RefreshCw,
  Search,
  UserX,
} from "lucide-react";
import { KATEGORI_USIA_META } from "@/lib/kategori-usia";
import { buildWhatsappUrl } from "@/lib/phone";
import { PaginationControls } from "./PaginationControls";
import type {
  MonthlyAnggotaMonitoringRow,
  MonthlyDashboardStatsPayload,
} from "@/lib/monthly-rekap";
import type { AdminSession } from "@/lib/types";

type FocusStatus = "ALPA" | "IZIN" | "SAKIT" | "HADIR";

const BULAN_INDO = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatBulanIndo(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${BULAN_INDO[m - 1] ?? m} ${y}`;
}

interface MonthlyMonitoringSectionProps {
  admin: AdminSession;
}

export function MonthlyMonitoringSection({
  admin,
}: MonthlyMonitoringSectionProps) {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [bulan, setBulan] = useState<string>(defaultMonth);
  const [refreshTick, setRefreshTick] = useState(0);
  const [stats, setStats] = useState<MonthlyDashboardStatsPayload | null>(null);
  const [error, setError] = useState("");
  const [loadedKey, setLoadedKey] = useState("");

  // Drill-down & filter state untuk tabel monitoring
  const [drillDesaId, setDrillDesaId] = useState<number | null>(
    admin.role === "DESA" ? admin.desaId : null
  );
  const [focusStatus, setFocusStatus] = useState<FocusStatus>("ALPA");
  const [tableDesaId, setTableDesaId] = useState<number>(
    admin.role === "DESA" ? (admin.desaId ?? 0) : 0
  );
  const [tableKelompokId, setTableKelompokId] = useState<number>(
    admin.role === "KELOMPOK" ? (admin.kelompokId ?? 0) : 0
  );
  const [search, setSearch] = useState("");
  const [onlyPositive, setOnlyPositive] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const tableSectionRef = useRef<HTMLDivElement | null>(null);

  const requestKey = `${bulan}|${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/laporan/bulanan-dashboard?bulan=${encodeURIComponent(bulan)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat rekap bulanan.");
        }
        return json as MonthlyDashboardStatsPayload;
      })
      .then((payload) => {
        if (!cancelled) {
          setStats(payload);
          setError("");
          setLoadedKey(requestKey);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat rekap bulanan."
          );
          setLoadedKey(requestKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bulan, requestKey]);

  const jumpToMonitoring = (params: {
    status: FocusStatus;
    desaId?: number;
    kelompokId?: number;
  }) => {
    setFocusStatus(params.status);
    if (params.desaId !== undefined) {
      setTableDesaId(params.desaId);
    } else if (admin.role === "DAERAH") {
      setTableDesaId(0);
    }
    if (params.kelompokId !== undefined) {
      setTableKelompokId(params.kelompokId);
    } else if (admin.role !== "KELOMPOK") {
      setTableKelompokId(0);
    }

    if (params.status !== "HADIR") {
      setOnlyPositive(false);
    }
    setPage(1);

    tableSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const activeDrillDesa = useMemo(
    () => stats?.desaStats.find((d) => d.desaId === drillDesaId) ?? null,
    [stats, drillDesaId]
  );

  const visibleKelompokCards = useMemo(() => {
    if (!stats) return [];
    if (admin.role === "DESA") return stats.kelompokStats;
    if (drillDesaId) {
      return stats.kelompokStats.filter((k) => k.desaId === drillDesaId);
    }
    return [];
  }, [stats, admin.role, drillDesaId]);

  const availableFilterKelompoks = useMemo(() => {
    if (!stats) return [];
    if (!tableDesaId) return stats.kelompokStats;
    return stats.kelompokStats.filter((k) => k.desaId === tableDesaId);
  }, [stats, tableDesaId]);

  const sortedMonitoringRows = useMemo(() => {
    if (!stats) return [];
    const q = search.trim().toLowerCase();

    const filtered = stats.anggotaMonitoring.filter((row) => {
      if (tableDesaId && row.desaId !== tableDesaId) return false;
      if (tableKelompokId && row.kelompokId !== tableKelompokId) return false;
      if (q && !row.nama.toLowerCase().includes(q)) return false;

      if (onlyPositive) {
        if (focusStatus === "ALPA" && row.alpa <= 0) return false;
        if (focusStatus === "IZIN" && row.izin <= 0) return false;
        if (focusStatus === "SAKIT" && row.sakit <= 0) return false;
        if (focusStatus === "HADIR" && row.hadir <= 0) return false;
      }
      return true;
    });

    const getMetric = (r: MonthlyAnggotaMonitoringRow, s: FocusStatus) => {
      if (s === "ALPA") return r.alpa;
      if (s === "IZIN") return r.izin;
      if (s === "SAKIT") return r.sakit;
      return r.hadir;
    };

    return [...filtered].sort((a, b) => {
      const diff = getMetric(b, focusStatus) - getMetric(a, focusStatus);
      if (diff !== 0) return diff;
      const nonHadirA = a.alpa + a.izin + a.sakit;
      const nonHadirB = b.alpa + b.izin + b.sakit;
      if (focusStatus !== "HADIR" && nonHadirB !== nonHadirA) {
        return nonHadirB - nonHadirA;
      }
      return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
    });
  }, [
    stats,
    search,
    tableDesaId,
    tableKelompokId,
    onlyPositive,
    focusStatus,
  ]);

  const scopeLabel =
    admin.role === "DAERAH"
      ? "Seluruh Desa — Daerah Wonogiri Kota"
      : admin.role === "DESA"
        ? `Desa ${admin.desaNama ?? ""}`
        : `Kelompok ${admin.kelompokNama ?? ""}`;

  const monthOptions = stats?.availableMonths ?? [defaultMonth];
  const overall = stats?.overall;

  const statusCards: Array<{
    key: FocusStatus;
    label: string;
    pct: number;
    count: number;
    subtext: string;
    cardCls: string;
    activeRing: string;
    iconBg: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "HADIR",
      label: "Hadir (Bulan Ini)",
      pct: overall?.hadirPct ?? 0,
      count: overall?.hadir ?? 0,
      subtext: `${overall?.hadir ?? 0} dari ${overall?.totalSlot ?? 0} kehadiran`,
      cardCls: "border-emerald-200 bg-emerald-50/50 hover:border-emerald-400",
      activeRing: "ring-2 ring-emerald-500 border-emerald-500",
      iconBg: "bg-emerald-600 text-white",
      icon: <CheckCircle2 className="h-5 w-5" />,
    },
    {
      key: "IZIN",
      label: "Izin (Bulan Ini)",
      pct: overall?.izinPct ?? 0,
      count: overall?.izin ?? 0,
      subtext: `${overall?.izin ?? 0} kali izin tercatat`,
      cardCls: "border-amber-200 bg-amber-50/50 hover:border-amber-400",
      activeRing: "ring-2 ring-amber-500 border-amber-500",
      iconBg: "bg-amber-500 text-white",
      icon: <Clock className="h-5 w-5" />,
    },
    {
      key: "SAKIT",
      label: "Sakit (Bulan Ini)",
      pct: overall?.sakitPct ?? 0,
      count: overall?.sakit ?? 0,
      subtext: `${overall?.sakit ?? 0} kali sakit tercatat`,
      cardCls: "border-rose-200 bg-rose-50/50 hover:border-rose-400",
      activeRing: "ring-2 ring-rose-500 border-rose-500",
      iconBg: "bg-rose-500 text-white",
      icon: <HeartPulse className="h-5 w-5" />,
    },
    {
      key: "ALPA",
      label: "Alpa / Tidak Hadir",
      pct: overall?.alpaPct ?? 0,
      count: overall?.alpa ?? 0,
      subtext: `${overall?.alpa ?? 0} kali tanpa keterangan`,
      cardCls: "border-slate-300 bg-slate-50 hover:border-slate-500",
      activeRing: "ring-2 ring-slate-700 border-slate-700",
      iconBg: "bg-slate-700 text-white",
      icon: <UserX className="h-5 w-5" />,
    },
  ];

  const renderStatusPillButtons = (params: {
    hadirPct: number;
    izinPct: number;
    sakitPct: number;
    alpaPct: number;
    desaId?: number;
    kelompokId?: number;
  }) => (
    <div className="mt-3 grid grid-cols-4 gap-1.5">
      <button
        type="button"
        onClick={() =>
          jumpToMonitoring({
            status: "HADIR",
            desaId: params.desaId,
            kelompokId: params.kelompokId,
          })
        }
        className="group rounded-lg bg-emerald-50 px-1.5 py-1.5 text-center transition hover:bg-emerald-600"
        title="Lihat anggota paling rajin hadir"
      >
        <div className="text-[10px] font-medium text-emerald-700 group-hover:text-white">
          Hadir
        </div>
        <div className="text-xs font-extrabold text-emerald-800 group-hover:text-white">
          {params.hadirPct}%
        </div>
      </button>
      <button
        type="button"
        onClick={() =>
          jumpToMonitoring({
            status: "IZIN",
            desaId: params.desaId,
            kelompokId: params.kelompokId,
          })
        }
        className="group rounded-lg bg-amber-50 px-1.5 py-1.5 text-center transition hover:bg-amber-500"
        title="Klik untuk lihat anggota paling sering Izin"
      >
        <div className="text-[10px] font-medium text-amber-700 group-hover:text-white">
          Izin
        </div>
        <div className="text-xs font-extrabold text-amber-800 group-hover:text-white">
          {params.izinPct}%
        </div>
      </button>
      <button
        type="button"
        onClick={() =>
          jumpToMonitoring({
            status: "SAKIT",
            desaId: params.desaId,
            kelompokId: params.kelompokId,
          })
        }
        className="group rounded-lg bg-rose-50 px-1.5 py-1.5 text-center transition hover:bg-rose-500"
        title="Klik untuk lihat anggota paling sering Sakit"
      >
        <div className="text-[10px] font-medium text-rose-700 group-hover:text-white">
          Sakit
        </div>
        <div className="text-xs font-extrabold text-rose-800 group-hover:text-white">
          {params.sakitPct}%
        </div>
      </button>
      <button
        type="button"
        onClick={() =>
          jumpToMonitoring({
            status: "ALPA",
            desaId: params.desaId,
            kelompokId: params.kelompokId,
          })
        }
        className="group rounded-lg bg-slate-100 px-1.5 py-1.5 text-center transition hover:bg-slate-800"
        title="Klik untuk lihat anggota paling sering Alpa"
      >
        <div className="text-[10px] font-medium text-slate-600 group-hover:text-white">
          Alpa
        </div>
        <div className="text-xs font-extrabold text-slate-900 group-hover:text-white">
          {params.alpaPct}%
        </div>
      </button>
    </div>
  );

  return (
    <section className="space-y-5">
      {/* Kartu Persentase Bulanan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <CalendarRange className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                Persentase Kehadiran Bulanan — {formatBulanIndo(bulan)}
              </h3>
              <p className="text-xs text-slate-500">
                {scopeLabel} • {stats?.totalSesi ?? 0} kegiatan bulan ini • Klik
                angka persentase untuk melihat anggota paling sering Alpa/Izin/Sakit.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              aria-label="Pilih bulan rekap dashboard"
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 sm:text-sm"
            >
              {monthOptions.map((ym) => (
                <option key={ym} value={ym}>
                  {formatBulanIndo(ym)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin text-emerald-600" : ""}`}
              />
              Segarkan
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* 4 Kartu Persentase Status Bulanan (Klik langsung ke tabel monitoring) */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statusCards.map((c) => {
            const isSelected = focusStatus === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() =>
                  jumpToMonitoring({
                    status: c.key,
                    desaId:
                      admin.role === "DESA"
                        ? (admin.desaId ?? 0)
                        : (drillDesaId ?? 0),
                    kelompokId:
                      admin.role === "KELOMPOK" ? (admin.kelompokId ?? 0) : 0,
                  })
                }
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${c.cardCls} ${
                  isSelected ? c.activeRing : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600">
                    {c.label}
                  </span>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${c.iconBg}`}
                  >
                    {c.icon}
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
                    {c.pct}%
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                    {c.subtext}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <span>Lihat daftar</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Rekap Skala 1 Bulan Penuh Per Desa (untuk Daerah) / Per Kelompok (untuk Desa) */}
        {stats && (admin.role === "DAERAH" || admin.role === "DESA") && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {admin.role === "DAERAH" && (
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <button
                      type="button"
                      onClick={() => setDrillDesaId(null)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 ${
                        !drillDesaId
                          ? "bg-emerald-50 text-emerald-700"
                          : "hover:bg-slate-100"
                      }`}
                    >
                      <Home className="h-3.5 w-3.5" />
                      Semua Desa ({stats.desaStats.length})
                    </button>
                    {activeDrillDesa && (
                      <>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-700">
                          Desa {activeDrillDesa.desaNama}
                        </span>
                      </>
                    )}
                  </div>
                )}
                <h4 className="text-sm font-bold text-slate-900">
                  {admin.role === "DAERAH" && !drillDesaId
                    ? `Rekap Kehadiran 1 Bulan Penuh Per Desa (${formatBulanIndo(bulan)})`
                    : `Rekap Kehadiran 1 Bulan Penuh Per Kelompok — Desa ${activeDrillDesa?.desaNama ?? admin.desaNama ?? ""}`}
                </h4>
                <p className="text-xs text-slate-500">
                  Klik persentase <strong>Izin</strong>, <strong>Sakit</strong>,
                  atau <strong>Alpa</strong> pada kartu desa/kelompok untuk langsung
                  memantau anggota terkait.
                </p>
              </div>
            </div>

            {admin.role === "DAERAH" && !drillDesaId ? (
              <>
                <p className="mt-3 flex items-center justify-between text-[11px] font-semibold text-emerald-700 sm:hidden">
                  <span>Geser ke samping untuk melihat desa</span>
                  <span>{stats.desaStats.length} Desa →</span>
                </p>
                <div className="mt-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-4 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
                  {stats.desaStats.map((desa) => (
                    <div
                      key={desa.desaId}
                      className="flex w-[85%] shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:w-auto sm:shrink"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                            {desa.kode}
                          </span>
                          <h5 className="mt-1 truncate text-base font-bold text-slate-900">
                            Desa {desa.desaNama}
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            {desa.jumlahKelompok} Kelompok •{" "}
                            {desa.totalSlot} total kehad. wajib
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDrillDesaId(desa.desaId)}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          Kelompok
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                          style={{ width: `${desa.hadirPct}%` }}
                        />
                      </div>

                      {renderStatusPillButtons({
                        hadirPct: desa.hadirPct,
                        izinPct: desa.izinPct,
                        sakitPct: desa.sakitPct,
                        alpaPct: desa.alpaPct,
                        desaId: desa.desaId,
                      })}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="mt-3 flex items-center justify-between text-[11px] font-semibold text-emerald-700 sm:hidden">
                  <span>Geser ke samping untuk daftar kelompok</span>
                  <span>{visibleKelompokCards.length} Kelompok →</span>
                </p>
                <div className="mt-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-4 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
                  {visibleKelompokCards.map((kel) => (
                    <div
                      key={kel.kelompokId}
                      className="flex w-[85%] shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:w-auto sm:shrink"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              Desa {kel.desaNama}
                            </span>
                          </div>
                          <h5 className="mt-0.5 truncate text-base font-bold text-slate-900">
                            {kel.kelompokNama}
                          </h5>
                          <p className="text-[11px] text-slate-500">
                            {kel.totalSlot} kehad. wajib bulan ini
                          </p>
                        </div>
                        <span className="shrink-0 text-base font-extrabold text-emerald-700">
                          {kel.hadirPct}%
                        </span>
                      </div>

                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                          style={{ width: `${kel.hadirPct}%` }}
                        />
                      </div>

                      {renderStatusPillButtons({
                        hadirPct: kel.hadirPct,
                        izinPct: kel.izinPct,
                        sakitPct: kel.sakitPct,
                        alpaPct: kel.alpaPct,
                        desaId: kel.desaId,
                        kelompokId: kel.kelompokId,
                      })}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Tabel Monitoring Anggota Paling Sering Alpa / Izin / Sakit + Tombol WA */}
      <div
        ref={tableSectionRef}
        className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ArrowDownWideNarrow className="h-4 w-4 text-emerald-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Monitoring Anggota —{" "}
                {focusStatus === "ALPA"
                  ? "Paling Sering Alpa"
                  : focusStatus === "IZIN"
                    ? "Paling Sering Izin"
                    : focusStatus === "SAKIT"
                      ? "Paling Sering Sakit"
                      : "Kehadiran Tertinggi"}{" "}
                ({formatBulanIndo(bulan)})
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Diurutkan otomatis dari frekuensi terbanyak. Klik tombol nomor WA
              untuk langsung menghubungi anggota melalui WhatsApp.
            </p>
          </div>

          <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama anggota..."
                className="min-h-[38px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs outline-none focus:border-emerald-600 sm:text-sm"
              />
            </div>

            {admin.role === "DAERAH" && stats && (
              <select
                value={tableDesaId}
                onChange={(e) => {
                  setTableDesaId(Number(e.target.value));
                  setTableKelompokId(0);
                  setPage(1);
                }}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Desa</option>
                {stats.desaStats.map((d) => (
                  <option key={d.desaId} value={d.desaId}>
                    Desa {d.desaNama}
                  </option>
                ))}
              </select>
            )}

            {(admin.role === "DAERAH" || admin.role === "DESA") && stats && (
              <select
                value={tableKelompokId}
                onChange={(e) => {
                  setTableKelompokId(Number(e.target.value));
                  setPage(1);
                }}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Kelompok</option>
                {availableFilterKelompoks.map((k) => (
                  <option key={k.kelompokId} value={k.kelompokId}>
                    {k.kelompokNama}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Filter Tab Urutan Status & Filter > 0 */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  id: "ALPA" as const,
                  label: "Paling Sering Alpa",
                  activeCls: "bg-slate-800 text-white",
                },
                {
                  id: "IZIN" as const,
                  label: "Paling Sering Izin",
                  activeCls: "bg-amber-500 text-white",
                },
                {
                  id: "SAKIT" as const,
                  label: "Paling Sering Sakit",
                  activeCls: "bg-rose-600 text-white",
                },
                {
                  id: "HADIR" as const,
                  label: "Paling Rajin Hadir",
                  activeCls: "bg-emerald-600 text-white",
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFocusStatus(tab.id);
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-full px-3.5 text-xs font-bold transition ${
                  focusStatus === tab.id
                    ? `${tab.activeCls} shadow-xs`
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={onlyPositive}
              onChange={(e) => {
                setOnlyPositive(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span>Hanya yang jumlahnya &gt; 0</span>
          </label>
        </div>

        {(() => {
          const totalPages = Math.max(
            1,
            Math.ceil(sortedMonitoringRows.length / pageSize)
          );
          const safePage = Math.min(page, totalPages);
          const startIdx = (safePage - 1) * pageSize;
          const pagedMonitoring = sortedMonitoringRows.slice(
            startIdx,
            startIdx + pageSize
          );
          return (
            <>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-3">No</th>
                <th className="px-3.5 py-3">Nama Anggota</th>
                <th className="px-3.5 py-3">Wilayah</th>
                <th className="px-3.5 py-3">No. HP / WhatsApp</th>
                <th className="px-3 py-3 text-center">Alpa</th>
                <th className="px-3 py-3 text-center">Izin</th>
                <th className="px-3 py-3 text-center">Sakit</th>
                <th className="px-3.5 py-3 text-center">Hadir</th>
                <th className="px-3.5 py-3 text-center">Sesi Wajib</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedMonitoringRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    {loading
                      ? "Memuat data monitoring bulanan..."
                      : "Tidak ada data anggota sesuai filter monitoring saat ini."}
                  </td>
                </tr>
              ) : (
                pagedMonitoring.map((row, idx) => {
                  const meta = KATEGORI_USIA_META[row.kategoriUsia];
                  const waUrl =
                    row.kategoriUsia === "USIA_DINI"
                      ? null
                      : buildWhatsappUrl(row.noHp);

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 font-mono text-xs text-slate-400">
                        {startIdx + idx + 1}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-slate-900">
                          {row.nama}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                            />
                            {meta.shortLabel}
                          </span>
                          <span className="text-[10px] font-medium text-slate-400">
                            {row.jenisKelamin === "LAKI_LAKI" ? "L" : "P"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-xs">
                        <div className="font-medium text-slate-800">
                          {row.kelompokNama}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Desa {row.desaNama}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-xs">
                        {row.kategoriUsia === "USIA_DINI" ? (
                          <span className="text-slate-300">-</span>
                        ) : row.noHp && waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Chat WhatsApp ke ${row.nama}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{row.noHp}</span>
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2 py-0.5 text-xs font-extrabold ${
                            row.alpa > 0
                              ? "bg-slate-800 text-white"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {row.alpa}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                            row.izin > 0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {row.izin}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                            row.sakit > 0
                              ? "bg-rose-100 text-rose-800"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {row.sakit}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="font-bold text-emerald-700">
                          {row.hadir}
                        </span>
                        <span className="ml-1 text-[10px] text-slate-400">
                          ({row.hadirPct}%)
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-center font-mono text-xs text-slate-500">
                        {row.totalWajib}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <PaginationControls
            currentPage={safePage}
            pageSize={pageSize}
            totalItems={sortedMonitoringRows.length}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel="anggota"
          />
        </div>
            </>
          );
        })()}
      </div>
    </section>
  );
}
