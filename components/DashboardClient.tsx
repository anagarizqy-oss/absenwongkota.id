"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BellRing,
  BookOpen,
  Building2,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  Lock,
  LockOpen,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  QrCode,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  formatJamWib,
  formatTanggalIndo,
  formatTargetPesertaLabel,
} from "@/lib/format";
import { formatTargetKategoriLabel } from "@/lib/kategori-usia";
import { formatTargetPengurusLabel } from "@/lib/kepengurusan";
import { buildWhatsappUrl } from "@/lib/phone";
import type {
  AdminSession,
  AnggotaAttendanceRow,
  KpiStats,
  SesiSummary,
  WilayahBreakdownItem,
} from "@/lib/types";
import { BrandLogo } from "./BrandLogo";
import { KpiSection } from "./KpiSection";
import { QrProjectorModal } from "./QrProjectorModal";
import { SessionFormModal } from "./SessionFormModal";
import { ChecklistPanel } from "./ChecklistPanel";
import { AnggotaPanel } from "./AnggotaPanel";
import { MonthlyMonitoringSection } from "./MonthlyMonitoringSection";
import { PaginationControls } from "./PaginationControls";
import { QrLaporanPanel } from "./QrLaporanPanel";
import { ProfileModal } from "./ProfileModal";
import { AdminAccountsPanel } from "./AdminAccountsPanel";
import { PengurusMonitoringPanel } from "./PengurusMonitoringPanel";
import { InstallShortcutButton } from "./InstallShortcutButton";

export interface DashboardPayload {
  admin: AdminSession;
  selectedSesi: SesiSummary | null;
  sessions: SesiSummary[];
  notifications: SesiSummary[];
  kpi: KpiStats;
  desaBreakdown: WilayahBreakdownItem[];
  kelompokBreakdown: WilayahBreakdownItem[];
  anggotaRows: AnggotaAttendanceRow[];
  directoryAnggotaRows: AnggotaAttendanceRow[];
  attendanceIncluded?: boolean;
  attendanceKelompokId?: number | null;
  directoryIncluded?: boolean;
  canManageSelectedSesi: boolean;
  canViewSelectedSesi: boolean;
}

