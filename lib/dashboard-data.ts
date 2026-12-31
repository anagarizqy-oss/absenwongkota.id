import { prisma } from "./prisma";
import { canAdminOwnSesi, canAdminViewSesi } from "./auth";
import { parseDaftarMateri } from "./format";
import {
  isAnggotaEligibleForSesi,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "./kategori-usia";
import { parseTargetPengurusJson, sortKepengurusans } from "./kepengurusan";
import type {
  AdminSession,
  AnggotaAttendanceRow,
  JenisKelaminType,
  KpiStats,
  PeranPengurusType,
  SesiSummary,
  StatusAbsensiType,
  SumberAbsensiType,
  TargetPesertaType,
  TingkatSesiType,
  WilayahBreakdownItem,
} from "./types";

export function serializeSesi(sesi: {
  id: number;
  kodeSesi: string;
  judulAgenda: string;
  tingkat: string;
  targetPeserta: string;
  targetKategoriJson?: unknown;
  targetPengurusJson?: unknown;
  pesertaKhusus?: Array<{ anggotaId: number }>;
  desaId: number | null;
  desa?: { nama: string } | null;
  kelompokId: number | null;
  kelompok?: { nama: string } | null;
  tanggal: Date;
  jamMulai: string;
  jamSelesai: string;
  tempat: string;
  daftarMateriJson: unknown;
  isAktif: boolean;
  createdAt: Date;
}): SesiSummary {
  return {
    id: sesi.id,
    kodeSesi: sesi.kodeSesi,
    judulAgenda: sesi.judulAgenda,
    tingkat: sesi.tingkat as TingkatSesiType,
    targetPeserta: (sesi.targetPeserta as TargetPesertaType) || "UMUM",
    targetKategori: parseTargetKategoriJson(sesi.targetKategoriJson),
    targetPengurus: parseTargetPengurusJson(sesi.targetPengurusJson),
    targetAnggotaIds: Array.isArray(sesi.pesertaKhusus)
      ? sesi.pesertaKhusus.map((p) => p.anggotaId)
      : [],
    desaId: sesi.desaId,
    desaNama: sesi.desa?.nama ?? null,
    kelompokId: sesi.kelompokId,
    kelompokNama: sesi.kelompok?.nama ?? null,
    tanggal: sesi.tanggal.toISOString(),
    jamMulai: sesi.jamMulai,
    jamSelesai: sesi.jamSelesai,
    tempat: sesi.tempat,
    daftarMateri: parseDaftarMateri(sesi.daftarMateriJson),
    isAktif: sesi.isAktif,
    createdAt: sesi.createdAt.toISOString(),
  };
}

export async function validateScopedAnggotaIds(
  admin: AdminSession,
  rawIds: unknown
): Promise<{ ids: number[]; error?: string }> {
  if (!Array.isArray(rawIds)) return { ids: [] };
  const cleanIds = Array.from(
    new Set(
      rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
  if (cleanIds.length === 0) return { ids: [] };

  const found = await prisma.anggota.findMany({
    where: {
      id: { in: cleanIds },
      ...(admin.role === "KELOMPOK"
        ? { kelompokId: admin.kelompokId ?? -1 }
        : admin.role === "DESA"
          ? { kelompok: { desaId: admin.desaId ?? -1 } }
          : {}),
    },
    select: { id: true },
  });

  if (found.length !== cleanIds.length) {
    return {
      ids: [],
      error:
        "Sebagian anggota pilihan tidak ditemukan atau berada di luar cakupan wilayah Anda.",
    };
  }

  return { ids: found.map((f) => f.id) };
}

function buildKpi(
  totalAnggota: number,
  hadir: number,
  izin: number,
  sakit: number
): KpiStats {
  const alpa = Math.max(0, totalAnggota - (hadir + izin + sakit));
  const persentase =
    totalAnggota > 0 ? Math.round((hadir / totalAnggota) * 100) : 0;
  return { totalAnggota, hadir, izin, sakit, alpa, persentase };
}

export interface DashboardPayloadOptions {
  mode?: "full" | "summary" | "absensi";
  drillKelompokId?: number;
}

export async function getDashboardPayload(
  admin: AdminSession,
  requestedSesiId?: number,
  options: DashboardPayloadOptions = {}
) {
  const mode = options.mode ?? "full";
  const includeDirectory = mode === "full";
  const includeAttendanceRows =
    mode === "full" || mode === "absensi" || Boolean(options.drillKelompokId);
  const allVisibleRaw = await prisma.sesiPengajian.findMany({
    where:
      admin.role === "DAERAH"
        ? {}
        : admin.role === "DESA"
          ? {
              OR: [
                { tingkat: "DAERAH" },
                { desaId: admin.desaId ?? -1 },
              ],
            }
          : {
              OR: [
                { tingkat: "DAERAH" },
                { tingkat: "DESA", desaId: admin.desaId ?? -1 },
                { tingkat: "KELOMPOK", kelompokId: admin.kelompokId ?? -1 },
              ],
            },
    include: {
      desa: { select: { nama: true } },
      kelompok: { select: { nama: true } },
      pesertaKhusus: { select: { anggotaId: true } },
    },
    orderBy: [{ isAktif: "desc" }, { tanggal: "desc" }, { createdAt: "desc" }],
  });

  const sessions = allVisibleRaw.map(serializeSesi);

  const notifications = sessions.filter((s) => {
    if (!s.isAktif) return false;
    if (admin.role === "DESA") return s.tingkat === "DAERAH";
    if (admin.role === "KELOMPOK") {
      return (
        s.tingkat === "DAERAH" ||
        (s.tingkat === "DESA" && s.desaId === admin.desaId)
      );
    }
    return false;
  });

  let selectedSesi: SesiSummary | null = null;
  if (requestedSesiId) {
    selectedSesi = sessions.find((s) => s.id === requestedSesiId) ?? null;
  }
  if (!selectedSesi) {
    selectedSesi =
      sessions.find((s) => s.isAktif && canAdminOwnSesi(admin, s)) ??
      sessions.find((s) => s.isAktif) ??
      sessions.find((s) => canAdminOwnSesi(admin, s)) ??
      sessions[0] ??
      null;
  }

  let filterDesaId: number | undefined = admin.desaId ?? undefined;
  let filterKelompokId: number | undefined = admin.kelompokId ?? undefined;

  if (selectedSesi) {
    if (selectedSesi.tingkat === "DESA" && selectedSesi.desaId) {
      filterDesaId = filterDesaId ?? selectedSesi.desaId;
    }
    if (selectedSesi.tingkat === "KELOMPOK" && selectedSesi.kelompokId) {
      filterKelompokId = filterKelompokId ?? selectedSesi.kelompokId;
      if (selectedSesi.desaId) {
        filterDesaId = filterDesaId ?? selectedSesi.desaId;
      }
    }
  }

  const desas = await prisma.desa.findMany({
    where: filterDesaId ? { id: filterDesaId } : {},
    include: {
      kelompoks: {
        where: filterKelompokId ? { id: filterKelompokId } : {},
        orderBy: { nama: "asc" },
      },
    },
    orderBy: { nama: "asc" },
  });

  const anggotas = await prisma.anggota.findMany({
    where: {
      ...(filterKelompokId ? { kelompokId: filterKelompokId } : {}),
      ...(filterDesaId ? { kelompok: { desaId: filterDesaId } } : {}),
    },
    include: {
      kelompok: {
        include: {
          desa: true,
        },
      },
      kepengurusans: {
        include: {
          desa: { select: { nama: true } },
          kelompok: { select: { nama: true } },
        },
      },
    },
    orderBy: { nama: "asc" },
  });

  const absensiList = selectedSesi
    ? await prisma.absensi.findMany({
        where: {
          sesiId: selectedSesi.id,
          anggota: {
            ...(filterKelompokId ? { kelompokId: filterKelompokId } : {}),
            ...(filterDesaId ? { kelompok: { desaId: filterDesaId } } : {}),
          },
        },
      })
    : [];

  const absensiByAnggota = new Map(
    absensiList.map((a) => [
      a.anggotaId,
      {
        id: a.id,
        status: a.status as StatusAbsensiType,
        alasan: a.alasan,
        email: a.email,
        sumber: a.sumber as SumberAbsensiType,
        createdAt: a.createdAt.toISOString(),
      },
    ])
  );

  const referenceYear = new Date().getFullYear();
  const directoryAnggotaRows: AnggotaAttendanceRow[] = anggotas.map((a) => {
    const tanggalLahirIso = a.tanggalLahir
      ? a.tanggalLahir.toISOString().slice(0, 10)
      : null;
    const { umur, kategoriUsia } = tentukanKategoriUsia({
      tanggalLahir: tanggalLahirIso,
      statusMenikah: a.statusMenikah,
      referenceYear,
    });
    return {
      id: a.id,
      nama: a.nama,
      jenisKelamin: a.jenisKelamin as JenisKelaminType,
      tanggalLahir: tanggalLahirIso,
      statusMenikah: a.statusMenikah,
      umur,
      kategoriUsia,
      noHp: kategoriUsia === "USIA_DINI" ? null : (a.noHp ?? null),
      kepengurusans: sortKepengurusans(
        a.kepengurusans.map((k) => ({
          id: k.id,
          tingkat: k.tingkat as TingkatSesiType,
          desaId: k.desaId,
          desaNama: k.desa?.nama ?? null,
          kelompokId: k.kelompokId,
          kelompokNama: k.kelompok?.nama ?? null,
          peran: k.peran as PeranPengurusType,
          jabatan: k.jabatan,
        }))
      ),
      isBaru: a.isBaru,
      kelompokId: a.kelompokId,
      kelompokNama: a.kelompok.nama,
      desaId: a.kelompok.desaId,
      desaNama: a.kelompok.desa.nama,
      absensi: absensiByAnggota.get(a.id) ?? null,
    };
  });

  const anggotaRows: AnggotaAttendanceRow[] = selectedSesi
    ? directoryAnggotaRows.filter((row) =>
        isAnggotaEligibleForSesi(row, selectedSesi)
      )
    : directoryAnggotaRows;

  let totalHadir = 0;
  let totalIzin = 0;
  let totalSakit = 0;

  const desaCounters = new Map<
    number,
    { total: number; hadir: number; izin: number; sakit: number }
  >();
  const kelompokCounters = new Map<
    number,
    { total: number; hadir: number; izin: number; sakit: number }
  >();

  for (const row of anggotaRows) {
    const dStat = desaCounters.get(row.desaId) ?? {
      total: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };
    const kStat = kelompokCounters.get(row.kelompokId) ?? {
      total: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };

    dStat.total++;
    kStat.total++;

    if (row.absensi) {
      if (row.absensi.status === "HADIR") {
        totalHadir++;
        dStat.hadir++;
        kStat.hadir++;
      } else if (row.absensi.status === "IZIN") {
        totalIzin++;
        dStat.izin++;
        kStat.izin++;
      } else if (row.absensi.status === "SAKIT") {
        totalSakit++;
        dStat.sakit++;
        kStat.sakit++;
      }
    }

    desaCounters.set(row.desaId, dStat);
    kelompokCounters.set(row.kelompokId, kStat);
  }

  const kpi = buildKpi(anggotaRows.length, totalHadir, totalIzin, totalSakit);

  const desaBreakdown: WilayahBreakdownItem[] = desas.map((d) => {
    const c = desaCounters.get(d.id) ?? {
      total: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };
    return {
      id: d.id,
      nama: d.nama,
      kode: d.kode,
      jumlahKelompok: d.kelompoks.length,
      ...buildKpi(c.total, c.hadir, c.izin, c.sakit),
    };
  });

  const kelompokBreakdown: WilayahBreakdownItem[] = [];
  for (const d of desas) {
    for (const k of d.kelompoks) {
      const c = kelompokCounters.get(k.id) ?? {
        total: 0,
        hadir: 0,
        izin: 0,
        sakit: 0,
      };
      kelompokBreakdown.push({
        id: k.id,
        nama: k.nama,
        desaId: d.id,
        desaNama: d.nama,
        ...buildKpi(c.total, c.hadir, c.izin, c.sakit),
      });
    }
  }

  return {
    admin,
    selectedSesi,
    sessions,
    notifications,
    kpi,
    desaBreakdown,
    kelompokBreakdown,
    anggotaRows: includeAttendanceRows
      ? options.drillKelompokId && mode === "summary"
        ? anggotaRows.filter((a) => a.kelompokId === options.drillKelompokId)
        : anggotaRows
      : [],
    directoryAnggotaRows: includeDirectory ? directoryAnggotaRows : [],
    attendanceIncluded: includeAttendanceRows,
    attendanceKelompokId:
      mode === "summary" && options.drillKelompokId
        ? options.drillKelompokId
        : null,
    directoryIncluded: includeDirectory,
    canManageSelectedSesi: selectedSesi
      ? canAdminOwnSesi(admin, selectedSesi)
      : false,
    canViewSelectedSesi: selectedSesi
      ? canAdminViewSesi(admin, selectedSesi)
      : true,
  };
}
