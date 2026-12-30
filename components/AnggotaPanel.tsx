"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Download,
  FileSpreadsheet,
  Heart,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { KATEGORI_USIA_META, KATEGORI_USIA_ORDER, formatTanggalLahirIndo, tentukanKategoriUsia } from "@/lib/kategori-usia";
import {
  PERAN_PENGURUS_META,
  formatKepengurusanBadge,
} from "@/lib/kepengurusan";
import { buildWhatsappUrl } from "@/lib/phone";
import { KepengurusanSummaryCard } from "./KepengurusanSummaryCard";
import { PaginationControls } from "./PaginationControls";
import type {
  AdminSession,
  AnggotaAttendanceRow,
  JenisKelaminType,
  KategoriUsiaType,
  PeranPengurusType,
  WilayahBreakdownItem,
} from "@/lib/types";

interface AnggotaPanelProps {
  admin: AdminSession;
  anggotaRows: AnggotaAttendanceRow[];
  desaList: WilayahBreakdownItem[];
  kelompokList: WilayahBreakdownItem[];
  onRefresh: () => Promise<void>;
}

type GenderViewTab = "SPLIT" | "LAKI_LAKI" | "PEREMPUAN";
type GroupMode = "GENDER" | "KATEGORI";

export function AnggotaPanel({
  admin,
  anggotaRows,
  desaList,
  kelompokList,
  onRefresh,
}: AnggotaPanelProps) {
  const [search, setSearch] = useState("");
  const [filterDesaId, setFilterDesaId] = useState<number>(0);
  const [filterKelompokId, setFilterKelompokId] = useState<number>(0);
  const [filterKategori, setFilterKategori] = useState<"ALL" | KategoriUsiaType>("ALL");
  const [filterKepengurusan, setFilterKepengurusan] = useState<
    "ALL" | "PENGURUS_ANY" | "KIAYI_WAKIL"
  >("ALL");
  const [genderTab, setGenderTab] = useState<GenderViewTab>("SPLIT");
  const [groupMode, setGroupMode] = useState<GroupMode>("GENDER");
  const [pageSize, setPageSize] = useState<number>(50);
  const [pageBySection, setPageBySection] = useState<Record<string, number>>({});

  // Add form
  const [newNama, setNewNama] = useState("");
  const [newGender, setNewGender] = useState<JenisKelaminType>("LAKI_LAKI");
  const [newTanggalLahir, setNewTanggalLahir] = useState("");
  const [newStatusMenikah, setNewStatusMenikah] = useState(false);
  const [newNoHp, setNewNoHp] = useState("");
  const [newKelompokId, setNewKelompokId] = useState<number>(
    admin.kelompokId ?? kelompokList[0]?.id ?? 0
  );
  const [adding, setAdding] = useState(false);
  const [addMsg, setAddMsg] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  // Edit modal
  const [editingRow, setEditingRow] = useState<AnggotaAttendanceRow | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editGender, setEditGender] = useState<JenisKelaminType>("LAKI_LAKI");
  const [editTanggalLahir, setEditTanggalLahir] = useState("");
  const [editStatusMenikah, setEditStatusMenikah] = useState(false);
  const [editNoHp, setEditNoHp] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Bulk delete selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkMsg, setBulkMsg] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Quick modal tetapkan pengurus / kiayi per baris anggota
  const [pengurusModalRow, setPengurusModalRow] =
    useState<AnggotaAttendanceRow | null>(null);
  const [modalPeran, setModalPeran] = useState<PeranPengurusType>("PENGURUS");
  const [modalJabatan, setModalJabatan] = useState("");
  const [savingPengurus, setSavingPengurus] = useState(false);
  const [pengurusError, setPengurusError] = useState("");

  // Excel import
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importDefaultGender, setImportDefaultGender] =
    useState<JenisKelaminType>("LAKI_LAKI");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const currentYear = new Date().getFullYear();

  const availableKelompoks = useMemo(() => {
    if (!filterDesaId) return kelompokList;
    return kelompokList.filter((k) => k.desaId === filterDesaId);
  }, [kelompokList, filterDesaId]);

  // Filter berdasarkan desa, kelompok, dan pencarian (sebelum filter kategori agar hitung kategori tetap akurat)
  const scopedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return anggotaRows.filter((a) => {
      if (q && !a.nama.toLowerCase().includes(q)) return false;
      if (filterDesaId && a.desaId !== filterDesaId) return false;
      if (filterKelompokId && a.kelompokId !== filterKelompokId) return false;
      return true;
    });
  }, [anggotaRows, search, filterDesaId, filterKelompokId]);

  const kategoriCounts = useMemo(() => {
    const counts: Record<KategoriUsiaType, number> = {
      USIA_DINI: 0,
      REMAJA: 0,
      USIA_MANDIRI: 0,
      NIKAH: 0,
      LANSIA: 0,
      BELUM_DIKETAHUI: 0,
    };
    for (const row of scopedRows) {
      counts[row.kategoriUsia]++;
    }
    return counts;
  }, [scopedRows]);

  const filteredBase = useMemo(() => {
    return scopedRows.filter((a) => {
      if (filterKategori !== "ALL" && a.kategoriUsia !== filterKategori) {
        return false;
      }
      if (filterKepengurusan === "PENGURUS_ANY") {
        if (a.kepengurusans.length === 0) return false;
      } else if (filterKepengurusan === "KIAYI_WAKIL") {
        if (
          !a.kepengurusans.some(
            (k) => k.peran === "KIAYI" || k.peran === "WAKIL_KIAYI"
          )
        ) {
          return false;
        }
      }
      return true;
    });
  }, [scopedRows, filterKategori, filterKepengurusan]);

  const lakiLakiList = useMemo(
    () => filteredBase.filter((a) => a.jenisKelamin === "LAKI_LAKI"),
    [filteredBase]
  );

  const perempuanList = useMemo(
    () => filteredBase.filter((a) => a.jenisKelamin === "PEREMPUAN"),
    [filteredBase]
  );

  const totalScoped = scopedRows.length;
  const scopedLakiCount = useMemo(
    () => scopedRows.filter((a) => a.jenisKelamin === "LAKI_LAKI").length,
    [scopedRows]
  );
  const scopedPerempuanCount = totalScoped - scopedLakiCount;
  const pctLaki =
    totalScoped > 0 ? Math.round((scopedLakiCount / totalScoped) * 100) : 0;
  const pctPerempuan = totalScoped > 0 ? 100 - pctLaki : 0;

  const newPreview = useMemo(
    () =>
      tentukanKategoriUsia({
        tanggalLahir: newTanggalLahir || null,
        statusMenikah: newStatusMenikah,
        referenceYear: currentYear,
      }),
    [newTanggalLahir, newStatusMenikah, currentYear]
  );

  const editPreview = useMemo(
    () =>
      tentukanKategoriUsia({
        tanggalLahir: editTanggalLahir || null,
        statusMenikah: editStatusMenikah,
        referenceYear: currentYear,
      }),
    [editTanggalLahir, editStatusMenikah, currentYear]
  );

  const exportAnggotaUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (filterDesaId) params.set("desaId", String(filterDesaId));
    if (filterKelompokId) params.set("kelompokId", String(filterKelompokId));
    if (groupMode === "GENDER" && genderTab !== "SPLIT") {
      params.set("jenisKelamin", genderTab);
    }
    if (filterKategori !== "ALL") params.set("kategoriUsia", filterKategori);
    if (search.trim()) params.set("q", search.trim());
    const qs = params.toString();
    return `/api/anggota/export${qs ? `?${qs}` : ""}`;
  }, [
    filterDesaId,
    filterKelompokId,
    groupMode,
    genderTab,
    filterKategori,
    search,
  ]);

  const handleAddAnggota = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddMsg("");
    setAdding(true);
    try {
      const res = await fetch("/api/anggota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: newNama,
          jenisKelamin: newGender,
          tanggalLahir: newTanggalLahir || null,
          statusMenikah: newStatusMenikah,
          noHp: newPreview.kategoriUsia === "USIA_DINI" ? null : newNoHp || null,
          kelompokId:
            admin.role === "KELOMPOK" ? admin.kelompokId : newKelompokId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddMsg(data.error || "Gagal menambah anggota.");
      } else {
        setNewNama("");
        setNewTanggalLahir("");
        setNewStatusMenikah(false);
        setNewNoHp("");
        setAddMsg(
          `Berhasil menambahkan "${data.anggota.nama}" (${
            newGender === "PEREMPUAN" ? "Perempuan" : "Laki-laki"
          } — ${KATEGORI_USIA_META[newPreview.kategoriUsia].shortLabel}).`
        );
        await onRefresh();
      }
    } catch {
      setAddMsg("Terjadi kesalahan jaringan.");
    }
    setAdding(false);
  };

  const handleToggleGender = async (row: AnggotaAttendanceRow) => {
    const nextGender: JenisKelaminType =
      row.jenisKelamin === "LAKI_LAKI" ? "PEREMPUAN" : "LAKI_LAKI";
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/anggota/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jenisKelamin: nextGender }),
      });
      if (res.ok) await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleMenikah = async (row: AnggotaAttendanceRow) => {
    const nextStatus = !row.statusMenikah;
    const confirmText = nextStatus
      ? `Ubah status "${row.nama}" menjadi SUDAH MENIKAH (M)?`
      : `Ubah status "${row.nama}" menjadi BELUM MENIKAH?`;
    if (!confirm(confirmText)) return;

    setBusyId(row.id);
    try {
      const res = await fetch(`/api/anggota/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statusMenikah: nextStatus }),
      });
      if (res.ok) await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (row: AnggotaAttendanceRow) => {
    setEditingRow(row);
    setEditNama(row.nama);
    setEditGender(row.jenisKelamin);
    setEditTanggalLahir(row.tanggalLahir ?? "");
    setEditStatusMenikah(row.statusMenikah);
    setEditNoHp(row.noHp ?? "");
    setEditError("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await fetch(`/api/anggota/${editingRow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: editNama,
          jenisKelamin: editGender,
          tanggalLahir: editTanggalLahir || null,
          statusMenikah: editStatusMenikah,
          noHp:
            editPreview.kategoriUsia === "USIA_DINI"
              ? null
              : editNoHp.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error || "Gagal memperbarui data anggota.");
        setSavingEdit(false);
        return;
      }
      setEditingRow(null);
      await onRefresh();
    } catch {
      setEditError("Terjadi kesalahan koneksi.");
    }
    setSavingEdit(false);
  };

  const handleDeleteAnggota = async (id: number, nama: string) => {
    if (!confirm(`Hapus anggota "${nama}" dari daftar?`)) return;
    await fetch(`/api/anggota/${id}`, { method: "DELETE" });
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    await onRefresh();
  };

  const getOwnLevelKepengurusan = (row: AnggotaAttendanceRow) =>
    row.kepengurusans.find((k) => {
      if (k.tingkat !== admin.role) return false;
      if (admin.role === "DESA") return k.desaId === admin.desaId;
      if (admin.role === "KELOMPOK") return k.kelompokId === admin.kelompokId;
      return true;
    }) ?? null;

  const openPengurusModal = (row: AnggotaAttendanceRow) => {
    const existing = getOwnLevelKepengurusan(row);
    setPengurusModalRow(row);
    setModalPeran(existing?.peran ?? "PENGURUS");
    setModalJabatan(existing?.jabatan ?? "");
    setPengurusError("");
  };

  const handleSavePengurus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pengurusModalRow) return;
    if (modalPeran === "PENGURUS" && modalJabatan.trim().length < 2) {
      setPengurusError("Tuliskan bagian/jabatan pengurus minimal 2 karakter.");
      return;
    }

    setSavingPengurus(true);
    setPengurusError("");
    try {
      const res = await fetch("/api/kepengurusan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          anggotaId: pengurusModalRow.id,
          peran: modalPeran,
          jabatan: modalPeran === "PENGURUS" ? modalJabatan.trim() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPengurusError(json.error || "Gagal menyimpan status kepengurusan.");
        setSavingPengurus(false);
        return;
      }
      setPengurusModalRow(null);
      await onRefresh();
    } catch {
      setPengurusError("Terjadi kesalahan koneksi.");
    }
    setSavingPengurus(false);
  };

  const handleRemoveOwnPengurus = async (kepengurusanId: number) => {
    setSavingPengurus(true);
    setPengurusError("");
    try {
      const res = await fetch(`/api/kepengurusan/${kepengurusanId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setPengurusError(json.error || "Gagal menghapus status pengurus.");
        setSavingPengurus(false);
        return;
      }
      setPengurusModalRow(null);
      await onRefresh();
    } catch {
      setPengurusError("Terjadi kesalahan koneksi.");
    }
    setSavingPengurus(false);
  };

  const validSelectedSet = useMemo(() => {
    const valid = new Set(anggotaRows.map((r) => r.id));
    return new Set(selectedIds.filter((id) => valid.has(id)));
  }, [anggotaRows, selectedIds]);

  const visibleSelectedIds = useMemo(
    () =>
      filteredBase
        .filter((row) => validSelectedSet.has(row.id))
        .map((row) => row.id),
    [filteredBase, validSelectedSet]
  );

  const allFilteredSelected =
    filteredBase.length > 0 && visibleSelectedIds.length === filteredBase.length;

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectSection = (rows: AnggotaAttendanceRow[]) => {
    const sectionIds = rows.map((r) => r.id);
    if (sectionIds.length === 0) return;
    const allSectionSelected = sectionIds.every((id) =>
      validSelectedSet.has(id)
    );
    if (allSectionSelected) {
      const toRemove = new Set(sectionIds);
      setSelectedIds((prev) => prev.filter((id) => !toRemove.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...sectionIds])));
    }
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredBase.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...filteredBase.map((r) => r.id)]))
      );
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (visibleSelectedIds.length === 0) return;
    if (
      !confirm(
        `Hapus ${visibleSelectedIds.length} anggota yang dipilih?\nRiwayat absensi anggota yang dihapus juga akan terhapus.`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    setBulkMsg(null);
    try {
      const res = await fetch("/api/anggota/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ids", ids: visibleSelectedIds }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBulkMsg({
          ok: false,
          message: json.error || "Gagal menghapus anggota terpilih.",
        });
      } else {
        setSelectedIds([]);
        setBulkMsg({
          ok: true,
          message: `Berhasil menghapus ${json.deletedCount} anggota terpilih.`,
        });
        await onRefresh();
      }
    } catch {
      setBulkMsg({
        ok: false,
        message: "Terjadi kesalahan koneksi saat menghapus data.",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const targetClearKelompokId =
    admin.role === "KELOMPOK" ? admin.kelompokId : filterKelompokId || null;

  const handleClearKelompok = async () => {
    if (!targetClearKelompokId) return;
    const targetKel = kelompokList.find((k) => k.id === targetClearKelompokId);
    const labelKel = targetKel?.nama ?? admin.kelompokNama ?? "kelompok ini";
    if (
      !confirm(
        `PERINGATAN: Hapus SEMUA anggota pada Kelompok ${labelKel}?\nTindakan ini sering dipakai untuk membersihkan data contoh sebelum import Excel baru. Lanjutkan?`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    setBulkMsg(null);
    try {
      const res = await fetch("/api/anggota/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "clear_kelompok",
          kelompokId: targetClearKelompokId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBulkMsg({
          ok: false,
          message: json.error || "Gagal mengosongkan data kelompok.",
        });
      } else {
        setSelectedIds([]);
        setBulkMsg({
          ok: true,
          message: `Berhasil mengosongkan ${json.deletedCount} anggota dari Kelompok ${labelKel}.`,
        });
        await onRefresh();
      }
    } catch {
      setBulkMsg({
        ok: false,
        message: "Terjadi kesalahan koneksi saat mengosongkan kelompok.",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelFile) return;
    setImporting(true);
    setImportResult(null);

    try {
      const formData = new FormData();
      formData.append("file", excelFile);
      formData.append("defaultGender", importDefaultGender);
      const res = await fetch("/api/anggota/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportResult({
          ok: false,
          message: data.error || "Gagal mengimpor Excel.",
        });
      } else {
        const parts: string[] = [];
        parts.push(`${data.importedCount} anggota baru ditambahkan (A–Z)`);
        if (data.updatedCount > 0) {
          parts.push(`${data.updatedCount} anggota diperbarui tgl lahir/status nikahnya`);
        }
        if (data.alreadyExistsCount > 0) {
          parts.push(`${data.alreadyExistsCount} nama tidak berubah`);
        }
        const detectedInfo: string[] = [];
        if (data.detectedBirthCol) detectedInfo.push("Tgl Lahir");
        if (data.detectedStatusCol) detectedInfo.push("Status (M)");
        if (data.detectedGenderCol) detectedInfo.push("JK (L/P)");

        setImportResult({
          ok: true,
          message: `Import selesai! ${parts.join(", ")}.${
            detectedInfo.length > 0
              ? ` Kolom terdeteksi: ${detectedInfo.join(", ")}.`
              : ""
          }`,
        });
        setExcelFile(null);
        await onRefresh();
      }
    } catch {
      setImportResult({
        ok: false,
        message: "Terjadi kesalahan saat mengunggah file.",
      });
    }
    setImporting(false);
  };

  const renderTable = (
    rows: AnggotaAttendanceRow[],
    title: string,
    dotClass: string,
    badgeClass: string,
    subtitle?: string,
    sectionKey: string = title
  ) => {
    const allSectionChecked =
      rows.length > 0 && rows.every((r) => validSelectedSet.has(r.id));
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const currentPage = Math.min(pageBySection[sectionKey] ?? 1, totalPages);
    const startIndex = (currentPage - 1) * pageSize;
    const pagedRows = rows.slice(startIndex, startIndex + pageSize);

    return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex h-2.5 w-2.5 rounded-full ${dotClass}`} />
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClass}`}>
            {rows.length} orang
          </span>
          {subtitle && (
            <span className="text-xs text-slate-400">{subtitle}</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  checked={allSectionChecked}
                  disabled={rows.length === 0}
                  onChange={() => toggleSelectSection(rows)}
                  aria-label={`Pilih semua pada ${title}`}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
              </th>
              <th className="px-3.5 py-3">No</th>
              <th className="px-3.5 py-3">Nama Anggota (A–Z)</th>
              <th className="px-3.5 py-3">L/P</th>
              <th className="px-3.5 py-3">Umur &amp; Tgl Lahir</th>
              <th className="px-3.5 py-3">Kategori &amp; Status</th>
              <th className="px-3.5 py-3">No. HP / WA</th>
              <th className="px-3.5 py-3">Wilayah</th>
              <th className="px-3.5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-6 text-center text-sm text-slate-500"
                >
                  Belum ada data anggota pada kategori ini.
                </td>
              </tr>
            ) : (
              pagedRows.map((a, idx) => {
                const meta = KATEGORI_USIA_META[a.kategoriUsia];
                const isBusy = busyId === a.id;
                const isChecked = validSelectedSet.has(a.id);
                return (
                  <tr
                    key={a.id}
                    className={
                      isChecked
                        ? "bg-emerald-50/50 hover:bg-emerald-50/80"
                        : "hover:bg-slate-50/80"
                    }
                  >
                    <td className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelectRow(a.id)}
                        aria-label={`Pilih ${a.nama}`}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                    </td>
                    <td className="px-3.5 py-3 font-mono text-xs text-slate-400">
                      {startIndex + idx + 1}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-slate-900">
                        {a.nama}
                        {a.isBaru && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Baru (QR)
                          </span>
                        )}
                      </div>
                      {a.kepengurusans.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {a.kepengurusans.map((k) => (
                            <span
                              key={k.id}
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${PERAN_PENGURUS_META[k.peran].badgeClass}`}
                            >
                              {formatKepengurusanBadge(k)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleGender(a)}
                        title="Klik untuk mengganti Laki-laki / Perempuan"
                        className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          a.jenisKelamin === "LAKI_LAKI"
                            ? "bg-sky-50 text-sky-700 ring-1 ring-sky-200 hover:bg-sky-100"
                            : "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100"
                        }`}
                      >
                        {a.jenisKelamin === "LAKI_LAKI"
                          ? "Laki-laki"
                          : "Perempuan"}
                      </button>
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="text-xs font-bold text-slate-800">
                        {a.umur !== null ? `${a.umur} th` : "-"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatTanggalLahirIndo(a.tanggalLahir)}
                      </div>
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.shortLabel}
                        </span>
                        {a.statusMenikah ? (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            M
                          </span>
                        ) : (
                          a.umur !== null &&
                          a.umur >= 17 && (
                            <span className="text-[10px] font-medium text-slate-400">
                              Belum Menikah
                            </span>
                          )
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-xs">
                      {a.kategoriUsia === "USIA_DINI" ? (
                        <span className="text-slate-300">-</span>
                      ) : (() => {
                        const waUrl = buildWhatsappUrl(a.noHp);
                        if (!a.noHp || !waUrl) {
                          return <span className="text-slate-400">-</span>;
                        }
                        return (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Hubungi ${a.nama} via WhatsApp`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{a.noHp}</span>
                          </a>
                        );
                      })()}
                    </td>
                    <td className="px-3.5 py-3 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">
                        {a.kelompokNama}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Desa {a.desaNama}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {(a.kategoriUsia === "USIA_MANDIRI" ||
                          a.kategoriUsia === "NIKAH" ||
                          a.statusMenikah) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleMenikah(a)}
                            title={
                              a.statusMenikah
                                ? "Ubah ke Belum Menikah"
                                : "Tandai Sudah Menikah (M)"
                            }
                            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition ${
                              a.statusMenikah
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                            }`}
                          >
                            <Heart className="h-3 w-3" />
                            <span className="hidden sm:inline">
                              {a.statusMenikah ? "Sudah (M)" : "Set Nikah"}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openPengurusModal(a)}
                          className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition ${
                            getOwnLevelKepengurusan(a)
                              ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              : "border border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                          }`}
                          aria-label={`Atur pengurus ${a.nama}`}
                          title="Atur Status Pengurus / Kiayi"
                        >
                          <Award className="h-3.5 w-3.5" />
                          <span className="hidden xl:inline">Pengurus</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(a)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label={`Edit ${a.nama}`}
                          title="Edit Data & Tanggal Lahir"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnggota(a.id, a.nama)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Hapus ${a.nama}`}
                          title="Hapus Anggota"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationControls
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={rows.length}
        onPageChange={(nextPage) =>
          setPageBySection((prev) => ({ ...prev, [sectionKey]: nextPage }))
        }
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPageBySection({});
        }}
        itemLabel="anggota"
      />
    </div>
    );
  };

  const direktoriSummaryCard = (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Direktori Anggota ({totalScoped})
            </h2>
            <p className="text-xs text-slate-500">
              Persentase gender &amp; kategori usia (patokan tahun {currentYear})
            </p>
          </div>
        </div>
        <a
          href={exportAnggotaUrl}
          download
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Download className="h-3.5 w-3.5" />
          Export Excel
        </a>
      </div>

      {/* Stacked Progress Bar Laki-laki vs Perempuan */}
      <div className="mt-4">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          {totalScoped > 0 && (
            <>
              <div
                className="h-full bg-sky-500 transition-all duration-500"
                style={{ width: `${pctLaki}%` }}
                title={`Laki-laki ${pctLaki}%`}
              />
              <div
                className="h-full bg-rose-500 transition-all duration-500"
                style={{ width: `${pctPerempuan}%` }}
                title={`Perempuan ${pctPerempuan}%`}
              />
            </>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                Laki-laki
              </span>
              <span className="text-lg font-extrabold text-sky-700">
                {pctLaki}%
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-sky-700/80">
              {scopedLakiCount} orang
            </div>
          </div>

          <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Perempuan
              </span>
              <span className="text-lg font-extrabold text-rose-700">
                {pctPerempuan}%
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-rose-700/80">
              {scopedPerempuanCount} orang
            </div>
          </div>
        </div>
      </div>

      {/* Ringkasan Kategori Usia (Clickable filter) */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {KATEGORI_USIA_ORDER.filter(
          (k) => k !== "BELUM_DIKETAHUI" || kategoriCounts[k] > 0
        ).map((kat) => {
          const meta = KATEGORI_USIA_META[kat];
          const count = kategoriCounts[kat];
          const pct = totalScoped > 0 ? Math.round((count / totalScoped) * 100) : 0;
          const active = filterKategori === kat;
          return (
            <button
              key={kat}
              type="button"
              onClick={() =>
                setFilterKategori((prev) => (prev === kat ? "ALL" : kat))
              }
              className={`rounded-xl border p-2.5 text-left transition ${
                active
                  ? "border-emerald-600 bg-emerald-50/90 ring-2 ring-emerald-500/20"
                  : `${meta.cardBorderClass} ${meta.cardBgClass} hover:brightness-95`
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold text-slate-800">
                  {meta.shortLabel}
                </span>
                <span className={`text-xs font-extrabold ${meta.textClass}`}>
                  {count}
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-500">
                <span className="truncate">{meta.rangeLabel}</span>
                <span className="font-semibold">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {admin.role === "KELOMPOK" && direktoriSummaryCard}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Tambah Anggota Baru */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Tambah Anggota Baru
              </h2>
              <p className="text-xs text-slate-500">
                Kategori usia otomatis dihitung dari tahun kelahiran.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddAnggota} className="mt-4 space-y-3">
            {admin.role !== "KELOMPOK" && (
              <select
                value={newKelompokId}
                onChange={(e) => setNewKelompokId(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                {kelompokList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.desaNama} — {k.nama}
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNewGender("LAKI_LAKI")}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition ${
                  newGender === "LAKI_LAKI"
                    ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-sky-50"
                }`}
              >
                Laki-laki
              </button>
              <button
                type="button"
                onClick={() => setNewGender("PEREMPUAN")}
                className={`min-h-[42px] rounded-xl border text-xs font-bold transition ${
                  newGender === "PEREMPUAN"
                    ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-rose-50"
                }`}
              >
                Perempuan
              </button>
            </div>

            <input
              type="text"
              required
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              placeholder="Nama lengkap anggota..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Tanggal Lahir
                </label>
                <input
                  type="date"
                  value={newTanggalLahir}
                  onChange={(e) => setNewTanggalLahir(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex items-end">
                <label className="flex min-h-[42px] w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newStatusMenikah}
                    onChange={(e) => setNewStatusMenikah(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <span>Sudah Menikah (M)</span>
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Nomor HP / WhatsApp Aktif
              </label>
              <input
                type="tel"
                value={newPreview.kategoriUsia === "USIA_DINI" ? "" : newNoHp}
                disabled={newPreview.kategoriUsia === "USIA_DINI"}
                onChange={(e) => setNewNoHp(e.target.value)}
                placeholder={
                  newPreview.kategoriUsia === "USIA_DINI"
                    ? "Otomatis dikosongkan untuk Usia Dini"
                    : "Contoh: 081234567890"
                }
                className="min-h-[42px] w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            {(newTanggalLahir || newStatusMenikah) && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-500">Otomatis:</span>
                {newPreview.umur !== null && (
                  <span className="font-bold text-slate-800">
                    {newPreview.umur} th
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${KATEGORI_USIA_META[newPreview.kategoriUsia].badgeClass}`}
                >
                  {KATEGORI_USIA_META[newPreview.kategoriUsia].label}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={adding}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {adding ? "Menyimpan..." : "Tambah Anggota"}
            </button>

            {addMsg && (
              <p className="text-xs font-medium text-emerald-700">{addMsg}</p>
            )}
          </form>
        </div>

        {/* Smart Excel Import (Khusus Admin Kelompok) */}
        {admin.role === "KELOMPOK" ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Smart Excel Import (.xlsx)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Otomatis baca <strong>Nama</strong>, <strong>JK</strong>,{" "}
                    <strong>Tanggal Lahir</strong>, <strong>(M)</strong>, &amp;{" "}
                    <strong>No HP/WA</strong>.
                  </p>
                </div>
              </div>
              <a
                href="/api/anggota/template"
                download
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" />
                Download Template (.xlsx)
              </a>
            </div>

            <form onSubmit={handleExcelImport} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setImportDefaultGender("LAKI_LAKI")}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                    importDefaultGender === "LAKI_LAKI"
                      ? "border-sky-600 bg-sky-50 text-sky-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Default: Laki-laki
                </button>
                <button
                  type="button"
                  onClick={() => setImportDefaultGender("PEREMPUAN")}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                    importDefaultGender === "PEREMPUAN"
                      ? "border-rose-600 bg-rose-50 text-rose-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  Default: Perempuan
                </button>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 px-4 py-3.5 text-center transition hover:border-emerald-400 hover:bg-emerald-50">
                <Upload className="h-5 w-5 text-emerald-600" />
                <span className="mt-1 text-xs font-semibold text-slate-700">
                  {excelFile
                    ? excelFile.name
                    : "Pilih file Excel (.xlsx) daftar jamaah kelompok"}
                </span>
                <span className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Kolom didukung: <strong>Nama</strong> |{" "}
                  <strong>JK (L/P)</strong> | <strong>Tanggal Lahir</strong> |{" "}
                  <strong>Status</strong> (<em>(M)</em>) |{" "}
                  <strong>No HP / WA</strong> (Usia Dini dikosongi)
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => setExcelFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={!excelFile || importing}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {importing
                  ? "Memproses Excel..."
                  : "Import & Kelompokkan Otomatis"}
              </button>

              {importResult && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                    importResult.ok
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {importResult.message}
                </div>
              )}
            </form>
          </div>
        ) : (
          direktoriSummaryCard
        )}
      </div>

      {/* Struktur Kiayi, Wakil Kiayi & Pengurus */}
      <KepengurusanSummaryCard
        admin={admin}
        anggotaRows={anggotaRows}
        onRefresh={onRefresh}
      />

      {/* Tabel Data Anggota */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Data Anggota (Urut A–Z)
            </h3>
            <p className="text-xs text-slate-500">
              Menampilkan {filteredBase.length} dari {totalScoped} anggota •
              Umur dihitung dari tahun {currentYear}.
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
                  setPageBySection({});
                }}
                placeholder="Cari anggota..."
                className="min-h-[40px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
              />
            </div>

            {admin.role === "DAERAH" && (
              <select
                value={filterDesaId}
                onChange={(e) => {
                  setFilterDesaId(Number(e.target.value));
                  setFilterKelompokId(0);
                  setPageBySection({});
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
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
                  setPageBySection({});
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Kelompok</option>
                {availableKelompoks.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            )}

            <select
              value={filterKepengurusan}
              onChange={(e) => {
                setFilterKepengurusan(
                  e.target.value as "ALL" | "PENGURUS_ANY" | "KIAYI_WAKIL"
                );
                setPageBySection({});
              }}
              aria-label="Filter status kepengurusan"
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
            >
              <option value="ALL">Semua Jabatan</option>
              <option value="PENGURUS_ANY">Semua Pengurus &amp; Kiayi</option>
              <option value="KIAYI_WAKIL">Khusus Kiayi &amp; Wakil Kiayi</option>
            </select>
          </div>
        </div>

        {/* Mode Tampilan & Filter Kategori Usia */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setFilterKategori("ALL");
                setPageBySection({});
              }}
              className={`min-h-[34px] rounded-full px-3 text-xs font-bold transition ${
                filterKategori === "ALL"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Semua ({totalScoped})
            </button>
            {KATEGORI_USIA_ORDER.filter(
              (k) => k !== "BELUM_DIKETAHUI" || kategoriCounts[k] > 0
            ).map((kat) => {
              const meta = KATEGORI_USIA_META[kat];
              const active = filterKategori === kat;
              return (
                <button
                  key={kat}
                  type="button"
                  onClick={() => {
                    setFilterKategori(kat);
                    setPageBySection({});
                  }}
                  className={`min-h-[34px] rounded-full px-3 text-xs font-bold transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : `${meta.badgeClass} hover:opacity-85`
                  }`}
                >
                  {meta.shortLabel} ({kategoriCounts[kat]})
                </button>
              );
            })}
          </div>

          <div className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setGroupMode("GENDER");
                setPageBySection({});
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                groupMode === "GENDER"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Pisah L / P
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupMode("KATEGORI");
                setPageBySection({});
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                groupMode === "KATEGORI"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Per Kategori Usia
            </button>
          </div>
        </div>

        {/* Gender Sub-Tabs when in GENDER mode */}
        {groupMode === "GENDER" && (
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setGenderTab("SPLIT");
                setPageBySection({});
              }}
              className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition ${
                genderTab === "SPLIT"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Dipisah L &amp; P ({filteredBase.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setGenderTab("LAKI_LAKI");
                setPageBySection({});
              }}
              className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition ${
                genderTab === "LAKI_LAKI"
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Laki-laki ({lakiLakiList.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setGenderTab("PEREMPUAN");
                setPageBySection({});
              }}
              className={`min-h-[42px] rounded-lg px-3 text-xs font-bold transition ${
                genderTab === "PEREMPUAN"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Perempuan ({perempuanList.length})
            </button>
          </div>
        )}

        {/* Toolbar Aksi Massal Anggota */}
        {(filteredBase.length > 0 || targetClearKelompokId) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                disabled={filteredBase.length === 0}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                {allFilteredSelected
                  ? "Batal Pilih Semua"
                  : `Pilih Semua (${filteredBase.length})`}
              </button>

              {visibleSelectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkDeleteSelected}
                  disabled={bulkDeleting}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {bulkDeleting
                    ? "Menghapus..."
                    : `Hapus Terpilih (${visibleSelectedIds.length})`}
                </button>
              )}
            </div>

            {targetClearKelompokId && anggotaRows.length > 0 && (
              <button
                type="button"
                onClick={handleClearKelompok}
                disabled={bulkDeleting}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Kosongkan Kelompok
              </button>
            )}
          </div>
        )}

        {bulkMsg && (
          <div
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
              bulkMsg.ok
                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {bulkMsg.message}
          </div>
        )}

        <div className="mt-5 space-y-6">
          {groupMode === "GENDER" ? (
            <>
              {(genderTab === "SPLIT" || genderTab === "LAKI_LAKI") &&
                renderTable(
                  lakiLakiList,
                  "Anggota Laki-laki",
                  "bg-sky-500",
                  "bg-sky-50 text-sky-700",
                  undefined,
                  "laki_laki"
                )}
              {(genderTab === "SPLIT" || genderTab === "PEREMPUAN") &&
                renderTable(
                  perempuanList,
                  "Anggota Perempuan",
                  "bg-rose-500",
                  "bg-rose-50 text-rose-700",
                  undefined,
                  "perempuan"
                )}
            </>
          ) : (
            KATEGORI_USIA_ORDER.filter((kat) =>
              filterKategori === "ALL"
                ? kat !== "BELUM_DIKETAHUI" || kategoriCounts[kat] > 0
                : kat === filterKategori
            ).map((kat) => {
              const meta = KATEGORI_USIA_META[kat];
              const groupRows = filteredBase.filter(
                (row) => row.kategoriUsia === kat
              );
              return (
                <div key={kat}>
                  {renderTable(
                    groupRows,
                    meta.label,
                    meta.dotClass,
                    meta.badgeClass,
                    meta.rangeLabel,
                    kat
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal Edit Anggota */}
      {editingRow && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Data Anggota
                </h3>
                <p className="text-xs text-slate-500">
                  {editingRow.kelompokNama} • Desa {editingRow.desaNama}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditGender("LAKI_LAKI")}
                  className={`min-h-[42px] rounded-xl border text-xs font-bold transition ${
                    editGender === "LAKI_LAKI"
                      ? "border-sky-600 bg-sky-600 text-white"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  Laki-laki
                </button>
                <button
                  type="button"
                  onClick={() => setEditGender("PEREMPUAN")}
                  className={`min-h-[42px] rounded-xl border text-xs font-bold transition ${
                    editGender === "PEREMPUAN"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  Perempuan
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tanggal Lahir
                </label>
                <input
                  type="date"
                  value={editTanggalLahir}
                  onChange={(e) => setEditTanggalLahir(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nomor HP / WhatsApp Aktif
                </label>
                <input
                  type="tel"
                  value={editPreview.kategoriUsia === "USIA_DINI" ? "" : editNoHp}
                  disabled={editPreview.kategoriUsia === "USIA_DINI"}
                  onChange={(e) => setEditNoHp(e.target.value)}
                  placeholder={
                    editPreview.kategoriUsia === "USIA_DINI"
                      ? "Otomatis dikosongkan untuk Usia Dini"
                      : "Contoh: 081234567890"
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-400"
                />
                {editPreview.kategoriUsia === "USIA_DINI" && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Kategori Usia Dini tidak menggunakan nomor WhatsApp (otomatis dikosongkan).
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <input
                  type="checkbox"
                  checked={editStatusMenikah}
                  onChange={(e) => setEditStatusMenikah(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span className="text-sm font-semibold text-slate-700">
                  Sudah Menikah (M)
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Hasil Kategori ({currentYear}):</span>
                {editPreview.umur !== null && (
                  <span className="font-bold text-slate-900">
                    {editPreview.umur} th
                  </span>
                )}
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${KATEGORI_USIA_META[editPreview.kategoriUsia].badgeClass}`}
                >
                  {KATEGORI_USIA_META[editPreview.kategoriUsia].label}
                </span>
              </div>

              {editError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tetapkan Status Pengurus / Kiayi per Anggota */}
      {pengurusModalRow && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Status Pengurus &amp; Kiayi ({admin.role})
                </h3>
                <p className="text-xs text-slate-500">
                  {pengurusModalRow.nama} • {pengurusModalRow.kelompokNama} (Desa{" "}
                  {pengurusModalRow.desaNama})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPengurusModalRow(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePengurus} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Peran di Tingkat {admin.role}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["PENGURUS", "KIAYI", "WAKIL_KIAYI"] as const).map((p) => {
                    const active = modalPeran === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setModalPeran(p)}
                        className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold transition ${
                          active
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {PERAN_PENGURUS_META[p].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {modalPeran === "PENGURUS" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Bagian / Jabatan Pengurus (Ketik Bebas)
                  </label>
                  <input
                    type="text"
                    required
                    value={modalJabatan}
                    onChange={(e) => setModalJabatan(e.target.value)}
                    placeholder="Contoh: Ketua, Sekretaris, Penerobos, Bendahara..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              )}

              {pengurusError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {pengurusError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {(() => {
                  const ownExisting = getOwnLevelKepengurusan(pengurusModalRow);
                  return ownExisting ? (
                    <button
                      type="button"
                      disabled={savingPengurus}
                      onClick={() => handleRemoveOwnPengurus(ownExisting.id)}
                      className="min-h-[42px] rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                    >
                      Lepas Status
                    </button>
                  ) : (
                    <span />
                  );
                })()}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPengurusModalRow(null)}
                    className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingPengurus}
                    className="min-h-[42px] rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {savingPengurus ? "Menyimpan..." : "Konfirmasi & Simpan"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