type NavTab = "dashboard" | "absensi" | "anggota" | "pengurus" | "qr" | "accounts";

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardPayload;
}) {
  const router = useRouter();
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [dashboardView, setDashboardView] = useState<"sesi" | "bulanan">("sesi");
  const [selectedSesiId, setSelectedSesiId] = useState<number | undefined>(
    initialData.selectedSesi?.id
  );
  const [syncing, setSyncing] = useState(false);

  const [drillDesaId, setDrillDesaId] = useState<number | null>(
    initialData.admin.role === "DESA" ? initialData.admin.desaId : null
  );
  const [drillKelompokId, setDrillKelompokId] = useState<number | null>(
    initialData.admin.role === "KELOMPOK" ? initialData.admin.kelompokId : null
  );
  const [drillPage, setDrillPage] = useState<number>(1);
  const [drillPageSize, setDrillPageSize] = useState<number>(50);

  const [qrModalSesi, setQrModalSesi] = useState<SesiSummary | null>(null);
  const [showNewSesiModal, setShowNewSesiModal] = useState(false);
  const [editingSesi, setEditingSesi] = useState<SesiSummary | null>(null);
  const [showAddDesaModal, setShowAddDesaModal] = useState(false);
  const [showAddKelompokModal, setShowAddKelompokModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [newDesaNama, setNewDesaNama] = useState("");
  const [newDesaKode, setNewDesaKode] = useState("");
  const [newKelompokNama, setNewKelompokNama] = useState("");
  const [newKelompokDesaId, setNewKelompokDesaId] = useState<number>(
    initialData.admin.desaId ?? initialData.desaBreakdown[0]?.id ?? 0
  );
  const [wilayahError, setWilayahError] = useState("");
  const [savingWilayah, setSavingWilayah] = useState(false);

  const fetchDashboard = useCallback(
    async (
      overrideSesiId?: number,
      mode: "full" | "summary" | "absensi" = "full"
    ) => {
      const targetId = overrideSesiId ?? selectedSesiId;
      setSyncing(true);
      try {
        const params = new URLSearchParams();
        if (targetId) params.set("sesiId", String(targetId));
        if (mode !== "full") params.set("mode", mode);
        if (mode === "summary" && drillKelompokId) {
          params.set("kelompokId", String(drillKelompokId));
        }
        const qs = params.toString();
        const res = await fetch(`/api/dashboard${qs ? `?${qs}` : ""}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (res.ok) {
          const json: DashboardPayload = await res.json();
          setData((prev) => {
            let nextAnggotaRows = prev.anggotaRows;
            if (json.attendanceIncluded !== false) {
              if (json.attendanceKelompokId) {
                const incomingMap = new Map(
                  json.anggotaRows.map((r) => [r.id, r])
                );
                const existingIds = new Set(prev.anggotaRows.map((r) => r.id));
                nextAnggotaRows = [
                  ...prev.anggotaRows
                    .filter(
                      (r) =>
                        r.kelompokId !== json.attendanceKelompokId ||
                        incomingMap.has(r.id)
                    )
                    .map((r) => incomingMap.get(r.id) ?? r),
                  ...json.anggotaRows.filter((r) => !existingIds.has(r.id)),
                ];
              } else {
                nextAnggotaRows = json.anggotaRows;
              }
            }
            return {
              ...json,
              anggotaRows: nextAnggotaRows,
              directoryAnggotaRows:
                json.directoryIncluded === false
                  ? prev.directoryAnggotaRows
                  : json.directoryAnggotaRows,
            };
          });
          if (json.selectedSesi && !overrideSesiId && !selectedSesiId) {
            setSelectedSesiId(json.selectedSesi.id);
          }
        }
      } catch {
        // ignore transient network errors during poll
      } finally {
        setSyncing(false);
      }
    },
    [selectedSesiId, drillKelompokId, router]
  );

  useEffect(() => {
    if (activeTab !== "dashboard" && activeTab !== "absensi") {
      return;
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchDashboard(
          undefined,
          activeTab === "dashboard" ? "summary" : "absensi"
        );
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [fetchDashboard, activeTab]);

  const handleSelectSesi = async (sesiId: number) => {
    setSelectedSesiId(sesiId);
    await fetchDashboard(sesiId);
  };

  const handleToggleSesi = async (sesiId: number, currentAktif: boolean) => {
    const res = await fetch(`/api/sesi/${sesiId}/toggle`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAktif: !currentAktif }),
    });
    if (res.ok) {
      await fetchDashboard(sesiId);
    }
  };

  const handleDeleteSesi = async (sesiId: number) => {
    if (!confirm("Hapus sesi pengajian ini beserta seluruh data absensinya?")) {
      return;
    }
    const res = await fetch(`/api/sesi/${sesiId}`, { method: "DELETE" });
    if (res.ok) {
      const nextId = data.sessions.find((s) => s.id !== sesiId)?.id;
      setSelectedSesiId(nextId);
      await fetchDashboard(nextId);
    }
  };

  const handleMarkAttendance = async (
    anggotaId: number,
    status: "HADIR" | "IZIN" | "SAKIT" | "ALPA",
    alasan?: string
  ) => {
    if (!data.selectedSesi) return;
    const res = await fetch("/api/absensi/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sesiId: data.selectedSesi.id,
        anggotaId,
        status,
        alasan,
      }),
    });
    if (res.ok) {
      await fetchDashboard(data.selectedSesi.id);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const handleCreateDesa = async (e: React.FormEvent) => {
    e.preventDefault();
    setWilayahError("");
    setSavingWilayah(true);
    try {
      const res = await fetch("/api/wilayah/desa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama: newDesaNama, kode: newDesaKode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setWilayahError(json.error || "Gagal menambah desa.");
        setSavingWilayah(false);
        return;
      }
      setNewDesaNama("");
      setNewDesaKode("");
      setShowAddDesaModal(false);
      await fetchDashboard();
    } catch {
      setWilayahError("Terjadi kesalahan jaringan.");
    }
    setSavingWilayah(false);
  };

  const handleCreateKelompok = async (e: React.FormEvent) => {
    e.preventDefault();
    setWilayahError("");
    setSavingWilayah(true);
    try {
      const targetDesaId =
        data.admin.role === "DESA"
          ? data.admin.desaId
          : drillDesaId ?? newKelompokDesaId;
      const res = await fetch("/api/wilayah/kelompok", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: newKelompokNama,
          desaId: targetDesaId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setWilayahError(json.error || "Gagal menambah kelompok.");
        setSavingWilayah(false);
        return;
      }
      setNewKelompokNama("");
      setShowAddKelompokModal(false);
      await fetchDashboard();
    } catch {
      setWilayahError("Terjadi kesalahan jaringan.");
    }
    setSavingWilayah(false);
  };

  const activeDrillDesa = useMemo(
    () => data.desaBreakdown.find((d) => d.id === drillDesaId) ?? null,
    [data.desaBreakdown, drillDesaId]
  );

  const activeDrillKelompok = useMemo(
    () =>
      data.kelompokBreakdown.find((k) => k.id === drillKelompokId) ?? null,
    [data.kelompokBreakdown, drillKelompokId]
  );

  const filteredKelompokCards = useMemo(() => {
    if (!drillDesaId) return data.kelompokBreakdown;
    return data.kelompokBreakdown.filter((k) => k.desaId === drillDesaId);
  }, [data.kelompokBreakdown, drillDesaId]);

  const drillAnggotaRows = useMemo(() => {
    if (!drillKelompokId) return [];
    return data.anggotaRows.filter((a) => a.kelompokId === drillKelompokId);
  }, [data.anggotaRows, drillKelompokId]);

  const navItems: {
    id: NavTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      mobileLabel: "Beranda",
      icon: LayoutDashboard,
    },
    {
      id: "absensi",
      label: "Kontrol & Absensi",
      mobileLabel: "Absensi",
      icon: ClipboardCheck,
    },
    {
      id: "anggota",
      label: "Data Anggota",
      mobileLabel: "Anggota",
      icon: Users,
    },
    ...(data.admin.role === "DAERAH"
      ? [
          {
            id: "pengurus" as const,
            label: "Pantau Pengurus",
            mobileLabel: "Pengurus",
            icon: Award,
          },
        ]
      : []),
    {
      id: "qr",
      label: "Proyektor QR & Laporan",
      mobileLabel: "QR & Export",
      icon: QrCode,
    },
    ...(data.admin.role === "DAERAH" || data.admin.role === "DESA"
      ? [
          {
            id: "accounts" as const,
            label: "Kelola Akun Admin",
            mobileLabel: "Akun Admin",
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  const roleBadgeLabel =
    data.admin.role === "DAERAH"
      ? "Admin Daerah • Wonogiri Kota"
      : data.admin.role === "DESA"
        ? `Admin Desa • ${data.admin.desaNama ?? ""}`
        : `Admin Kelompok • ${data.admin.kelompokNama ?? ""}`;

  const selectedSesi = data.selectedSesi;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-72 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="border-b border-slate-100 px-6 py-5">
          <BrandLogo />
        </div>

        <nav className="flex-1 space-y-1.5 px-4 py-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
                {data.admin.namaLengkap
                  .split(" ")
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900">
                  {data.admin.namaLengkap}
                </div>
                <div className="truncate text-[11px] font-medium text-emerald-700">
                  {roleBadgeLabel}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
              >
                <UserCog className="h-3.5 w-3.5" />
                Profil &amp; Sandi
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
            <InstallShortcutButton variant="sidebar" />
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-sm md:hidden">
        <div className="min-w-0 flex-1">
          <BrandLogo size="sm" />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="max-w-[78px] truncate rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
            {data.admin.role === "DAERAH"
              ? "Daerah"
              : data.admin.role === "DESA"
                ? data.admin.desaNama
                : data.admin.kelompokNama}
          </span>
          <InstallShortcutButton variant="compact" />
          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
            aria-label="Profil Admin dan Ubah Sandi"
          >
            <UserCog className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
            aria-label="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-24 md:pl-72 md:pb-10">
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 sm:px-6 lg:px-8">
          {/* Notifikasi Berjenjang */}
          {data.notifications.length > 0 && (
            <div className="space-y-2.5">
              {data.notifications.map((notif) => (
                <div
                  key={notif.id}
                  className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                      <BellRing className="h-4 w-4 animate-bounce" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                        {notif.tingkat === "DAERAH"
                          ? "Sesi Daerah Dibuka"
                          : `Sesi Desa ${notif.desaNama ?? ""} Dibuka`}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">
                        {notif.judulAgenda}
                      </div>
                      <div className="text-xs text-amber-900/80">
                        {formatTanggalIndo(notif.tanggal)} • {notif.jamMulai}–
                        {notif.jamSelesai} WIB • {notif.tempat}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectSesi(notif.id);
                        setActiveTab("absensi");
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      Kelola Absensi
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                      Dashboard
                    </h1>
                    <p className="text-xs text-slate-500">{roleBadgeLabel}</p>
                  </div>

                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setDashboardView("sesi")}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                        dashboardView === "sesi"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Sesi Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashboardView("bulanan")}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                        dashboardView === "bulanan"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Rekap Bulanan
                    </button>
                  </div>
                </div>

                {dashboardView === "sesi" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {data.sessions.length > 0 && (
                      <select
                        value={selectedSesi?.id ?? ""}
                        onChange={(e) => handleSelectSesi(Number(e.target.value))}
                        className="min-h-[40px] max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
                      >
                        {data.sessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            [{s.isAktif ? "AKTIF" : "TUTUP"}] {s.judulAgenda}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowNewSesiModal(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Plus className="h-4 w-4" />
                      Buat Sesi
                    </button>
                  </div>
                )}
              </div>

              {dashboardView === "sesi" ? (
                <>
                  {selectedSesi ? (
                    <section className="rounded-2xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-600 p-5 text-white shadow-md sm:p-6">
                      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                selectedSesi.isAktif
                                  ? "bg-white/20 text-white ring-1 ring-white/30"
                                  : "bg-slate-900/40 text-slate-200 ring-1 ring-white/15"
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  selectedSesi.isAktif
                                    ? "animate-pulse bg-emerald-300"
                                    : "bg-slate-400"
                                }`}
                              />
                              {selectedSesi.isAktif ? "Aktif" : "Ditutup"}
                            </span>

                            <span className="rounded-full bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-100">
                              {selectedSesi.tingkat === "DAERAH"
                                ? "Daerah"
                                : selectedSesi.tingkat === "DESA"
                                  ? `Desa ${selectedSesi.desaNama ?? ""}`
                                  : `${selectedSesi.kelompokNama ?? ""}`}
                            </span>

                            {selectedSesi.targetAnggotaIds.length > 0 ? (
                              <span className="rounded-full bg-violet-400/30 px-2.5 py-0.5 text-[11px] font-bold text-violet-100 ring-1 ring-violet-300/40">
                                Khusus {selectedSesi.targetAnggotaIds.length}{" "}
                                Orang
                              </span>
                            ) : (
                              <>
                                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/25">
                                  {formatTargetPesertaLabel(
                                    selectedSesi.targetPeserta
                                  )}{" "}
                                  •{" "}
                                  {formatTargetKategoriLabel(
                                    selectedSesi.targetKategori
                                  )}
                                </span>

                                {selectedSesi.targetPengurus.length > 0 && (
                                  <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 ring-1 ring-amber-300/40">
                                    {formatTargetPengurusLabel(
                                      selectedSesi.targetPengurus
                                    )}
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                      <h2 className="text-2xl font-extrabold leading-tight sm:text-3xl">
                        {selectedSesi.judulAgenda}
                      </h2>

                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-emerald-50 sm:text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-4 w-4 text-emerald-200" />
                          {formatTanggalIndo(selectedSesi.tanggal)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-emerald-200" />
                          {selectedSesi.jamMulai} – {selectedSesi.jamSelesai} WIB
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-emerald-200" />
                          {selectedSesi.tempat}
                        </span>
                      </div>

                      {selectedSesi.daftarMateri.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {selectedSesi.daftarMateri.map((m, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/15"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-emerald-200" />
                              <strong>{m.materi}</strong>
                              <span className="text-emerald-200">/</span>
                              <span>{m.pemateri}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2.5 lg:flex-col lg:items-stretch">
                      <button
                        type="button"
                        onClick={() => setQrModalSesi(selectedSesi)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50"
                      >
                        <QrCode className="h-4 w-4" />
                        Proyektor QR
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab("absensi")}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-950/45 px-4 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-emerald-950/65"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        Kontrol Absensi
                      </button>

                      <div className="flex gap-2">
                        {data.canManageSelectedSesi && (
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleSesi(
                                selectedSesi.id,
                                selectedSesi.isAktif
                              )
                            }
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white ring-1 ring-white/20 hover:bg-white/25"
                          >
                            {selectedSesi.isAktif ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Tutup
                              </>
                            ) : (
                              <>
                                <LockOpen className="h-3.5 w-3.5" />
                                Buka
                              </>
                            )}
                          </button>
                        )}
                        <a
                          href={`/api/sesi/${selectedSesi.id}/export`}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white ring-1 ring-white/20 hover:bg-white/25"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Export Excel
                        </a>
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                  <h2 className="text-lg font-bold text-slate-900">
                    Belum Ada Sesi
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowNewSesiModal(true)}
                    className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-4 w-4" />
                    Buat Sesi
                  </button>
                </section>
              )}

              <KpiSection kpi={data.kpi} />

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
                      {data.admin.role === "DAERAH" && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrillDesaId(null);
                            setDrillKelompokId(null);
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${
                            !drillDesaId && !drillKelompokId
                              ? "bg-emerald-50 text-emerald-700"
                              : "hover:bg-slate-100"
                          }`}
                        >
                          <Home className="h-3.5 w-3.5" />
                          Semua Desa ({data.desaBreakdown.length})
                        </button>
                      )}

                      {(data.admin.role === "DAERAH" ||
                        data.admin.role === "DESA") &&
                        activeDrillDesa && (
                          <>
                            {data.admin.role === "DAERAH" && (
                              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                            )}
                            <button
                              type="button"
                              onClick={() => setDrillKelompokId(null)}
                              className={`rounded-lg px-2 py-1 ${
                                !drillKelompokId
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "hover:bg-slate-100"
                              }`}
                            >
                              Desa {activeDrillDesa.nama}
                            </button>
                          </>
                        )}

                      {activeDrillKelompok && (
                        <>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                          <span className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-700">
                            {activeDrillKelompok.nama}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1.5 text-base font-bold text-slate-900">
                      {drillKelompokId
                        ? `Daftar Kehadiran Anggota — ${activeDrillKelompok?.nama ?? ""}`
                        : drillDesaId
                          ? `Daftar Kelompok di Desa ${activeDrillDesa?.nama ?? ""}`
                          : "Rekap Kehadiran Per Desa — Daerah Wonogiri Kota"}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {data.admin.role === "DAERAH" && !drillDesaId && (
                      <button
                        type="button"
                        onClick={() => {
                          setWilayahError("");
                          setShowAddDesaModal(true);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Plus className="h-4 w-4" />
                        Tambah Desa
                      </button>
                    )}

                    {((data.admin.role === "DESA" && !drillKelompokId) ||
                      (data.admin.role === "DAERAH" &&
                        drillDesaId &&
                        !drillKelompokId)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setWilayahError("");
                          setNewKelompokDesaId(
                            drillDesaId ?? data.admin.desaId ?? 0
                          );
                          setShowAddKelompokModal(true);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Plus className="h-4 w-4" />
                        Tambah Kelompok
                      </button>
                    )}
                  </div>
                </div>

                {data.admin.role === "DAERAH" &&
                  !drillDesaId &&
                  !drillKelompokId && (
                    <div className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-5 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
                        {data.desaBreakdown.map((desa) => (
                          <button
                            key={desa.id}
                            type="button"
                            onClick={() => {
                            setDrillDesaId(desa.id);
                            setDrillPage(1);
                          }}
                            className="group flex w-[82%] shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-400 hover:shadow-sm sm:w-auto sm:shrink"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                                  {desa.kode}
                                </span>
                                <h4 className="mt-1.5 truncate text-base font-bold text-slate-900 group-hover:text-emerald-700">
                                  Desa {desa.nama}
                                </h4>
                                <p className="text-xs text-slate-500">
                                  {desa.jumlahKelompok ?? 0} Kelompok •{" "}
                                  {desa.totalAnggota} Anggota
                                </p>
                              </div>
                              <span className="shrink-0 text-lg font-extrabold text-emerald-700">
                                {desa.persentase}%
                              </span>
                            </div>

                            <div className="mt-4">
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                                  style={{ width: `${desa.persentase}%` }}
                                />
                              </div>
                              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                                <span className="truncate">
                                  Hadir {desa.hadir} • Izin {desa.izin} • Sakit{" "}
                                  {desa.sakit}
                                </span>
                                <span className="inline-flex shrink-0 items-center font-semibold text-emerald-700">
                                  Detail
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </span>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                  )}

                {drillDesaId && !drillKelompokId && (
                    <div className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-5 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
                      {filteredKelompokCards.map((kel) => (
                        <button
                          key={kel.id}
                          type="button"
                          onClick={() => {
                            setDrillKelompokId(kel.id);
                            setDrillPage(1);
                          }}
                          className="group flex w-[82%] shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-400 hover:shadow-sm sm:w-auto sm:shrink"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                                <Building2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">Desa {kel.desaNama}</span>
                              </div>
                              <h4 className="mt-1 truncate text-base font-bold text-slate-900 group-hover:text-emerald-700">
                                {kel.nama}
                              </h4>
                              <p className="text-xs text-slate-500">
                                {kel.totalAnggota} Anggota
                              </p>
                            </div>
                            <span className="shrink-0 text-lg font-extrabold text-emerald-700">
                              {kel.persentase}%
                            </span>
                          </div>

                          <div className="mt-4">
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                                style={{ width: `${kel.persentase}%` }}
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                              <span className="truncate">
                                Hadir {kel.hadir} • Izin {kel.izin} • Alpa{" "}
                                {kel.alpa}
                              </span>
                              <span className="inline-flex shrink-0 items-center font-semibold text-emerald-700">
                                Lihat Anggota
                                <ChevronRight className="h-3.5 w-3.5" />
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                )}

                {drillKelompokId && (() => {
                  const totalPages = Math.max(
                    1,
                    Math.ceil(drillAnggotaRows.length / drillPageSize)
                  );
                  const safePage = Math.min(drillPage, totalPages);
                  const startIdx = (safePage - 1) * drillPageSize;
                  const pagedDrillRows = drillAnggotaRows.slice(
                    startIdx,
                    startIdx + drillPageSize
                  );
                  return (
                  <div className="mt-5 space-y-3">
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">No</th>
                          <th className="px-4 py-3">Nama Anggota (A–Z)</th>
                          <th className="px-4 py-3">No. HP / WA</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Alasan / Keterangan</th>
                          <th className="px-4 py-3">Waktu &amp; Metode</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {drillAnggotaRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-sm text-slate-500"
                            >
                              Belum ada anggota pada kelompok ini.
                            </td>
                          </tr>
                        ) : (
                          pagedDrillRows.map((row, idx) => (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-mono text-xs text-slate-400">
                                {startIdx + idx + 1}
                              </td>
                              <td className="px-4 py-3 font-semibold text-slate-900">
                                {row.nama}
                                {row.isBaru && (
                                  <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                                    Baru
                                  </span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs">
                                {row.kategoriUsia === "USIA_DINI" ? (
                                  <span className="text-slate-300">-</span>
                                ) : (() => {
                                  const waUrl = buildWhatsappUrl(row.noHp);
                                  if (!row.noHp || !waUrl) {
                                    return <span className="text-slate-400">-</span>;
                                  }
                                  return (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[11px] font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white"
                                    >
                                      <MessageCircle className="h-3 w-3 shrink-0" />
                                      <span>{row.noHp}</span>
                                    </a>
                                  );
                                })()}
                              </td>
                              <td className="px-4 py-3">
                                {row.absensi ? (
                                  <span
                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                      row.absensi.status === "HADIR"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : row.absensi.status === "IZIN"
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-rose-100 text-rose-800"
                                    }`}
                                  >
                                    {row.absensi.status}
                                  </span>
                                ) : (
                                  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                                    ALPA
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                {row.absensi?.alasan || "-"}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">
                                {row.absensi
                                  ? `${formatJamWib(row.absensi.createdAt)} • ${
                                      row.absensi.sumber === "QR_MANDIRI"
                                        ? "Scan QR Mandiri"
                                        : "Input Admin"
                                    }`
                                  : "-"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  <PaginationControls
                    currentPage={safePage}
                    pageSize={drillPageSize}
                    totalItems={drillAnggotaRows.length}
                    onPageChange={setDrillPage}
                    onPageSizeChange={(nextSize) => {
                      setDrillPageSize(nextSize);
                      setDrillPage(1);
                    }}
                    itemLabel="anggota"
                  />
                  </div>
                  );
                })()}
              </section>
                </>
              ) : (
                <MonthlyMonitoringSection admin={data.admin} />
              )}
            </div>
          )}

          {activeTab === "absensi" && (
            <ChecklistPanel
              admin={data.admin}
              sessions={data.sessions}
              selectedSesi={data.selectedSesi}
              anggotaRows={data.anggotaRows}
              desaList={data.desaBreakdown}
              kelompokList={data.kelompokBreakdown}
              canManageSelectedSesi={data.canManageSelectedSesi}
              onSelectSesi={handleSelectSesi}
              onOpenNewSesi={() => {
                setEditingSesi(null);
                setShowNewSesiModal(true);
              }}
              onEditSesi={(s) => {
                setEditingSesi(s);
                setShowNewSesiModal(true);
              }}
              onToggleSesi={handleToggleSesi}
              onDeleteSesi={handleDeleteSesi}
              onOpenQrModal={(s) => setQrModalSesi(s)}
              onMarkAttendance={handleMarkAttendance}
              onRefresh={() => fetchDashboard()}
              syncing={syncing}
            />
          )}

          {activeTab === "anggota" && (
            <AnggotaPanel
              admin={data.admin}
              anggotaRows={data.directoryAnggotaRows}
              desaList={data.desaBreakdown}
              kelompokList={data.kelompokBreakdown}
              onRefresh={() => fetchDashboard()}
            />
          )}

          {activeTab === "pengurus" && data.admin.role === "DAERAH" && (
            <PengurusMonitoringPanel />
          )}

          {activeTab === "qr" && (
            <QrLaporanPanel
              sessions={data.sessions}
              selectedSesi={data.selectedSesi}
              onSelectSesi={handleSelectSesi}
              onOpenQrModal={(s) => setQrModalSesi(s)}
            />
          )}

          {activeTab === "accounts" &&
            (data.admin.role === "DAERAH" || data.admin.role === "DESA") && (
              <AdminAccountsPanel
                admin={data.admin}
                desaList={data.desaBreakdown}
              />
            )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
        aria-label="Navigasi Mobile"
      >
        <div
          className={`grid gap-1 px-1.5 pt-1.5 ${
            navItems.length === 6
              ? "grid-cols-6"
              : navItems.length === 5
                ? "grid-cols-5"
                : "grid-cols-4"
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 text-[10px] font-semibold transition sm:text-[11px] ${
                  active
                    ? "bg-emerald-50 text-emerald-700"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? "text-emerald-600" : "text-slate-400"}`}
                />
                <span className="truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <QrProjectorModal
        sesi={qrModalSesi}
        onClose={() => setQrModalSesi(null)}
      />

      <SessionFormModal
        open={showNewSesiModal}
        adminRole={data.admin.role}
        editingSesi={editingSesi}
        anggotaOptions={data.directoryAnggotaRows}
        desaList={data.desaBreakdown}
        kelompokList={data.kelompokBreakdown}
        onClose={() => {
          setShowNewSesiModal(false);
          setEditingSesi(null);
        }}
        onCreated={async (sesi) => {
          setSelectedSesiId(sesi.id);
          await fetchDashboard(sesi.id);
        }}
        onUpdated={async (sesi) => {
          setSelectedSesiId(sesi.id);
          await fetchDashboard(sesi.id);
        }}
      />

      <ProfileModal
        open={showProfileModal}
        admin={data.admin}
        onClose={() => setShowProfileModal(false)}
        onUpdated={(updatedAdmin) => {
          setData((prev) => ({ ...prev, admin: updatedAdmin }));
        }}
      />

      {showAddDesaModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Tambah Desa Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddDesaModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateDesa} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Desa
                </label>
                <input
                  type="text"
                  required
                  value={newDesaNama}
                  onChange={(e) => setNewDesaNama(e.target.value)}
                  placeholder="Contoh: Girimarto"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Kode Desa (Opsional, maks 5 huruf)
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={newDesaKode}
                  onChange={(e) => setNewDesaKode(e.target.value.toUpperCase())}
                  placeholder="Contoh: GRM"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm uppercase outline-none focus:border-emerald-600"
                />
              </div>
              {wilayahError && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {wilayahError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddDesaModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingWilayah}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingWilayah ? "Menyimpan..." : "Simpan Desa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddKelompokModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Tambah Kelompok Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddKelompokModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateKelompok} className="space-y-4">
              {data.admin.role === "DAERAH" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Desa
                  </label>
                  <select
                    value={drillDesaId ?? newKelompokDesaId}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setNewKelompokDesaId(val);
                    }}
                    disabled={Boolean(drillDesaId)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none"
                  >
                    {data.desaBreakdown.map((d) => (
                      <option key={d.id} value={d.id}>
                        Desa {d.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Kelompok
                </label>
                <input
                  type="text"
                  required
                  value={newKelompokNama}
                  onChange={(e) => setNewKelompokNama(e.target.value)}
                  placeholder="Contoh: Wonogiri Kota 3"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              {wilayahError && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {wilayahError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddKelompokModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingWilayah}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingWilayah ? "Menyimpan..." : "Simpan Kelompok"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
