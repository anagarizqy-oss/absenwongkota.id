"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HeartPulse,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import {
  formatJamWib,
  formatTanggalIndo,
  formatTargetPesertaLabel,
} from "@/lib/format";
import { formatTargetKategoriLabel } from "@/lib/kategori-usia";
import { formatTargetPengurusLabel } from "@/lib/kepengurusan";
import { AlasanModal } from "./AlasanModal";
import { PaginationControls } from "./PaginationControls";
import type {
  AdminSession,
  AnggotaAttendanceRow,
  SesiSummary,
  WilayahBreakdownItem,
} from "@/lib/types";

interface ChecklistPanelProps {
  admin: AdminSession;
  sessions: SesiSummary[];
  selectedSesi: SesiSummary | null;
  anggotaRows: AnggotaAttendanceRow[];
  desaList: WilayahBreakdownItem[];
  kelompokList: WilayahBreakdownItem[];
  canManageSelectedSesi: boolean;
  onSelectSesi: (sesiId: number) => void;
  onOpenNewSesi: () => void;
  onEditSesi?: (sesi: SesiSummary) => void;
  onToggleSesi: (sesiId: number, currentAktif: boolean) => Promise<void>;
  onDeleteSesi: (sesiId: number) => Promise<void>;
  onOpenQrModal: (sesi: SesiSummary) => void;
  onMarkAttendance: (
    anggotaId: number,
    status: "HADIR" | "IZIN" | "SAKIT" | "ALPA",
    alasan?: string
  ) => Promise<void>;
  onRefresh: () => Promise<void>;
  syncing: boolean;
}

