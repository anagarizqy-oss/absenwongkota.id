"use client";

import React, { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import {
  KATEGORI_USIA_META,
  SELECTABLE_KATEGORI_USIA,
  formatTargetKategoriLabel,
} from "@/lib/kategori-usia";
import {
  formatTargetPengurusLabel,
  getAllowedTargetPengurusOptions,
} from "@/lib/kepengurusan";
import type {
  KategoriUsiaType,
  MateriItem,
  RoleAdminType,
  SesiSummary,
  TargetPesertaType,
  TingkatSesiType,
} from "@/lib/types";

interface SessionFormModalProps {
  open: boolean;
  adminRole: RoleAdminType;
  editingSesi?: SesiSummary | null;
  onClose: () => void;
  onCreated?: (sesi: SesiSummary) => void;
  onUpdated?: (sesi: SesiSummary) => void;
}

export function SessionFormModal({
  open,
  adminRole,
  editingSesi = null,
  onClose,
  onCreated,
  onUpdated,
}: SessionFormModalProps) {
  if (!open) return null;

  return (
    <SessionFormInner
      key={editingSesi ? `edit-${editingSesi.id}` : "new"}
      adminRole={adminRole}
      editingSesi={editingSesi}
      onClose={onClose}
      onCreated={onCreated}
      onUpdated={onUpdated}
    />
  );
}

function SessionFormInner({
  adminRole,
  editingSesi,
  onClose,
  onCreated,
  onUpdated,
}: {
  adminRole: RoleAdminType;
  editingSesi: SesiSummary | null;
  onClose: () => void;
  onCreated?: (sesi: SesiSummary) => void;
  onUpdated?: (sesi: SesiSummary) => void;
}) {
  const isEditing = Boolean(editingSesi);
  const todayIso = new Date().toISOString().slice(0, 10);
  const [judulAgenda, setJudulAgenda] = useState(
    editingSesi?.judulAgenda ?? ""
  );
  const [tanggal, setTanggal] = useState(
    editingSesi ? editingSesi.tanggal.slice(0, 10) : todayIso
  );
  const [jamMulai, setJamMulai] = useState(editingSesi?.jamMulai ?? "08:00");
  const [jamSelesai, setJamSelesai] = useState(
    editingSesi?.jamSelesai ?? "10:00"
  );
  const [tempat, setTempat] = useState(editingSesi?.tempat ?? "");
  const [targetPeserta, setTargetPeserta] = useState<TargetPesertaType>(
    editingSesi?.targetPeserta ?? "UMUM"
  );
  const [targetKategori, setTargetKategori] = useState<KategoriUsiaType[]>(
    editingSesi?.targetKategori ?? []
  );
  const [targetPengurus, setTargetPengurus] = useState<TingkatSesiType[]>(
    editingSesi?.targetPengurus ?? []
  );
  const [isAktif, setIsAktif] = useState(editingSesi?.isAktif ?? true);
  const [daftarMateri, setDaftarMateri] = useState<MateriItem[]>(
    editingSesi?.daftarMateri && editingSesi.daftarMateri.length > 0
      ? editingSesi.daftarMateri
      : [{ materi: "", pemateri: "" }]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleKategori = (kat: KategoriUsiaType) => {
    setTargetKategori((prev) => {
      const exists = prev.includes(kat);
      const next = exists ? prev.filter((item) => item !== kat) : [...prev, kat];
      if (next.length >= SELECTABLE_KATEGORI_USIA.length) {
        return [];
      }
      return next;
    });
  };

  const allowedPengurusOptions = getAllowedTargetPengurusOptions(adminRole);

  const togglePengurus = (tingkat: TingkatSesiType) => {
    setTargetPengurus((prev) =>
      prev.includes(tingkat)
        ? prev.filter((t) => t !== tingkat)
        : [...prev, tingkat]
    );
  };

  const addMateriRow = () => {
    setDaftarMateri((prev) => [...prev, { materi: "", pemateri: "" }]);
  };

  const removeMateriRow = (idx: number) => {
    setDaftarMateri((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
    );
  };

  const updateMateriRow = (
    idx: number,
    field: "materi" | "pemateri",
    value: string
  ) => {
    setDaftarMateri((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const endpoint = editingSesi ? `/api/sesi/${editingSesi.id}` : "/api/sesi";
      const method = editingSesi ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judulAgenda,
          tanggal,
          jamMulai,
          jamSelesai,
          tempat,
          targetPeserta,
          targetKategori,
          targetPengurus,
          daftarMateri,
          isAktif,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEditing
              ? "Gagal memperbarui sesi pengajian."
              : "Gagal membuat sesi pengajian.")
        );
        setSaving(false);
        return;
      }
      setSaving(false);
      if (isEditing) {
        onUpdated?.(data.sesi);
      } else {
        onCreated?.(data.sesi);
      }
      onClose();
    } catch {
      setError("Terjadi kesalahan jaringan.");
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {isEditing ? "Edit Sesi Pengajian" : "Buat Sesi Pengajian Baru"}
            </h3>
            <p className="text-xs text-slate-500">
              {isEditing && editingSesi
                ? `Kode QR (${editingSesi.kodeSesi}) tetap dipertahankan dan tidak berubah.`
                : "Status buka/tutup absensi dikontrol manual oleh admin pemilik sesi."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Judul Agenda
            </label>
            <input
              type="text"
              required
              value={judulAgenda}
              onChange={(e) => setJudulAgenda(e.target.value)}
              placeholder="Contoh: Pengajian Rutin Akhir Bulan"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Target Peserta Kegiatan
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  id: "UMUM" as const,
                  label: "Umum (L & P)",
                  activeCls: "border-emerald-600 bg-emerald-600 text-white",
                },
                {
                  id: "LAKI_LAKI" as const,
                  label: "Khusus Laki-laki",
                  activeCls: "border-sky-600 bg-sky-600 text-white",
                },
                {
                  id: "PEREMPUAN" as const,
                  label: "Khusus Perempuan",
                  activeCls: "border-rose-600 bg-rose-600 text-white",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetPeserta(opt.id)}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold transition ${
                    targetPeserta === opt.id
                      ? `${opt.activeCls} shadow-xs`
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Pilih gender peserta yang mengikuti kegiatan ini.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Target Kategori Usia (Boleh pilih lebih dari satu)
              </label>
              <span className="text-[11px] font-semibold text-emerald-700">
                {formatTargetKategoriLabel(targetKategori)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setTargetKategori([])}
                className={`flex min-h-[42px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition ${
                  targetKategori.length === 0
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="text-xs font-bold">Semua Usia</span>
                <span
                  className={`text-[10px] ${
                    targetKategori.length === 0
                      ? "text-emerald-100"
                      : "text-slate-400"
                  }`}
                >
                  Usia Dini – Lansia
                </span>
              </button>

              {SELECTABLE_KATEGORI_USIA.map((kat) => {
                const meta = KATEGORI_USIA_META[kat];
                const selected = targetKategori.includes(kat);
                return (
                  <button
                    key={kat}
                    type="button"
                    onClick={() => toggleKategori(kat)}
                    className={`flex min-h-[42px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition ${
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/25"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          selected ? "bg-emerald-600" : meta.dotClass
                        }`}
                      />
                      {meta.shortLabel}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {meta.rangeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Sistem otomatis memilih anggota kelompok yang sesuai gender &amp;
              kategori usia terpilih pada daftar absensi dan QR.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Jenis Kepesertaan / Pengurus (Wajib Kiayi &amp; Wakil Kiayi)
              </label>
              <span className="text-[11px] font-semibold text-amber-700">
                {formatTargetPengurusLabel(targetPengurus)}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTargetPengurus([])}
                className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition ${
                  targetPengurus.length === 0
                    ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="text-xs font-bold">Semua Jamaah</span>
                <span
                  className={`text-[10px] ${
                    targetPengurus.length === 0
                      ? "text-emerald-100"
                      : "text-slate-400"
                  }`}
                >
                  Pengajian umum (bukan khusus pengurus)
                </span>
              </button>

              {allowedPengurusOptions.map((opt) => {
                const selected = targetPengurus.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => togglePengurus(opt.id)}
                    className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition ${
                      selected
                        ? "border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-400/30"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span className="text-[10px] text-slate-500">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {adminRole === "DAERAH" || adminRole === "DESA"
                ? "Boleh pilih lebih dari satu tingkat pengurus. Bapak Kiayi & Wakil Kiayi di tingkat terpilih otomatis wajib ikut."
                : "Jika dipilih Pengurus Kelompok, Bapak Kiayi & Wakil Kiayi kelompok otomatis wajib ikut."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tanggal
              </label>
              <input
                type="date"
                required
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Jam Mulai
              </label>
              <input
                type="time"
                required
                value={jamMulai}
                onChange={(e) => setJamMulai(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Jam Selesai
              </label>
              <input
                type="time"
                required
                value={jamSelesai}
                onChange={(e) => setJamSelesai(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Tempat
            </label>
            <input
              type="text"
              required
              value={tempat}
              onChange={(e) => setTempat(e.target.value)}
              placeholder="Contoh: Masjid Baitul Makmur"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Daftar Materi &amp; Pemateri
              </label>
              <button
                type="button"
                onClick={addMateriRow}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris
              </button>
            </div>
            <div className="space-y-2">
              {daftarMateri.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={row.materi}
                    onChange={(e) =>
                      updateMateriRow(idx, "materi", e.target.value)
                    }
                    placeholder="Materi (cth: Makna Al-Quran)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600"
                  />
                  <input
                    type="text"
                    required
                    value={row.pemateri}
                    onChange={(e) =>
                      updateMateriRow(idx, "pemateri", e.target.value)
                    }
                    placeholder="Pemateri (cth: Bp Imran)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600"
                  />
                  {daftarMateri.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMateriRow(idx)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-rose-500 hover:bg-rose-50"
                      aria-label="Hapus baris materi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <input
              type="checkbox"
              checked={isAktif}
              onChange={(e) => setIsAktif(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span className="text-sm font-medium text-slate-700">
              Langsung buka absensi (QR &amp; Notifikasi aktif)
            </span>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving
                ? "Menyimpan..."
                : isEditing
                  ? "Simpan Perubahan"
                  : "Simpan Sesi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
