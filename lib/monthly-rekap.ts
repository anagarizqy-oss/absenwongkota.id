import { prisma } from "./prisma";
import { serializeSesi } from "./dashboard-data";
import { formatTanggalIso } from "./format";
import {
  isAnggotaEligibleForSesi,
  tentukanKategoriUsia,
} from "./kategori-usia";
import type {
  AdminSession,
  KategoriUsiaType,
  KpiStats,
  SesiSummary,
} from "./types";

export interface MonthlyRekapItem {
  sesi: SesiSummary;
  kpi: KpiStats;
}

export interface MonthlyRekapSummary {
  totalSesi: number;
  totalAnggotaSesi: number;
  totalHadir: number;
  totalIzin: number;
  totalSakit: number;
  totalAlpa: number;
  rataPersentase: number;
}

export interface MonthlyRekapPayload {
  bulan: string;
  tingkat: string;
  q: string;
  availableMonths: string[];
  summary: MonthlyRekapSummary;
  items: MonthlyRekapItem[];
}

export async function getMonthlyRekapPayload(
  admin: AdminSession,
  filters: { bulan?: string; tingkat?: string; q?: string }
): Promise<MonthlyRekapPayload> {
  const rawBulan = String(filters.bulan ?? "ALL").trim();
  const bulan =
    rawBulan === "ALL" || /^\d{4}-\d{2}$/.test(rawBulan) ? rawBulan : "ALL";
  const rawTingkat = String(filters.tingkat ?? "ALL")
    .trim()
    .toUpperCase();
  const tingkat =
    rawTingkat === "DAERAH" ||
    rawTingkat === "DESA" ||
    rawTingkat === "KELOMPOK"
      ? rawTingkat
      : "ALL";
  const q = String(filters.q ?? "").trim();

  const visibilityWhere =
    admin.role === "DAERAH"
      ? {}
      : admin.role === "DESA"
        ? {
            OR: [{ tingkat: "DAERAH" as const }, { desaId: admin.desaId ?? -1 }],
          }
        : {
            OR: [
              { tingkat: "DAERAH" as const },
              { tingkat: "DESA" as const, desaId: admin.desaId ?? -1 },
              {
                tingkat: "KELOMPOK" as const,
                kelompokId: admin.kelompokId ?? -1,
              },
            ],
          };

  const allVisibleRaw = await prisma.sesiPengajian.findMany({
    where: visibilityWhere,
    include: {
      desa: { select: { nama: true } },
      kelompok: { select: { nama: true } },
      pesertaKhusus: { select: { anggotaId: true } },
    },
    orderBy: [{ tanggal: "desc" }, { id: "desc" }],
  });

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthSet = new Set<string>([currentMonth]);
  for (const raw of allVisibleRaw) {
    const ym = formatTanggalIso(raw.tanggal).slice(0, 7);
    if (ym) monthSet.add(ym);
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  const allSessions = allVisibleRaw.map(serializeSesi);
  const qLower = q.toLowerCase();

  const filteredSessions = allSessions.filter((s) => {
    if (bulan !== "ALL" && s.tanggal.slice(0, 7) !== bulan) {
      return false;
    }
    if (tingkat !== "ALL" && s.tingkat !== tingkat) {
      return false;
    }
    if (qLower) {
      const hay = `${s.judulAgenda} ${s.tempat} ${s.kodeSesi} ${s.desaNama ?? ""} ${s.kelompokNama ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  if (filteredSessions.length === 0) {
    return {
      bulan,
      tingkat,
      q,
      availableMonths,
      summary: {
        totalSesi: 0,
        totalAnggotaSesi: 0,
        totalHadir: 0,
        totalIzin: 0,
        totalSakit: 0,
        totalAlpa: 0,
        rataPersentase: 0,
      },
      items: [],
    };
  }

  // Ambil anggota dalam cakupan role admin
  const anggotaScopeWhere =
    admin.role === "KELOMPOK"
      ? { kelompokId: admin.kelompokId ?? -1 }
      : admin.role === "DESA"
        ? { kelompok: { desaId: admin.desaId ?? -1 } }
        : {};

  const anggotaRaw = await prisma.anggota.findMany({
    where: anggotaScopeWhere,
    select: {
      id: true,
      jenisKelamin: true,
      tanggalLahir: true,
      statusMenikah: true,
      kelompokId: true,
      kelompok: { select: { desaId: true } },
      kepengurusans: { select: { tingkat: true } },
    },
  });

  const referenceYear = new Date().getFullYear();
  const anggotaList: Array<{
    id: number;
    jenisKelamin: string;
    kategoriUsia: KategoriUsiaType;
    kepengurusans: Array<{ tingkat: string }>;
    kelompokId: number;
    desaId: number;
  }> = anggotaRaw.map((a) => ({
    id: a.id,
    jenisKelamin: a.jenisKelamin,
    kategoriUsia: tentukanKategoriUsia({
      tanggalLahir: a.tanggalLahir,
      statusMenikah: a.statusMenikah,
      referenceYear,
    }).kategoriUsia,
    kepengurusans: a.kepengurusans,
    kelompokId: a.kelompokId,
    desaId: a.kelompok.desaId,
  }));

  const sesiIds = filteredSessions.map((s) => s.id);
  const absensiRaw = await prisma.absensi.findMany({
    where: {
      sesiId: { in: sesiIds },
      anggotaId: { in: anggotaList.map((a) => a.id) },
    },
    select: {
      sesiId: true,
      anggotaId: true,
      status: true,
    },
  });

  const absensiBySesi = new Map<number, Map<number, string>>();
  for (const row of absensiRaw) {
    let inner = absensiBySesi.get(row.sesiId);
    if (!inner) {
      inner = new Map();
      absensiBySesi.set(row.sesiId, inner);
    }
    inner.set(row.anggotaId, row.status);
  }

  let totalAnggotaSesi = 0;
  let totalHadir = 0;
  let totalIzin = 0;
  let totalSakit = 0;
  let totalAlpa = 0;
  let sumPct = 0;

  const items: MonthlyRekapItem[] = filteredSessions.map((sesi) => {
    const absMap = absensiBySesi.get(sesi.id);

    const eligibleAnggota = anggotaList.filter((a) => {
      if (sesi.tingkat === "DESA" && sesi.desaId && a.desaId !== sesi.desaId) {
        return false;
      }
      if (
        sesi.tingkat === "KELOMPOK" &&
        sesi.kelompokId &&
        a.kelompokId !== sesi.kelompokId
      ) {
        return false;
      }
      return isAnggotaEligibleForSesi(a, sesi);
    });

    let hadir = 0;
    let izin = 0;
    let sakit = 0;

    for (const a of eligibleAnggota) {
      const status = absMap?.get(a.id);
      if (status === "HADIR") hadir++;
      else if (status === "IZIN") izin++;
      else if (status === "SAKIT") sakit++;
    }

    const totalAnggota = eligibleAnggota.length;
    const alpa = Math.max(0, totalAnggota - (hadir + izin + sakit));
    const persentase =
      totalAnggota > 0 ? Math.round((hadir / totalAnggota) * 100) : 0;

    totalAnggotaSesi += totalAnggota;
    totalHadir += hadir;
    totalIzin += izin;
    totalSakit += sakit;
    totalAlpa += alpa;
    sumPct += persentase;

    return {
      sesi,
      kpi: {
        totalAnggota,
        hadir,
        izin,
        sakit,
        alpa,
        persentase,
      },
    };
  });

  const rataPersentase =
    items.length > 0 ? Math.round(sumPct / items.length) : 0;

  return {
    bulan,
    tingkat,
    q,
    availableMonths,
    summary: {
      totalSesi: items.length,
      totalAnggotaSesi,
      totalHadir,
      totalIzin,
      totalSakit,
      totalAlpa,
      rataPersentase,
    },
    items,
  };
}

export interface MonthlyPercentageSummary {
  totalSlot: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  hadirPct: number;
  izinPct: number;
  sakitPct: number;
  alpaPct: number;
}

export interface MonthlyDesaBreakdown extends MonthlyPercentageSummary {
  desaId: number;
  desaNama: string;
  kode: string;
  jumlahKelompok: number;
}

export interface MonthlyKelompokBreakdown extends MonthlyPercentageSummary {
  kelompokId: number;
  kelompokNama: string;
  desaId: number;
  desaNama: string;
}

export interface MonthlyAnggotaMonitoringRow {
  id: number;
  nama: string;
  jenisKelamin: "LAKI_LAKI" | "PEREMPUAN";
  kategoriUsia: KategoriUsiaType;
  noHp: string | null;
  kelompokId: number;
  kelompokNama: string;
  desaId: number;
  desaNama: string;
  totalWajib: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  hadirPct: number;
}

export interface MonthlyDashboardStatsPayload {
  bulan: string;
  availableMonths: string[];
  totalSesi: number;
  overall: MonthlyPercentageSummary;
  desaStats: MonthlyDesaBreakdown[];
  kelompokStats: MonthlyKelompokBreakdown[];
  anggotaMonitoring: MonthlyAnggotaMonitoringRow[];
}

function computeStatusPercentages(c: {
  totalSlot: number;
  hadir: number;
  izin: number;
  sakit: number;
}): MonthlyPercentageSummary {
  const alpa = Math.max(0, c.totalSlot - (c.hadir + c.izin + c.sakit));
  const pct = (v: number) =>
    c.totalSlot > 0 ? Math.round((v / c.totalSlot) * 100) : 0;
  return {
    totalSlot: c.totalSlot,
    hadir: c.hadir,
    izin: c.izin,
    sakit: c.sakit,
    alpa,
    hadirPct: pct(c.hadir),
    izinPct: pct(c.izin),
    sakitPct: pct(c.sakit),
    alpaPct: pct(alpa),
  };
}

export async function getMonthlyDashboardStats(
  admin: AdminSession,
  requestedBulan?: string
): Promise<MonthlyDashboardStatsPayload> {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const bulan =
    requestedBulan && /^\d{4}-\d{2}$/.test(requestedBulan.trim())
      ? requestedBulan.trim()
      : currentMonth;

  const visibilityWhere =
    admin.role === "DAERAH"
      ? {}
      : admin.role === "DESA"
        ? {
            OR: [{ tingkat: "DAERAH" as const }, { desaId: admin.desaId ?? -1 }],
          }
        : {
            OR: [
              { tingkat: "DAERAH" as const },
              { tingkat: "DESA" as const, desaId: admin.desaId ?? -1 },
              {
                tingkat: "KELOMPOK" as const,
                kelompokId: admin.kelompokId ?? -1,
              },
            ],
          };

  const allVisibleRaw = await prisma.sesiPengajian.findMany({
    where: visibilityWhere,
    include: {
      desa: { select: { nama: true } },
      kelompok: { select: { nama: true } },
      pesertaKhusus: { select: { anggotaId: true } },
    },
    orderBy: [{ tanggal: "desc" }, { id: "desc" }],
  });

  const monthSet = new Set<string>([currentMonth, bulan]);
  for (const raw of allVisibleRaw) {
    const ym = formatTanggalIso(raw.tanggal).slice(0, 7);
    if (ym) monthSet.add(ym);
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  const monthSessions = allVisibleRaw
    .map(serializeSesi)
    .filter((s) => s.tanggal.slice(0, 7) === bulan);

  const desas = await prisma.desa.findMany({
    where: admin.role !== "DAERAH" && admin.desaId ? { id: admin.desaId } : {},
    include: {
      kelompoks: {
        where:
          admin.role === "KELOMPOK" && admin.kelompokId
            ? { id: admin.kelompokId }
            : {},
        orderBy: { nama: "asc" },
      },
    },
    orderBy: { nama: "asc" },
  });

  const anggotaRaw = await prisma.anggota.findMany({
    where:
      admin.role === "KELOMPOK"
        ? { kelompokId: admin.kelompokId ?? -1 }
        : admin.role === "DESA"
          ? { kelompok: { desaId: admin.desaId ?? -1 } }
          : {},
    include: {
      kelompok: {
        include: {
          desa: { select: { id: true, nama: true } },
        },
      },
      kepengurusans: {
        select: { tingkat: true },
      },
    },
    orderBy: { nama: "asc" },
  });

  const sesiIds = monthSessions.map((s) => s.id);
  const absensiRaw =
    sesiIds.length > 0 && anggotaRaw.length > 0
      ? await prisma.absensi.findMany({
          where: {
            sesiId: { in: sesiIds },
            anggotaId: { in: anggotaRaw.map((a) => a.id) },
          },
          select: {
            sesiId: true,
            anggotaId: true,
            status: true,
          },
        })
      : [];

  const absensiBySesi = new Map<number, Map<number, string>>();
  for (const row of absensiRaw) {
    let inner = absensiBySesi.get(row.sesiId);
    if (!inner) {
      inner = new Map();
      absensiBySesi.set(row.sesiId, inner);
    }
    inner.set(row.anggotaId, row.status);
  }

  const referenceYear = new Date().getFullYear();
  const overallCounter = { totalSlot: 0, hadir: 0, izin: 0, sakit: 0 };
  const desaCounters = new Map<
    number,
    { totalSlot: number; hadir: number; izin: number; sakit: number }
  >();
  const kelompokCounters = new Map<
    number,
    { totalSlot: number; hadir: number; izin: number; sakit: number }
  >();

  const anggotaMonitoring: MonthlyAnggotaMonitoringRow[] = anggotaRaw.map(
    (a) => {
      const tanggalLahirIso = a.tanggalLahir
        ? a.tanggalLahir.toISOString().slice(0, 10)
        : null;
      const { kategoriUsia } = tentukanKategoriUsia({
        tanggalLahir: tanggalLahirIso,
        statusMenikah: a.statusMenikah,
        referenceYear,
      });

      const dId = a.kelompok.desaId;
      const kId = a.kelompokId;
      const dStat = desaCounters.get(dId) ?? {
        totalSlot: 0,
        hadir: 0,
        izin: 0,
        sakit: 0,
      };
      const kStat = kelompokCounters.get(kId) ?? {
        totalSlot: 0,
        hadir: 0,
        izin: 0,
        sakit: 0,
      };

      let totalWajib = 0;
      let hadir = 0;
      let izin = 0;
      let sakit = 0;

      for (const sesi of monthSessions) {
        if (sesi.tingkat === "DESA" && sesi.desaId && dId !== sesi.desaId) {
          continue;
        }
        if (
          sesi.tingkat === "KELOMPOK" &&
          sesi.kelompokId &&
          kId !== sesi.kelompokId
        ) {
          continue;
        }
        if (
          !isAnggotaEligibleForSesi(
            {
              id: a.id,
              jenisKelamin: a.jenisKelamin,
              kategoriUsia,
              kepengurusans: a.kepengurusans,
            },
            sesi
          )
        ) {
          continue;
        }

        totalWajib++;
        overallCounter.totalSlot++;
        dStat.totalSlot++;
        kStat.totalSlot++;

        const status = absensiBySesi.get(sesi.id)?.get(a.id);
        if (status === "HADIR") {
          hadir++;
          overallCounter.hadir++;
          dStat.hadir++;
          kStat.hadir++;
        } else if (status === "IZIN") {
          izin++;
          overallCounter.izin++;
          dStat.izin++;
          kStat.izin++;
        } else if (status === "SAKIT") {
          sakit++;
          overallCounter.sakit++;
          dStat.sakit++;
          kStat.sakit++;
        }
      }

      desaCounters.set(dId, dStat);
      kelompokCounters.set(kId, kStat);

      const alpa = Math.max(0, totalWajib - (hadir + izin + sakit));
      const hadirPct =
        totalWajib > 0 ? Math.round((hadir / totalWajib) * 100) : 0;

      return {
        id: a.id,
        nama: a.nama,
        jenisKelamin: a.jenisKelamin as "LAKI_LAKI" | "PEREMPUAN",
        kategoriUsia,
        noHp: kategoriUsia === "USIA_DINI" ? null : (a.noHp ?? null),
        kelompokId: kId,
        kelompokNama: a.kelompok.nama,
        desaId: dId,
        desaNama: a.kelompok.desa.nama,
        totalWajib,
        hadir,
        izin,
        sakit,
        alpa,
        hadirPct,
      };
    }
  );

  const desaStats: MonthlyDesaBreakdown[] = desas.map((d) => {
    const c = desaCounters.get(d.id) ?? {
      totalSlot: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };
    return {
      desaId: d.id,
      desaNama: d.nama,
      kode: d.kode,
      jumlahKelompok: d.kelompoks.length,
      ...computeStatusPercentages(c),
    };
  });

  const kelompokStats: MonthlyKelompokBreakdown[] = [];
  for (const d of desas) {
    for (const k of d.kelompoks) {
      const c = kelompokCounters.get(k.id) ?? {
        totalSlot: 0,
        hadir: 0,
        izin: 0,
        sakit: 0,
      };
      kelompokStats.push({
        kelompokId: k.id,
        kelompokNama: k.nama,
        desaId: d.id,
        desaNama: d.nama,
        ...computeStatusPercentages(c),
      });
    }
  }

  return {
    bulan,
    availableMonths,
    totalSesi: monthSessions.length,
    overall: computeStatusPercentages(overallCounter),
    desaStats,
    kelompokStats,
    anggotaMonitoring,
  };
}
