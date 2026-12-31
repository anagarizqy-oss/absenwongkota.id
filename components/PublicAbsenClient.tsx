"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  HeartPulse,
  Lock,
  Mail,
  MapPin,
  Search,
  UserPlus,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import {
  formatJamWib,
  formatTanggalIndo,
  formatTargetPesertaLabel,
} from "@/lib/format";
import { formatTargetKategoriLabel } from "@/lib/kategori-usia";
import { formatTargetPengurusLabel } from "@/lib/kepengurusan";
import type {
  KategoriUsiaType,
  MateriItem,
  TargetPesertaType,
  TingkatSesiType,
} from "@/lib/types";

export interface PublicAnggotaOption {
  id: number;
  nama: string;
  isBaru: boolean;
}

export interface PublicKelompokData {
  id: number;
  nama: string;
  desaId: number;
  anggotasLoaded?: boolean;
  anggotas: PublicAnggotaOption[];
}

export interface PublicDesaData {
  id: number;
  nama: string;
  kelompoks: PublicKelompokData[];
}

export interface PublicSesiData {
  kodeSesi: string;
  judulAgenda: string;
  tingkat: TingkatSesiType;
  targetPeserta: TargetPesertaType;
  targetKategori: KategoriUsiaType[];
  targetPengurus?: TingkatSesiType[];
  targetAnggotaIds?: number[];
  desaId: number | null;
  desaNama: string | null;
  kelompokId: number | null;
  kelompokNama: string | null;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  tempat: string;
  daftarMateri: MateriItem[];
  isAktif: boolean;
}

interface PublicAbsenClientProps {
  found: boolean;
  sesi: PublicSesiData | null;
  desas: PublicDesaData[];
}