export function ChecklistPanel({
  admin,
  sessions,
  selectedSesi,
  anggotaRows,
  desaList,
  kelompokList,
  onSelectSesi,
  onOpenNewSesi,
  onEditSesi,
  onToggleSesi,
  onDeleteSesi,
  onOpenQrModal,
  onMarkAttendance,
  onRefresh,
  syncing,
}: ChecklistPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [filterDesaId, setFilterDesaId] = useState<number>(0);
  const [filterKelompokId, setFilterKelompokId] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [busyAnggotaId, setBusyAnggotaId] = useState<number | null>(null);
  const [alasanTarget, setAlasanTarget] = useState<{
    anggotaId: number;
    nama: string;
    status: "IZIN" | "SAKIT";
    initialAlasan?: string | null;
  } | null>(null);

  const canOwn = (s: SesiSummary) => {
    if (admin.role === "DAERAH") return s.tingkat === "DAERAH";
    if (admin.role === "DESA")
      return s.tingkat === "DESA" && s.desaId === admin.desaId;
    return s.tingkat === "KELOMPOK" && s.kelompokId === admin.kelompokId;
  };

  const availableKelompoks = useMemo(() => {
    if (!filterDesaId) return kelompokList;
    return kelompokList.filter((k) => k.desaId === filterDesaId);
  }, [kelompokList, filterDesaId]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return anggotaRows.filter((row) => {
      if (q && !row.nama.toLowerCase().includes(q)) return false;
      if (filterDesaId && row.desaId !== filterDesaId) return false;
      if (filterKelompokId && row.kelompokId !== filterKelompokId) return false;
      if (statusFilter === "BELUM" && row.absensi !== null) return false;
      if (
        statusFilter !== "ALL" &&
        statusFilter !== "BELUM" &&
        row.absensi?.status !== statusFilter
      ) {
        return false;
      }
      return true;
    });
  }, [anggotaRows, search, filterDesaId, filterKelompokId, statusFilter]);

  const handleQuickMark = async (
    row: AnggotaAttendanceRow,
    status: "HADIR" | "IZIN" | "SAKIT" | "ALPA"
  ) => {
    if (status === "IZIN" || status === "SAKIT") {
      setAlasanTarget({
        anggotaId: row.id,
        nama: row.nama,
        status,
        initialAlasan: row.absensi?.alasan,
      });
      return;
    }
    setBusyAnggotaId(row.id);
    await onMarkAttendance(row.id, status);
    setBusyAnggotaId(null);
  };

  return (
    <div className="space-y-6">
      {/* Manajemen Sesi Pengajian */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Kontrol Sesi Pengajian
            </h2>
            <p className="text-xs text-slate-500">
              Buka/tutup absensi manual tanpa batasan jam, tampilkan QR, atau
              ekspor laporan.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewSesi}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Buat Sesi Baru
          </button>
        </div>

        {sessions.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
            Belum ada sesi pengajian. Klik &quot;Buat Sesi Baru&quot; untuk
            memulai.
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {sessions.map((sesi) => {
              const selected = selectedSesi?.id === sesi.id;
              const owner = canOwn(sesi);
              return (
                <div
                  key={sesi.id}
                  className={`flex flex-col gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center sm:justify-between ${selected
                    ? "border-emerald-500 bg-emerald-50/40"
                    : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSesi(sesi.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${sesi.isAktif
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                          }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${sesi.isAktif ? "bg-emerald-600" : "bg-slate-400"
                            }`}
                        />
                        {sesi.isAktif ? "DIBUKA" : "DITUTUP"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {sesi.tingkat === "DAERAH"
                          ? "Daerah"
                          : sesi.tingkat === "DESA"
                            ? `Desa ${sesi.desaNama ?? ""}`
                            : `Kelompok ${sesi.kelompokNama ?? ""}`}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          sesi.targetPeserta === "LAKI_LAKI"
                            ? "bg-sky-50 text-sky-700"
                            : sesi.targetPeserta === "PEREMPUAN"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {formatTargetPesertaLabel(sesi.targetPeserta)}
                      </span>
                      {sesi.targetAnggotaIds.length > 0 ? (
                        <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-900 ring-1 ring-violet-300">
                          Khusus {sesi.targetAnggotaIds.length} Orang Terpilih
                        </span>
                      ) : (
                        <>
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            {formatTargetKategoriLabel(sesi.targetKategori)}
                          </span>
                          {sesi.targetPengurus.length > 0 && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 ring-1 ring-amber-300">
                              {formatTargetPengurusLabel(sesi.targetPengurus)}
                            </span>
                          )}
                        </>
                      )}
                      <span className="font-mono text-[11px] text-slate-400">
                        {sesi.kodeSesi}
                      </span>
                    </div>
                    <div className="mt-1.5 truncate text-sm font-bold text-slate-900">
                      {sesi.judulAgenda}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatTanggalIndo(sesi.tanggal)} • {sesi.jamMulai}–
                      {sesi.jamSelesai} WIB • {sesi.tempat}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    {owner && (
                      <button
                        type="button"
                        onClick={() => onToggleSesi(sesi.id, sesi.isAktif)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${sesi.isAktif
                          ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                          }`}
                      >
                        {sesi.isAktif ? (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Tutup Absensi
                          </>
                        ) : (
                          <>
                            <LockOpen className="h-3.5 w-3.5" />
                            Buka Absensi
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectSesi(sesi.id);
                        onOpenQrModal(sesi);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                      QR
                    </button>

                    <a
                      href={`/api/sesi/${sesi.id}/export`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      Excel
                    </a>

                    {owner && onEditSesi && (
                      <button
                        type="button"
                        onClick={() => onEditSesi(sesi)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        aria-label="Edit sesi"
                      >
                        <Pencil className="h-3.5 w-3.5 text-slate-600" />
                        Edit
                      </button>
                    )}

                    {owner && (
                      <button
                        type="button"
                        onClick={() => onDeleteSesi(sesi.id)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Hapus sesi"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Checklist Terpadu Admin */}
      {selectedSesi && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Checklist Presensi: {selectedSesi.judulAgenda}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Sinkronisasi Real-Time
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Peserta yang scan QR mandiri otomatis tercentang. Klik tombol
                status di bawah untuk mengabsenkan anggota secara manual.
              </p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-emerald-600" : ""}`}
              />
              Segarkan
            </button>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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
                className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
            >
              <option value="ALL">Semua Status ({anggotaRows.length})</option>
              <option value="BELUM">Belum Absen / Alpa</option>
              <option value="HADIR">Hadir</option>
              <option value="IZIN">Izin</option>
              <option value="SAKIT">Sakit</option>
            </select>

            {admin.role === "DAERAH" && (
              <select
                value={filterDesaId}
                onChange={(e) => {
                  setFilterDesaId(Number(e.target.value));
                  setFilterKelompokId(0);
                  setPage(1);
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Desa</option>
                {desaList.map((d) => (
                  <option key={d.id} value={d.id}>
                    Desa {d.nama}
                  </option>
                ))}
              </select>
            )}

            {(admin.role === "DAERAH" || admin.role === "DESA") && (
              <select
                value={filterKelompokId}
                onChange={(e) => {
                  setFilterKelompokId(Number(e.target.value));
                  setPage(1);
                }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Kelompok</option>
                {availableKelompoks.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            )}
          </div>

          {(() => {
            const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
            const safePage = Math.min(page, totalPages);
            const pagedRows = filteredRows.slice(
              (safePage - 1) * pageSize,
              safePage * pageSize
            );
            return (
              <>
          <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {filteredRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Tidak ada anggota yang cocok dengan filter.
              </div>
            ) : (
              pagedRows.map((row) => {
                const abs = row.absensi;
                const isBusy = busyAnggotaId === row.id;
                return (
                  <div
                    key={row.id}
                    className={`flex flex-col gap-3 p-4 transition lg:flex-row lg:items-center lg:justify-between ${abs?.status === "HADIR"
                      ? "bg-emerald-50/40"
                      : abs?.status === "IZIN"
                        ? "bg-amber-50/30"
                        : abs?.status === "SAKIT"
                          ? "bg-rose-50/30"
                          : "bg-white"
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {row.nama}
                        </span>
                        {row.isBaru && (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                            Anggota Baru
                          </span>
                        )}
                        {abs ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${abs.status === "HADIR"
                              ? "bg-emerald-100 text-emerald-800"
                              : abs.status === "IZIN"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                              }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {abs.status} •{" "}
                            {abs.sumber === "QR_MANDIRI"
                              ? "Scan QR Mandiri"
                              : "Input Admin"}{" "}
                            ({formatJamWib(abs.createdAt)})
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                            Belum Absen
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Kelompok {row.kelompokNama} • Desa {row.desaNama}
                        {abs?.email ? ` • ${abs.email}` : ""}
                      </div>
                      {abs?.alasan && (
                        <div className="mt-1 text-xs font-medium text-slate-700">
                          Alasan: {abs.alasan}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickMark(row, "HADIR")}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${abs?.status === "HADIR"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                          }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Hadir
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickMark(row, "IZIN")}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${abs?.status === "IZIN"
                          ? "bg-amber-500 text-white shadow-sm"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                          }`}
                      >
                        <Clock className="h-4 w-4" />
                        Izin
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickMark(row, "SAKIT")}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${abs?.status === "SAKIT"
                          ? "bg-rose-600 text-white shadow-sm"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                          }`}
                      >
                        <HeartPulse className="h-4 w-4" />
                        Sakit
                      </button>
                      {abs && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickMark(row, "ALPA")}
                          title="Reset ke Belum Absen"
                          className="col-span-3 inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 sm:col-span-1"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span className="sm:hidden">Reset</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-3">
            <PaginationControls
              currentPage={safePage}
              pageSize={pageSize}
              totalItems={filteredRows.length}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="peserta"
            />
          </div>
              </>
            );
          })()}
        </div>
      )}

      <AlasanModal
        target={alasanTarget}
        onClose={() => setAlasanTarget(null)}
        onConfirm={async (alasan) => {
          if (!alasanTarget) return;
          setBusyAnggotaId(alasanTarget.anggotaId);
          await onMarkAttendance(
            alasanTarget.anggotaId,
            alasanTarget.status,
            alasan
          );
          setBusyAnggotaId(null);
          setAlasanTarget(null);
        }}
      />
    </div>
  );
}
