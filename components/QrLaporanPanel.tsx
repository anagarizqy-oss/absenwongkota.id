"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Calendar,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  QrCode,
  Search,
} from "lucide-react";
import { formatTanggalIndo } from "@/lib/format";
import type { KpiStats, SesiSummary } from "@/lib/types";

interface QrLaporanPanelProps {
  sessions: SesiSummary[];
  selectedSesi: SesiSummary | null;
  onSelectSesi: (sesiId: number) => void;
  onOpenQrModal: (sesi: SesiSummary) => void;
}

interface MonthlyRekapItem {
  sesi: SesiSummary;
  kpi: KpiStats;
}

interface MonthlyRekapState {
  bulan: string;
  tingkat: string;
  availableMonths: string[];
  summary: {
    totalSesi: number;
    totalAnggotaSesi: number;
    totalHadir: number;
    totalIzin: number;
    totalSakit: number;
    totalAlpa: number;
    rataPersentase: number;
  };
  items: MonthlyRekapItem[];
}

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
  if (ym === "ALL") return "Semua Bulan";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${BULAN_INDO[m - 1] ?? m} ${y}`;
}

export function QrLaporanPanel({
  sessions,
  selectedSesi,
  onSelectSesi,
  onOpenQrModal,
}: QrLaporanPanelProps) {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [bulan, setBulan] = useState<string>(defaultMonth);
  const [tingkat, setTingkat] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [rekap, setRekap] = useState<MonthlyRekapState | null>(null);
  const [rekapError, setRekapError] = useState("");
  const [loadedKey, setLoadedKey] = useState<string>("");

  const queryKey = `${bulan}|${tingkat}|${search.trim()}`;
  const loadingRekap = loadedKey !== queryKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("bulan", bulan);
    params.set("tingkat", tingkat);
    if (search.trim()) params.set("q", search.trim());

    fetch(`/api/laporan/rekap?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat rekap bulanan.");
        }
        return json as MonthlyRekapState;
      })
      .then((data) => {
        if (!cancelled) {
          setRekap(data);
          setRekapError("");
          setLoadedKey(queryKey);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRekapError(
            err instanceof Error ? err.message : "Gagal memuat rekap."
          );
          setLoadedKey(queryKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bulan, tingkat, search, queryKey]);

  const exportMonthlyUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("bulan", bulan);
    params.set("tingkat", tingkat);
    if (search.trim()) params.set("q", search.trim());
    return `/api/laporan/export?${params.toString()}`;
  }, [bulan, tingkat, search]);

  const monthOptions = rekap?.availableMonths ?? [defaultMonth];

  return (
    <div className="space-y-6">
      {selectedSesi && (
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-600 p-6 text-white shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                Proyektor QR &amp; Laporan Utama
              </span>
              <h2 className="mt-2 text-xl font-extrabold sm:text-2xl">
                {selectedSesi.judulAgenda}
              </h2>
              <p className="mt-1 text-xs text-emerald-100">
                {formatTanggalIndo(selectedSesi.tanggal)} •{" "}
                {selectedSesi.jamMulai}–{selectedSesi.jamSelesai} WIB •{" "}
                {selectedSesi.tempat}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onOpenQrModal(selectedSesi)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm hover:bg-emerald-50"
              >
                <QrCode className="h-4 w-4" />
                Tampilkan Proyektor QR
              </button>
              <a
                href={`/api/sesi/${selectedSesi.id}/export`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-950/50 px-4 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-emerald-950/70"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Excel (.xlsx)
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Rekap Bulanan & Riwayat Sesi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Rekap Bulanan &amp; Riwayat Sesi
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Pantau rekapitulasi kehadiran per bulan dan unduh laporan
                multi-sesi dalam satu file Excel.
              </p>
            </div>
          </div>

          <a
            href={exportMonthlyUrl}
            download
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 sm:text-sm"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Rekap Bulanan (.xlsx)
          </a>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          <select
            value={bulan}
            onChange={(e) => setBulan(e.target.value)}
            aria-label="Filter bulan rekap"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-emerald-600"
          >
            <option value="ALL">Semua Bulan</option>
            {monthOptions.map((ym) => (
              <option key={ym} value={ym}>
                {formatBulanIndo(ym)}
              </option>
            ))}
          </select>

          <select
            value={tingkat}
            onChange={(e) => setTingkat(e.target.value)}
            aria-label="Filter tingkat pengajian"
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-emerald-600"
          >
            <option value="ALL">Semua Tingkat</option>
            <option value="DAERAH">Tingkat Daerah</option>
            <option value="DESA">Tingkat Desa</option>
            <option value="KELOMPOK">Tingkat Kelompok</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari agenda, kode, tempat..."
              className="min-h-[42px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        {rekapError && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {rekapError}
          </div>
        )}

        {rekap && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Total Sesi
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                  {rekap.summary.totalSesi}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-emerald-700">
                  Total Hadir
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-emerald-800">
                  {rekap.summary.totalHadir}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-amber-700">
                  Total Izin
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-amber-800">
                  {rekap.summary.totalIzin}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-rose-700">
                  Total Sakit
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-rose-800">
                  {rekap.summary.totalSakit}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Total Alpa
                </p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-700">
                  {rekap.summary.totalAlpa}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-600 px-3.5 py-2.5 text-white">
                <p className="text-[11px] font-semibold text-emerald-100">
                  Rata-rata Hadir
                </p>
                <p className="mt-0.5 text-lg font-extrabold">
                  {rekap.summary.rataPersentase}%
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Tanggal</th>
                    <th className="px-3.5 py-3">Agenda &amp; Tingkat</th>
                    <th className="px-3.5 py-3 text-center">Hadir</th>
                    <th className="px-3.5 py-3 text-center">Izin</th>
                    <th className="px-3.5 py-3 text-center">Sakit</th>
                    <th className="px-3.5 py-3 text-center">Alpa</th>
                    <th className="px-3.5 py-3 text-center">%</th>
                    <th className="px-3.5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rekap.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-6 text-center text-xs text-slate-500"
                      >
                        {loadingRekap
                          ? "Memuat data rekap..."
                          : "Tidak ada sesi pengajian pada filter periode ini."}
                      </td>
                    </tr>
                  ) : (
                    rekap.items.map(({ sesi, kpi }) => (
                      <tr key={sesi.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3.5 py-3 text-xs font-medium text-slate-700">
                          <div>{formatTanggalIndo(sesi.tanggal)}</div>
                          <div className="text-[11px] text-slate-400">
                            {sesi.jamMulai}–{sesi.jamSelesai} WIB
                          </div>
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-slate-900">
                            {sesi.judulAgenda}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">
                              {sesi.tingkat}
                            </span>
                            <span>{sesi.tempat}</span>
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-center font-bold text-emerald-700">
                          {kpi.hadir}
                        </td>
                        <td className="px-3.5 py-3 text-center font-semibold text-amber-700">
                          {kpi.izin}
                        </td>
                        <td className="px-3.5 py-3 text-center font-semibold text-rose-700">
                          {kpi.sakit}
                        </td>
                        <td className="px-3.5 py-3 text-center font-medium text-slate-500">
                          {kpi.alpa}
                        </td>
                        <td className="px-3.5 py-3 text-center">
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                            {kpi.persentase}%
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right">
                          <a
                            href={`/api/sesi/${sesi.id}/export`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                            Excel
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Export Data Anggota Terkini (.xlsx)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Unduh daftar seluruh anggota lengkap dengan jenis kelamin, tanggal
            lahir, umur, kategori usia, dan status nikah (M).
          </p>
        </div>
        <a
          href="/api/anggota/export"
          download
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Download Excel Anggota
        </a>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">
          Semua Sesi Pengajian &amp; Rekap Spreadsheet
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Unduh rekap presensi berformat resmi (.xlsx) lengkap dengan ringkasan
          agenda, materi, dan status seluruh anggota.
        </p>

        {sessions.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            Belum ada sesi tersedia.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {sessions.map((sesi) => (
              <div
                key={sesi.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        sesi.isAktif
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {sesi.isAktif ? "SESI DIBUKA" : "DITUTUP"}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {sesi.kodeSesi}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-slate-900">
                    {sesi.judulAgenda}
                  </h4>
                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        {formatTanggalIndo(sesi.tanggal)} ({sesi.jamMulai}–
                        {sesi.jamSelesai} WIB)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{sesi.tempat}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSesi(sesi.id);
                      onOpenQrModal(sesi);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <QrCode className="h-4 w-4 text-emerald-600" />
                    Proyektor QR
                  </button>
                  <a
                    href={`/api/sesi/${sesi.id}/export`}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Export Excel
                  </a>
                  <a
                    href={`/absen/${sesi.kodeSesi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    title="Buka halaman scan QR"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