export function PublicAbsenClient({
  found,
  sesi,
  desas,
}: PublicAbsenClientProps) {
  const [email, setEmail] = useState("");
  const [selectedDesaId, setSelectedDesaId] = useState<number>(
    sesi?.desaId ?? desas[0]?.id ?? 0
  );
  const [selectedKelompokId, setSelectedKelompokId] = useState<number>(
    sesi?.kelompokId ?? desas[0]?.kelompoks[0]?.id ?? 0
  );
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedAnggotaId, setSelectedAnggotaId] = useState<number | null>(
    null
  );
  const [isNamaBaru, setIsNamaBaru] = useState(false);
  const [namaBaru, setNamaBaru] = useState("");
  const [jenisKelaminBaru, setJenisKelaminBaru] = useState<
    "LAKI_LAKI" | "PEREMPUAN"
  >("LAKI_LAKI");
  const [status, setStatus] = useState<"HADIR" | "IZIN" | "SAKIT">("HADIR");
  const [alasan, setAlasan] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [anggotaCache, setAnggotaCache] = useState<
    Record<number, PublicAnggotaOption[]>
  >(() => {
    const initial: Record<number, PublicAnggotaOption[]> = {};
    for (const d of desas) {
      for (const k of d.kelompoks) {
        if (k.anggotasLoaded || k.anggotas.length > 0) {
          initial[k.id] = k.anggotas;
        }
      }
    }
    return initial;
  });
  const [receipt, setReceipt] = useState<{
    nama: string;
    kelompok: string;
    desa: string;
    email: string;
    status: string;
    alasan: string | null;
    waktu: string;
  } | null>(null);

  const activeDesa = useMemo(
    () => desas.find((d) => d.id === selectedDesaId) ?? desas[0],
    [desas, selectedDesaId]
  );

  const kelompokOptions = useMemo(
    () => activeDesa?.kelompoks ?? [],
    [activeDesa]
  );

  const activeKelompok = useMemo(
    () =>
      kelompokOptions.find((k) => k.id === selectedKelompokId) ??
      kelompokOptions[0],
    [kelompokOptions, selectedKelompokId]
  );

  const activeKelompokId = activeKelompok?.id ?? 0;
  const activeKelompokCached = activeKelompokId
    ? anggotaCache[activeKelompokId]
    : undefined;

  useEffect(() => {
    if (
      !sesi ||
      !sesi.isAktif ||
      !activeKelompokId ||
      activeKelompokCached !== undefined
    ) {
      return;
    }

    let cancelled = false;
    fetch(
      `/api/public/sesi/${encodeURIComponent(sesi.kodeSesi)}/anggota?kelompokId=${activeKelompokId}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat daftar nama.");
        }
        return (json.anggotas ?? []) as PublicAnggotaOption[];
      })
      .then((list) => {
        if (!cancelled) {
          setAnggotaCache((prev) => ({ ...prev, [activeKelompokId]: list }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAnggotaCache((prev) => ({ ...prev, [activeKelompokId]: [] }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sesi, activeKelompokId, activeKelompokCached]);

  const filteredAnggotas = useMemo(() => {
    const list = activeKelompokCached ?? activeKelompok?.anggotas ?? [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) => a.nama.toLowerCase().includes(q));
  }, [activeKelompokCached, activeKelompok, memberSearch]);

  const isLoadingAnggotas =
    Boolean(sesi?.isAktif) &&
    activeKelompokId > 0 &&
    activeKelompokCached === undefined;

  const handleDesaChange = (nextDesaId: number) => {
    setSelectedDesaId(nextDesaId);
    const nextDesa = desas.find((d) => d.id === nextDesaId);
    setSelectedKelompokId(nextDesa?.kelompoks[0]?.id ?? 0);
    setSelectedAnggotaId(null);
    setMemberSearch("");
  };

  const handleKelompokChange = (nextKelompokId: number) => {
    setSelectedKelompokId(nextKelompokId);
    setSelectedAnggotaId(null);
    setMemberSearch("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesi) return;
    setError("");

    if (!isNamaBaru && !selectedAnggotaId) {
      setError(
        "Silakan pilih nama Anda dari daftar atau klik '+ Nama saya belum terdaftar'."
      );
      return;
    }

    if ((status === "IZIN" || status === "SAKIT") && !alasan.trim()) {
      setError(`Alasan wajib diisi apabila memilih status ${status}.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/absen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kodeSesi: sesi.kodeSesi,
          email,
          kelompokId:
            sesi.tingkat === "KELOMPOK"
              ? sesi.kelompokId
              : activeKelompok?.id ?? selectedKelompokId,
          anggotaId: isNamaBaru ? null : selectedAnggotaId,
          isNamaBaru,
          namaBaru,
          jenisKelaminBaru,
          status,
          alasan,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan presensi.");
        setSubmitting(false);
        return;
      }
      setReceipt(json.data);
    } catch {
      setError("Terjadi kesalahan koneksi. Silakan coba lagi.");
    }
    setSubmitting(false);
  };

  if (!found || !sesi || !sesi.isAktif) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Lock className="h-7 w-7" />
          </div>
          <div className="mt-5 flex justify-center">
            <BrandLogo size="sm" />
          </div>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            {!found
              ? "Kode Sesi Tidak Ditemukan"
              : "Sesi Absensi Belum Dibuka / Sudah Ditutup"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {!found
              ? "Tautan QR presensi tidak valid atau sesi pengajian telah dihapus."
              : `Presensi untuk "${sesi?.judulAgenda ?? "Pengajian"}" saat ini sedang ditutup oleh admin. Silakan hubungi panitia atau admin kelompok setempat.`}
          </p>
        </div>
      </div>
    );
  }

  if (receipt) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-emerald-200 bg-white p-7 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-slate-900">
              Presensi Berhasil Tercatat
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Jazakumullahu khairan telah mengisi daftar hadir.
            </p>
          </div>

          <div className="mt-6 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Agenda</span>
              <span className="text-right font-bold text-slate-900">
                {sesi.judulAgenda}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Nama</span>
              <span className="text-right font-bold text-slate-900">
                {receipt.nama}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Wilayah</span>
              <span className="text-right font-medium text-slate-800">
                {receipt.kelompok} (Desa {receipt.desa})
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Email</span>
              <span className="text-right font-medium text-slate-800">
                {receipt.email}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Status</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  receipt.status === "HADIR"
                    ? "bg-emerald-100 text-emerald-800"
                    : receipt.status === "IZIN"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                }`}
              >
                {receipt.status}
              </span>
            </div>
            {receipt.alasan && (
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Alasan</span>
                <span className="text-right text-slate-700">
                  {receipt.alasan}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-slate-500">Waktu</span>
              <span className="font-mono text-xs font-semibold text-slate-700">
                {formatJamWib(receipt.waktu)}
              </span>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-400">
            Anda dapat menutup halaman ini sekarang.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="rounded-2xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-600 p-6 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <BrandLogo size="sm" inverted />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
              Presensi Dibuka
            </span>
          </div>

          <h1 className="mt-4 text-xl font-extrabold leading-tight sm:text-2xl">
            {sesi.judulAgenda}
          </h1>

          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              {formatTargetPesertaLabel(sesi.targetPeserta)}
            </span>
            <span className="inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              {formatTargetKategoriLabel(sesi.targetKategori)}
            </span>
            {sesi.targetAnggotaIds && sesi.targetAnggotaIds.length > 0 ? (
              <span className="inline-flex rounded-full bg-violet-400/30 px-2.5 py-0.5 text-[11px] font-bold text-violet-100 ring-1 ring-violet-300/40">
                Khusus {sesi.targetAnggotaIds.length} Orang Terpilih
              </span>
            ) : (
              sesi.targetPengurus &&
              sesi.targetPengurus.length > 0 && (
                <span className="inline-flex rounded-full bg-amber-400/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 ring-1 ring-amber-300/40">
                  {formatTargetPengurusLabel(sesi.targetPengurus)}
                </span>
              )
            )}
          </div>

          <div className="mt-3 space-y-1.5 text-xs text-emerald-50">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-emerald-200" />
              <span>{formatTanggalIndo(sesi.tanggal)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-emerald-200" />
              <span>
                {sesi.jamMulai} – {sesi.jamSelesai} WIB
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-emerald-200" />
              <span>{sesi.tempat}</span>
            </div>
          </div>

          {sesi.daftarMateri.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {sesi.daftarMateri.map((m, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white ring-1 ring-white/15"
                >
                  <BookOpen className="h-3 w-3 text-emerald-200" />
                  {m.materi} / {m.pemateri}
                </span>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div>
            <label
              htmlFor="email-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700"
            >
              1. Alamat Email Aktif
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@gmail.com"
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Berlaku 1 email untuk 1 kali presensi pada sesi ini.
            </p>
          </div>

          {sesi.tingkat === "DAERAH" && (
            <div>
              <label
                htmlFor="public-desa"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                2. Pilih Desa
              </label>
              <select
                id="public-desa"
                value={activeDesa?.id ?? 0}
                onChange={(e) => handleDesaChange(Number(e.target.value))}
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
              >
                {desas.map((d) => (
                  <option key={d.id} value={d.id}>
                    Desa {d.nama}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(sesi.tingkat === "DAERAH" || sesi.tingkat === "DESA") && (
            <div>
              <label
                htmlFor="public-kelompok"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                {sesi.tingkat === "DAERAH" ? "3. Pilih Kelompok" : "2. Pilih Kelompok"}
              </label>
              <select
                id="public-kelompok"
                value={activeKelompok?.id ?? 0}
                onChange={(e) => handleKelompokChange(Number(e.target.value))}
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
              >
                {kelompokOptions.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                {sesi.tingkat === "DAERAH"
                  ? "4. Pilih Nama Anggota"
                  : sesi.tingkat === "DESA"
                    ? "3. Pilih Nama Anggota"
                    : "2. Pilih Nama Anggota"}
              </label>
              {(!sesi.targetPengurus || sesi.targetPengurus.length === 0) &&
                (!sesi.targetAnggotaIds ||
                  sesi.targetAnggotaIds.length === 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setIsNamaBaru((v) => !v);
                    setSelectedAnggotaId(null);
                    setError("");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {isNamaBaru
                    ? "Pilih dari daftar"
                    : "+ Nama saya belum terdaftar"}
                </button>
              )}
            </div>

            {isNamaBaru ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={namaBaru}
                  onChange={(e) => setNamaBaru(e.target.value)}
                  placeholder="Ketik nama lengkap Anda..."
                  className="min-h-[46px] w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3.5 text-sm font-medium text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                />
                {sesi.targetPeserta === "UMUM" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setJenisKelaminBaru("LAKI_LAKI")}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                        jenisKelaminBaru === "LAKI_LAKI"
                          ? "border-sky-600 bg-sky-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-sky-50"
                      }`}
                    >
                      Laki-laki
                    </button>
                    <button
                      type="button"
                      onClick={() => setJenisKelaminBaru("PEREMPUAN")}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                        jenisKelaminBaru === "PEREMPUAN"
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-rose-50"
                      }`}
                    >
                      Perempuan
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                    Kategori otomatis:{" "}
                    {sesi.targetPeserta === "LAKI_LAKI"
                      ? "Laki-laki"
                      : "Perempuan"}
                  </div>
                )}
                <p className="text-[11px] text-emerald-700">
                  Nama baru akan otomatis ditambahkan ke Kelompok{" "}
                  <strong>
                    {activeKelompok?.nama ?? sesi.kelompokNama ?? ""}
                  </strong>
                  .
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Ketik untuk mencari nama Anda..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-10 pr-3.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {isLoadingAnggotas ? (
                    <div className="p-4 text-center text-xs font-medium text-slate-500">
                      Memuat daftar nama anggota...
                    </div>
                  ) : filteredAnggotas.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Nama tidak ditemukan. Klik{" "}
                      <button
                        type="button"
                        onClick={() => setIsNamaBaru(true)}
                        className="font-bold text-emerald-700 underline"
                      >
                        + Nama saya belum terdaftar
                      </button>{" "}
                      untuk mendaftar cepat.
                    </div>
                  ) : (
                    <>
                      {filteredAnggotas.slice(0, 150).map((a) => {
                        const chosen = selectedAnggotaId === a.id;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setSelectedAnggotaId(a.id)}
                            className={`flex min-h-[44px] w-full items-center justify-between px-4 py-2 text-left text-sm transition ${
                              chosen
                                ? "bg-emerald-600 font-bold text-white"
                                : "bg-white font-medium text-slate-800 hover:bg-emerald-50"
                            }`}
                          >
                            <span>{a.nama}</span>
                            {chosen && <CheckCircle2 className="h-4 w-4" />}
                          </button>
                        );
                      })}
                      {filteredAnggotas.length > 150 && (
                        <div className="bg-slate-50 px-3 py-2 text-center text-[11px] font-medium text-slate-500">
                          Menampilkan 150 dari {filteredAnggotas.length} nama.
                          Ketik nama Anda pada pencarian di atas agar cepat ketemu.
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-700">
              Status Kehadiran
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  id: "HADIR" as const,
                  label: "Hadir",
                  icon: CheckCircle2,
                  activeCls: "bg-emerald-600 text-white border-emerald-600 shadow-sm",
                },
                {
                  id: "IZIN" as const,
                  label: "Izin",
                  icon: Clock,
                  activeCls: "bg-amber-500 text-white border-amber-500 shadow-sm",
                },
                {
                  id: "SAKIT" as const,
                  label: "Sakit",
                  icon: HeartPulse,
                  activeCls: "bg-rose-600 text-white border-rose-600 shadow-sm",
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatus(opt.id)}
                    className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition ${
                      active
                        ? opt.activeCls
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {(status === "IZIN" || status === "SAKIT") && (
            <div>
              <label
                htmlFor="alasan-input"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                Alasan {status === "IZIN" ? "Izin" : "Sakit"} (Wajib Diisi)
              </label>
              <textarea
                id="alasan-input"
                rows={3}
                required
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder={
                  status === "IZIN"
                    ? "Tuliskan alasan izin tidak dapat hadir..."
                    : "Tuliskan keterangan sakit..."
                }
                className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <CheckCircle2 className="h-5 w-5" />
            {submitting ? "Mengirim Presensi..." : "Kirim Presensi Sekarang"}
          </button>
        </form>
      </div>
    </div>
  );
}
