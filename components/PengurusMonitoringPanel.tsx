"use client";

import React, { useMemo, useState, useEffect } from "react";
import {
  ArrowDownUp,
  Award,
  Building2,
  CalendarRange,
  Crown,
  FileSpreadsheet,
  Layers,
  MessageCircle,
  RefreshCw,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { PERAN_PENGURUS_META, TINGKAT_ORDER, compareJabatanGroups } from "@/lib/kepengurusan";
import { buildWhatsappUrl } from "@/lib/phone";
import type {
  PengurusMonitoringItem,
  PengurusMonitoringPayload,
  PengurusSesiScope,
} from "@/lib/pengurus-monitoring";
import type { TingkatSesiType } from "@/lib/types";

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

function formatBulanLabel(ym: string): string {
  if (ym === "ALL") return "Semua Periode (Akumulasi)";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${BULAN_INDO[m - 1] ?? m} ${y}`;
}

function getPctColors(pct: number, totalWajib: number): {
  bar: string;
  badge: string;
} {
  if (totalWajib === 0) {
    return {
      bar: "bg-slate-300",
      badge: "bg-slate-100 text-slate-600",
    };
  }
  if (pct >= 80) {
    return {
      bar: "bg-emerald-600",
      badge: "bg-emerald-100 text-emerald-800",
    };
  }
  if (pct >= 50) {
    return {
      bar: "bg-amber-500",
      badge: "bg-amber-100 text-amber-800",
    };
  }
  return {
    bar: "bg-rose-500",
    badge: "bg-rose-100 text-rose-700",
  };
}

function TingkatBadge({ tingkat }: { tingkat: TingkatSesiType }) {
  if (tingkat === "DAERAH") {
    return (
      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
        Daerah
      </span>
    );
  }
  if (tingkat === "DESA") {
    return (
      <span className="inline-flex rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
        Desa
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800">
      Kelompok
    </span>
  );
}

type SortMode = "BY_JABATAN" | "PCT_ASC" | "PCT_DESC";

export function PengurusMonitoringPanel() {
  const [bulan, setBulan] = useState<string>("ALL");
  const [scopeSesi, setScopeSesi] = useState<PengurusSesiScope>("ALL");
  const [refreshTick, setRefreshTick] = useState(0);
  const [payload, setPayload] = useState<PengurusMonitoringPayload | null>(
    null
  );
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");

  // Filter tampilan daftar
  const [tingkatFilter, setTingkatFilter] = useState<"ALL" | TingkatSesiType>(
    "ALL"
  );
  const [desaFilter, setDesaFilter] = useState<number>(0);
  const [kelompokFilter, setKelompokFilter] = useState<number>(0);
  const [jabatanFilter, setJabatanFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [sortMode, setSortMode] = useState<SortMode>("BY_JABATAN");

  const requestKey = `${bulan}|${scopeSesi}|${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/laporan/pengurus?bulan=${encodeURIComponent(bulan)}&scopeSesi=${encodeURIComponent(scopeSesi)}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat data pantau pengurus.");
        }
        return json as PengurusMonitoringPayload;
      })
      .then((data) => {
        if (!cancelled) {
          setPayload(data);
          setError("");
          setLoadedKey(requestKey);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat data pantau pengurus."
          );
          setLoadedKey(requestKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bulan, scopeSesi, requestKey]);

  const availableKelompoks = useMemo(() => {
    if (!payload) return [];
    if (desaFilter === 0) return payload.kelompokList;
    return payload.kelompokList.filter((k) => k.desaId === desaFilter);
  }, [payload, desaFilter]);

  const availableJabatanOptions = useMemo(() => {
    if (!payload) return [];
    const relevant = payload.items.filter(
      (i) => tingkatFilter === "ALL" || i.tingkat === tingkatFilter
    );
    const seen = new Map<
      string,
      { key: string; label: string; priority: number; count: number }
    >();
    for (const r of relevant) {
      const cur = seen.get(r.jabatanKey) ?? {
        key: r.jabatanKey,
        label: r.jabatanLabel,
        priority: r.jabatanPriority,
        count: 0,
      };
      cur.count++;
      seen.set(r.jabatanKey, cur);
    }
    return Array.from(seen.values()).sort((a, b) =>
      compareJabatanGroups(
        { key: a.key, label: a.label, priority: a.priority },
        { key: b.key, label: b.label, priority: b.priority }
      )
    );
  }, [payload, tingkatFilter]);

  const filteredItems = useMemo(() => {
    if (!payload) return [];
    const q = search.trim().toLowerCase();

    const rows = payload.items.filter((item) => {
      if (tingkatFilter !== "ALL" && item.tingkat !== tingkatFilter) {
        return false;
      }
      if (desaFilter > 0) {
        const dMatch =
          item.tingkat === "DAERAH"
            ? item.anggotaDesaId === desaFilter
            : item.wilayahDesaId === desaFilter;
        if (!dMatch) return false;
      }
      if (kelompokFilter > 0) {
        const kMatch =
          item.tingkat === "KELOMPOK"
            ? item.wilayahKelompokId === kelompokFilter
            : item.anggotaKelompokId === kelompokFilter;
        if (!kMatch) return false;
      }
      if (jabatanFilter !== "ALL" && item.jabatanKey !== jabatanFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${item.nama} ${item.jabatanLabel} ${item.wilayahLabel} ${item.anggotaKelompokNama} ${item.anggotaDesaNama}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === "PCT_ASC") {
      return [...rows].sort((a, b) => {
        if (a.hadirPct !== b.hadirPct) return a.hadirPct - b.hadirPct;
        if (a.alpa !== b.alpa) return b.alpa - a.alpa;
        return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
      });
    }
    if (sortMode === "PCT_DESC") {
      return [...rows].sort((a, b) => {
        if (a.hadirPct !== b.hadirPct) return b.hadirPct - a.hadirPct;
        if (a.hadir !== b.hadir) return b.hadir - a.hadir;
        return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
      });
    }

    return rows;
  }, [
    payload,
    tingkatFilter,
    desaFilter,
    kelompokFilter,
    jabatanFilter,
    search,
    sortMode,
  ]);

  // Pengelompokan otomatis sesuai jabatan saat mode BY_JABATAN
  const groupedSections = useMemo(() => {
    const map = new Map<
      string,
      {
        jabatanKey: string;
        jabatanLabel: string;
        priority: number;
        peran: PengurusMonitoringItem["peran"];
        rows: PengurusMonitoringItem[];
        totalWajib: number;
        hadir: number;
        izin: number;
        sakit: number;
        alpa: number;
        hadirPct: number;
      }
    >();

    for (const item of filteredItems) {
      let group = map.get(item.jabatanKey);
      if (!group) {
        group = {
          jabatanKey: item.jabatanKey,
          jabatanLabel: item.jabatanLabel,
          priority: item.jabatanPriority,
          peran: item.peran,
          rows: [],
          totalWajib: 0,
          hadir: 0,
          izin: 0,
          sakit: 0,
          alpa: 0,
          hadirPct: 0,
        };
        map.set(item.jabatanKey, group);
      }
      group.rows.push(item);
      group.totalWajib += item.totalWajib;
      group.hadir += item.hadir;
      group.izin += item.izin;
      group.sakit += item.sakit;
      group.alpa += item.alpa;
    }

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        hadirPct:
          g.totalWajib > 0 ? Math.round((g.hadir / g.totalWajib) * 100) : 0,
        rows: [...g.rows].sort((a, b) => {
          const tCmp =
            TINGKAT_ORDER.indexOf(a.tingkat) - TINGKAT_ORDER.indexOf(b.tingkat);
          if (tCmp !== 0) return tCmp;
          const wCmp = a.wilayahLabel.localeCompare(b.wilayahLabel, "id", {
            sensitivity: "base",
          });
          if (wCmp !== 0) return wCmp;
          return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
        }),
      }))
      .sort((a, b) =>
        compareJabatanGroups(
          {
            key: a.jabatanKey,
            label: a.jabatanLabel,
            priority: a.priority,
          },
          {
            key: b.jabatanKey,
            label: b.jabatanLabel,
            priority: b.priority,
          }
        )
      );
  }, [filteredItems]);

  const exportUrl = `/api/laporan/pengurus/export?bulan=${encodeURIComponent(
    bulan
  )}&scopeSesi=${encodeURIComponent(scopeSesi)}`;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-600 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-50 ring-1 ring-white/25">
              <Award className="h-3.5 w-3.5" />
              Khusus Admin Daerah • Monitoring Struktural
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Pantau Persentase Pengurus
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-emerald-50/90">
              Memantau persentase kehadiran Bapak Kiayi, Wakil Kiayi, dan
              seluruh Pengurus Daerah, Desa, maupun Kelompok — otomatis tersusun
              rapi berdasarkan jabatan yang diisi masing-masing admin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white ring-1 ring-white/25">
              <CalendarRange className="h-4 w-4 text-emerald-100" />
              <select
                value={bulan}
                onChange={(e) => setBulan(e.target.value)}
                aria-label="Filter periode bulan pengurus"
                className="bg-transparent text-xs font-bold text-white outline-none [&>option]:text-slate-900"
              >
                <option value="ALL">Semua Periode</option>
                {(payload?.availableMonths ?? []).map((ym) => (
                  <option key={ym} value={ym}>
                    {formatBulanLabel(ym)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white ring-1 ring-white/25">
              <Layers className="h-4 w-4 text-emerald-100" />
              <select
                value={scopeSesi}
                onChange={(e) =>
                  setScopeSesi(e.target.value as PengurusSesiScope)
                }
                aria-label="Cakupan sesi perhitungan persentase"
                className="bg-transparent text-xs font-bold text-white outline-none [&>option]:text-slate-900"
              >
                <option value="ALL">Semua Sesi Diikuti</option>
                <option value="PENGURUS_ONLY">Khusus Pengajian Pengurus</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Segarkan
            </button>

            <a
              href={exportUrl}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Export Excel
            </a>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Ringkasan Persentase per Tingkat (Semua, Daerah, Desa, Kelompok) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {payload &&
          [payload.overall, ...payload.levelSummaries].map((stat) => {
            const active = tingkatFilter === stat.tingkat;
            const colors = getPctColors(stat.hadirPct, stat.totalWajib);
            return (
              <button
                key={stat.tingkat}
                type="button"
                onClick={() => {
                  setTingkatFilter(stat.tingkat);
                  setJabatanFilter("ALL");
                  if (stat.tingkat === "DAERAH") {
                    setDesaFilter(0);
                    setKelompokFilter(0);
                  }
                }}
                className={`rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/20"
                    : "border-slate-200 bg-white hover:border-emerald-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {stat.label}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {stat.jumlahPersonil} personil • {stat.totalWajib} slot sesi
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${colors.badge}`}
                  >
                    {stat.hadirPct}%
                  </span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${colors.bar}`}
                    style={{ width: `${stat.hadirPct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                  <span className="text-emerald-700">Hadir {stat.hadir}</span>
                  <span className="text-amber-700">Izin {stat.izin}</span>
                  <span className="text-rose-700">Sakit {stat.sakit}</span>
                  <span className="text-slate-500">Alpa {stat.alpa}</span>
                </div>
              </button>
            );
          })}
      </section>

      {/* Filter & Mode Susunan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Daftar Pengurus Tersusun Otomatis per Jabatan
            </h3>
            <p className="text-xs text-slate-500">
              Menampilkan{" "}
              <span className="font-bold text-slate-800">
                {filteredItems.length}
              </span>{" "}
              jabatan pengurus{" "}
              {sortMode === "BY_JABATAN"
                ? `dalam ${groupedSections.length} kelompok jabatan`
                : "dalam mode peringkat persentase"}
              .
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setSortMode("BY_JABATAN")}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                sortMode === "BY_JABATAN"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Per Jabatan
            </button>
            <button
              type="button"
              onClick={() => setSortMode("PCT_DESC")}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                sortMode === "PCT_DESC"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              % Tertinggi
            </button>
            <button
              type="button"
              onClick={() => setSortMode("PCT_ASC")}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                sortMode === "PCT_ASC"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              % Terendah
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pengurus, jabatan, desa, kelompok..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <select
            value={jabatanFilter}
            onChange={(e) => setJabatanFilter(e.target.value)}
            aria-label="Filter jabatan pengurus"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-emerald-600"
          >
            <option value="ALL">Semua Jabatan ({filteredItems.length})</option>
            {availableJabatanOptions.map((j) => (
              <option key={j.key} value={j.key}>
                {j.label} ({j.count})
              </option>
            ))}
          </select>

          <select
            value={desaFilter}
            onChange={(e) => {
              setDesaFilter(Number(e.target.value));
              setKelompokFilter(0);
            }}
            disabled={tingkatFilter === "DAERAH"}
            aria-label="Filter desa pengurus"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
          >
            <option value={0}>Semua Desa</option>
            {(payload?.desaList ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                Desa {d.nama}
              </option>
            ))}
          </select>

          <select
            value={kelompokFilter}
            onChange={(e) => setKelompokFilter(Number(e.target.value))}
            disabled={tingkatFilter === "DAERAH" || tingkatFilter === "DESA"}
            aria-label="Filter kelompok pengurus"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
          >
            <option value={0}>Semua Kelompok</option>
            {availableKelompoks.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Isi Daftar */}
      {loading && !payload ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat data kehadiran pengurus...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-700">
            Belum ada data pengurus yang sesuai filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Admin Daerah, Desa, atau Kelompok dapat menandai anggota sebagai
            Kiayi, Wakil Kiayi, atau Pengurus beserta jabatannya melalui menu{" "}
            <span className="font-semibold">Data Anggota</span>.
          </p>
        </div>
      ) : sortMode === "BY_JABATAN" ? (
        <div className="space-y-5">
          {groupedSections.map((group, groupIdx) => {
            const colors = getPctColors(group.hadirPct, group.totalWajib);
            const GroupIcon =
              group.peran === "KIAYI"
                ? Crown
                : group.peran === "WAKIL_KIAYI"
                  ? Shield
                  : Award;
            const iconBg =
              group.peran === "KIAYI"
                ? "bg-amber-100 text-amber-800"
                : group.peran === "WAKIL_KIAYI"
                  ? "bg-indigo-100 text-indigo-800"
                  : "bg-emerald-100 text-emerald-700";

            return (
              <section
                key={group.jabatanKey}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
                    >
                      <GroupIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-400">
                          #{groupIdx + 1}
                        </span>
                        <h4 className="text-base font-extrabold text-slate-900">
                          {group.jabatanLabel}
                        </h4>
                        <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          {group.rows.length} orang
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Hadir {group.hadir} • Izin {group.izin} • Sakit{" "}
                        {group.sakit} • Alpa {group.alpa} dari {group.totalWajib}{" "}
                        kehadiran wajib
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:min-w-[180px] sm:justify-end">
                    <div className="w-28">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full ${colors.bar}`}
                          style={{ width: `${group.hadirPct}%` }}
                        />
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold ${colors.badge}`}
                    >
                      {group.hadirPct}% Hadir
                    </span>
                  </div>
                </div>

                <PengurusRowsTable rows={group.rows} showJabatanCol={false} />
              </section>
            );
          })}
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50/80 px-5 py-3.5 text-xs font-bold text-slate-600">
            Menampilkan {filteredItems.length} pengurus diurutkan berdasarkan{" "}
            {sortMode === "PCT_ASC"
              ? "persentase kehadiran terendah"
              : "persentase kehadiran tertinggi"}
          </div>
          <PengurusRowsTable rows={filteredItems} showJabatanCol />
        </section>
      )}
    </div>
  );
}

function PengurusRowsTable({
  rows,
  showJabatanCol,
}: {
  rows: PengurusMonitoringItem[];
  showJabatanCol: boolean;
}) {
  return (
    <>
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 bg-white text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">No</th>
              <th className="px-4 py-3">Nama Pengurus</th>
              {showJabatanCol && <th className="px-4 py-3">Jabatan / Peran</th>}
              <th className="px-4 py-3">Tingkat &amp; Wilayah Tugas</th>
              <th className="px-4 py-3">Kontak WA</th>
              <th className="px-3 py-3 text-center">Wajib</th>
              <th className="px-3 py-3 text-center text-emerald-700">Hadir</th>
              <th className="px-3 py-3 text-center text-amber-700">Izin</th>
              <th className="px-3 py-3 text-center text-rose-700">Sakit</th>
              <th className="px-3 py-3 text-center text-slate-500">Alpa</th>
              <th className="px-4 py-3 text-right">Persentase</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((item, idx) => {
              const waUrl = buildWhatsappUrl(item.noHp);
              const colors = getPctColors(item.hadirPct, item.totalWajib);
              return (
                <tr
                  key={item.kepengurusanId}
                  className="transition hover:bg-slate-50/70"
                >
                  <td className="px-4 py-3 font-medium text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{item.nama}</div>
                    <div className="text-[11px] text-slate-500">
                      {item.anggotaKelompokNama} • Desa {item.anggotaDesaNama}
                    </div>
                  </td>
                  {showJabatanCol && (
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${PERAN_PENGURUS_META[item.peran].badgeClass}`}
                      >
                        {item.jabatanLabel}
                      </span>
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TingkatBadge tingkat={item.tingkat} />
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {item.wilayahLabel}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {item.noHp}
                      </a>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center font-semibold text-slate-700">
                    {item.totalWajib}
                  </td>
                  <td className="px-3 py-3 text-center font-bold text-emerald-700">
                    {item.hadir}
                  </td>
                  <td className="px-3 py-3 text-center font-semibold text-amber-700">
                    {item.izin}
                  </td>
                  <td className="px-3 py-3 text-center font-semibold text-rose-700">
                    {item.sakit}
                  </td>
                  <td className="px-3 py-3 text-center font-semibold text-slate-500">
                    {item.alpa}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${colors.bar}`}
                          style={{ width: `${item.hadirPct}%` }}
                        />
                      </div>
                      <span
                        className={`min-w-[44px] rounded-full px-2 py-0.5 text-center text-[11px] font-extrabold ${colors.badge}`}
                      >
                        {item.totalWajib > 0 ? `${item.hadirPct}%` : "-"}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-slate-100 sm:hidden">
        {rows.map((item) => {
          const waUrl = buildWhatsappUrl(item.noHp);
          const colors = getPctColors(item.hadirPct, item.totalWajib);
          return (
            <div key={item.kepengurusanId} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TingkatBadge tingkat={item.tingkat} />
                    {showJabatanCol && (
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${PERAN_PENGURUS_META[item.peran].badgeClass}`}
                      >
                        {item.jabatanLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-slate-900">
                    {item.nama}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tugas: {item.wilayahLabel}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Anggota {item.anggotaKelompokNama} • Desa{" "}
                    {item.anggotaDesaNama}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${colors.badge}`}
                >
                  {item.totalWajib > 0 ? `${item.hadirPct}%` : "-"}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${colors.bar}`}
                  style={{ width: `${item.hadirPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-600">
                    Wajib: {item.totalWajib}
                  </span>
                  <span className="text-emerald-700">Hadir: {item.hadir}</span>
                  <span className="text-amber-700">Izin: {item.izin}</span>
                  <span className="text-rose-700">Sakit: {item.sakit}</span>
                  <span className="text-slate-500">Alpa: {item.alpa}</span>
                </div>
                {waUrl && (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700"
                  >
                    <MessageCircle className="h-3 w-3" />
                    WA
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
