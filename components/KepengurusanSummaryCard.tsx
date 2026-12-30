"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Crown,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { PERAN_PENGURUS_META } from "@/lib/kepengurusan";
import type {
  AdminSession,
  AnggotaAttendanceRow,
  PeranPengurusType,
} from "@/lib/types";

interface KepengurusanSummaryCardProps {
  admin: AdminSession;
  anggotaRows: AnggotaAttendanceRow[];
  onRefresh: () => Promise<void>;
}

export function KepengurusanSummaryCard({
  admin,
  anggotaRows,
  onRefresh,
}: KepengurusanSummaryCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [selectedAnggotaId, setSelectedAnggotaId] = useState<number>(0);
  const [peran, setPeran] = useState<PeranPengurusType>("PENGURUS");
  const [jabatan, setJabatan] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Anggota yang sudah punya peran di tingkat admin saat ini
  const levelAssignments = useMemo(() => {
    const list: Array<{
      kepengurusanId: number;
      anggota: AnggotaAttendanceRow;
      peran: PeranPengurusType;
      jabatan: string | null;
    }> = [];

    for (const row of anggotaRows) {
      const match = row.kepengurusans.find((k) => {
        if (k.tingkat !== admin.role) return false;
        if (admin.role === "DESA") return k.desaId === admin.desaId;
        if (admin.role === "KELOMPOK") return k.kelompokId === admin.kelompokId;
        return true;
      });
      if (match) {
        list.push({
          kepengurusanId: match.id,
          anggota: row,
          peran: match.peran,
          jabatan: match.jabatan,
        });
      }
    }
    return list;
  }, [anggotaRows, admin]);

  const kiayiList = useMemo(
    () => levelAssignments.filter((x) => x.peran === "KIAYI"),
    [levelAssignments]
  );
  const wakilList = useMemo(
    () => levelAssignments.filter((x) => x.peran === "WAKIL_KIAYI"),
    [levelAssignments]
  );
  const pengurusList = useMemo(
    () => levelAssignments.filter((x) => x.peran === "PENGURUS"),
    [levelAssignments]
  );

  const searchableMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    const list = q
      ? anggotaRows.filter(
          (a) =>
            a.nama.toLowerCase().includes(q) ||
            a.kelompokNama.toLowerCase().includes(q) ||
            a.desaNama.toLowerCase().includes(q)
        )
      : anggotaRows;
    return list.slice(0, 80);
  }, [anggotaRows, memberQuery]);

  const openModal = (presetPeran: PeranPengurusType = "PENGURUS") => {
    setPeran(presetPeran);
    setJabatan("");
    setMemberQuery("");
    setSelectedAnggotaId(0);
    setError("");
    setModalOpen(true);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnggotaId) {
      setError("Pilih anggota dari daftar terlebih dahulu.");
      return;
    }
    if (peran === "PENGURUS" && jabatan.trim().length < 2) {
      setError("Tuliskan bagian/jabatan pengurus minimal 2 karakter.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/kepengurusan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          anggotaId: selectedAnggotaId,
          peran,
          jabatan: peran === "PENGURUS" ? jabatan.trim() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan status kepengurusan.");
        setSaving(false);
        return;
      }
      setModalOpen(false);
      setSuccessMsg("Status pengurus / kiayi berhasil dikonfirmasi pada data anggota.");
      setTimeout(() => setSuccessMsg(""), 4000);
      await onRefresh();
    } catch {
      setError("Terjadi kesalahan koneksi.");
    }
    setSaving(false);
  };

  const handleRemove = async (kepengurusanId: number, nama: string) => {
    if (!confirm(`Lepas status kepengurusan/kiayi untuk "${nama}"?`)) return;
    setRemovingId(kepengurusanId);
    try {
      const res = await fetch(`/api/kepengurusan/${kepengurusanId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await onRefresh();
      }
    } finally {
      setRemovingId(null);
    }
  };

  const levelTitle =
    admin.role === "DAERAH"
      ? "Tingkat Daerah Wonogiri Kota"
      : admin.role === "DESA"
        ? `Tingkat Desa ${admin.desaNama ?? ""}`
        : `Tingkat Kelompok ${admin.kelompokNama ?? ""}`;

  return (
    <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Struktur Kiayi &amp; Pengurus — {levelTitle}
            </h2>
            <p className="text-xs text-slate-500">
              Maksimal <strong>1 Bapak Kiayi</strong> dan{" "}
              <strong>2 Wakil Kiayi</strong>. Pengurus bisa diketik bebas bagiannya
              dan otomatis terkonfirmasi di data anggota.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openModal("PENGURUS")}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
        >
          <Plus className="h-4 w-4" />
          Tetapkan Pengurus / Kiayi
        </button>
      </div>

      {successMsg && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          {successMsg}
        </div>
      )}

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {/* Bapak Kiayi (Maks 1) */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
              <Crown className="h-4 w-4 text-amber-600" />
              Bapak Kiayi ({kiayiList.length}/1)
            </span>
            {kiayiList.length < 1 && (
              <button
                type="button"
                onClick={() => openModal("KIAYI")}
                className="text-[11px] font-bold text-amber-700 hover:underline"
              >
                + Pilih Kiayi
              </button>
            )}
          </div>
          <div className="mt-2.5 space-y-2">
            {kiayiList.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ditetapkan</p>
            ) : (
              kiayiList.map((item) => (
                <div
                  key={item.kepengurusanId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {item.anggota.nama}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {item.anggota.kelompokNama} • Desa {item.anggota.desaNama}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === item.kepengurusanId}
                    onClick={() =>
                      handleRemove(item.kepengurusanId, item.anggota.nama)
                    }
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Lepas status Kiayi"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Wakil Kiayi (Maks 2) */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-900">
              <Shield className="h-4 w-4 text-indigo-600" />
              Wakil Kiayi ({wakilList.length}/2)
            </span>
            {wakilList.length < 2 && (
              <button
                type="button"
                onClick={() => openModal("WAKIL_KIAYI")}
                className="text-[11px] font-bold text-indigo-700 hover:underline"
              >
                + Pilih Wakil
              </button>
            )}
          </div>
          <div className="mt-2.5 space-y-2">
            {wakilList.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ditetapkan</p>
            ) : (
              wakilList.map((item, idx) => (
                <div
                  key={item.kepengurusanId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {idx + 1}. {item.anggota.nama}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {item.anggota.kelompokNama} • Desa {item.anggota.desaNama}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === item.kepengurusanId}
                    onClick={() =>
                      handleRemove(item.kepengurusanId, item.anggota.nama)
                    }
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Lepas status Wakil Kiayi"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pengurus Umum */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              Pengurus Bagian ({pengurusList.length})
            </span>
            <button
              type="button"
              onClick={() => openModal("PENGURUS")}
              className="text-[11px] font-bold text-emerald-700 hover:underline"
            >
              + Tambah
            </button>
          </div>
          <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {pengurusList.length === 0 ? (
              <p className="text-xs text-slate-400">
                Belum ada anggota yang ditandai sebagai pengurus.
              </p>
            ) : (
              pengurusList.map((item) => (
                <div
                  key={item.kepengurusanId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {item.anggota.nama}
                    </div>
                    <div className="truncate text-[11px] font-semibold text-emerald-700">
                      Bagian: {item.jabatan || "Pengurus"}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === item.kepengurusanId}
                    onClick={() =>
                      handleRemove(item.kepengurusanId, item.anggota.nama)
                    }
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Lepas status Pengurus"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal Tetapkan Pengurus / Kiayi */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tetapkan Pengurus / Kiayi — {levelTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Otomatis terkonfirmasi di data anggota setelah disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  1. Pilih Peran di {levelTitle}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["PENGURUS", "KIAYI", "WAKIL_KIAYI"] as const).map((p) => {
                    const meta = PERAN_PENGURUS_META[p];
                    const active = peran === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPeran(p)}
                        className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold transition ${
                          active
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {p === "KIAYI"
                          ? `Kiayi (${kiayiList.length}/1)`
                          : p === "WAKIL_KIAYI"
                            ? `Wakil Kiayi (${wakilList.length}/2)`
                            : meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {peran === "PENGURUS" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    2. Bagian / Jabatan Pengurus (Ketik Bebas)
                  </label>
                  <input
                    type="text"
                    required
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    placeholder="Contoh: Ketua, Sekretaris, Penerobos, Bendahara, Keputrian..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {peran === "PENGURUS" ? "3." : "2."} Cari &amp; Pilih Anggota
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="Ketik nama anggota atau kelompok..."
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {searchableMembers.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Anggota tidak ditemukan.
                    </div>
                  ) : (
                    searchableMembers.map((a) => {
                      const active = selectedAnggotaId === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAnggotaId(a.id)}
                          className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition ${
                            active
                              ? "bg-emerald-600 font-bold text-white"
                              : "bg-white text-slate-800 hover:bg-emerald-50"
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{a.nama}</div>
                            <div
                              className={`text-[11px] ${
                                active ? "text-emerald-100" : "text-slate-400"
                              }`}
                            >
                              {a.kelompokNama} • Desa {a.desaNama}
                            </div>
                          </div>
                          {active && <span className="text-[11px]">Dipilih</span>}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Konfirmasi & Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
