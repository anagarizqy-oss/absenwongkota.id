import { prisma } from "./prisma";
import { serializeSesi } from "./dashboard-data";
import { formatTanggalIso } from "./format";
import {
  isAnggotaEligibleForSesi,
  tentukanKategoriUsia,
} from "./kategori-usia";
import {
  TINGKAT_ORDER,
  compareJabatanGroups,
  resolveJabatanGroupMeta,
} from "./kepengurusan";
import type {
  JenisKelaminType,
  KategoriUsiaType,
  PeranPengurusType,
  TingkatSesiType,
} from "./types";

export type PengurusSesiScope = "ALL" | "PENGURUS_ONLY";

export interface PengurusLevelSummary {
  tingkat: TingkatSesiType | "ALL";
  label: string;
  jumlahPersonil: number;
  totalWajib: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  hadirPct: number;
  izinPct: number;
  sakitPct: number;
  alpaPct: number;
}

export interface PengurusMonitoringItem {
  kepengurusanId: number;
  anggotaId: number;
  nama: string;
  jenisKelamin: JenisKelaminType;
  kategoriUsia: KategoriUsiaType;
  noHp: string | null;
  anggotaKelompokId: number;
  anggotaKelompokNama: string;
  anggotaDesaId: number;
  anggotaDesaNama: string;
  tingkat: TingkatSesiType;
  peran: PeranPengurusType;
  jabatan: string | null;
  jabatanKey: string;
  jabatanLabel: string;
  jabatanPriority: number;
  wilayahDesaId: number | null;
  wilayahDesaNama: string | null;
  wilayahKelompokId: number | null;
  wilayahKelompokNama: string | null;
  wilayahLabel: string;
  totalWajib: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  hadirPct: number;
}

export interface PengurusJabatanGroupSummary {
  jabatanKey: string;
  jabatanLabel: string;
  priority: number;
  jumlahPersonil: number;
  totalWajib: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  hadirPct: number;
}

export interface PengurusMonitoringPayload {
  bulan: string;
  scopeSesi: PengurusSesiScope;
  availableMonths: string[];
  totalSesi: number;
  overall: PengurusLevelSummary;
  levelSummaries: PengurusLevelSummary[];
  jabatanGroups: PengurusJabatanGroupSummary[];
  items: PengurusMonitoringItem[];
  desaList: Array<{ id: number; nama: string }>;
  kelompokList: Array<{ id: number; nama: string; desaId: number }>;
}

function summarizeLevel(
  tingkat: TingkatSesiType | "ALL",
  label: string,
  rows: PengurusMonitoringItem[]
): PengurusLevelSummary {
  let totalWajib = 0;
  let hadir = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;
  for (const r of rows) {
    totalWajib += r.totalWajib;
    hadir += r.hadir;
    izin += r.izin;
    sakit += r.sakit;
    alpa += r.alpa;
  }
  const pct = (v: number) =>
    totalWajib > 0 ? Math.round((v / totalWajib) * 100) : 0;

  return {
    tingkat,
    label,
    jumlahPersonil: rows.length,
    totalWajib,
    hadir,
    izin,
    sakit,
    alpa,
    hadirPct: pct(hadir),
    izinPct: pct(izin),
    sakitPct: pct(sakit),
    alpaPct: pct(alpa),
  };
}

export async function getPengurusMonitoringPayload(filters: {
  bulan?: string;
  scopeSesi?: string;
}): Promise<PengurusMonitoringPayload> {
  const rawBulan = String(filters.bulan ?? "ALL").trim();
  const bulan =
    rawBulan === "ALL" || /^\d{4}-\d{2}$/.test(rawBulan) ? rawBulan : "ALL";
  const scopeSesi: PengurusSesiScope =
    String(filters.scopeSesi ?? "ALL").toUpperCase() === "PENGURUS_ONLY"
      ? "PENGURUS_ONLY"
      : "ALL";

  const [allSesiRaw, kepengurusansRaw, desasRaw, kelompoksRaw] =
    await Promise.all([
      prisma.sesiPengajian.findMany({
        include: {
          desa: { select: { nama: true } },
          kelompok: { select: { nama: true } },
          pesertaKhusus: { select: { anggotaId: true } },
        },
        orderBy: [{ tanggal: "desc" }, { id: "desc" }],
      }),
      prisma.kepengurusan.findMany({
        include: {
          desa: { select: { id: true, nama: true } },
          kelompok: {
            select: {
              id: true,
              nama: true,
              desa: { select: { id: true, nama: true } },
            },
          },
          anggota: {
            select: {
              id: true,
              nama: true,
              jenisKelamin: true,
              noHp: true,
              tanggalLahir: true,
              statusMenikah: true,
              kelompokId: true,
              kelompok: {
                select: {
                  id: true,
                  nama: true,
                  desa: { select: { id: true, nama: true } },
                },
              },
              kepengurusans: {
                select: { tingkat: true },
              },
            },
          },
        },
      }),
      prisma.desa.findMany({
        select: { id: true, nama: true },
        orderBy: { nama: "asc" },
      }),
      prisma.kelompok.findMany({
        select: { id: true, nama: true, desaId: true },
        orderBy: { nama: "asc" },
      }),
    ]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthSet = new Set<string>([currentMonth]);
  for (const s of allSesiRaw) {
    const ym = formatTanggalIso(s.tanggal).slice(0, 7);
    if (ym) monthSet.add(ym);
  }
  const availableMonths = Array.from(monthSet).sort((a, b) =>
    b.localeCompare(a)
  );

  const periodSessions = allSesiRaw
    .map(serializeSesi)
    .filter((s) => bulan === "ALL" || s.tanggal.slice(0, 7) === bulan);

  const memberIds = Array.from(
    new Set(kepengurusansRaw.map((k) => k.anggotaId))
  );
  const sesiIds = periodSessions.map((s) => s.id);

  const absensiRaw =
    sesiIds.length > 0 && memberIds.length > 0
      ? await prisma.absensi.findMany({
          where: {
            sesiId: { in: sesiIds },
            anggotaId: { in: memberIds },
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

  const items: PengurusMonitoringItem[] = kepengurusansRaw.map((k) => {
    const a = k.anggota;
    const anggotaDesaId = a.kelompok.desa.id;
    const anggotaKelompokId = a.kelompokId;
    const tingkat = k.tingkat as TingkatSesiType;
    const peran = k.peran as PeranPengurusType;

    const { kategoriUsia } = tentukanKategoriUsia({
      tanggalLahir: a.tanggalLahir
        ? a.tanggalLahir.toISOString().slice(0, 10)
        : null,
      statusMenikah: a.statusMenikah,
      referenceYear,
    });

    const jobMeta = resolveJabatanGroupMeta(peran, k.jabatan);

    const wilayahDesaId =
      tingkat === "DAERAH"
        ? null
        : tingkat === "DESA"
          ? k.desaId
          : (k.kelompok?.desa.id ?? anggotaDesaId);
    const wilayahDesaNama =
      tingkat === "DAERAH"
        ? null
        : tingkat === "DESA"
          ? (k.desa?.nama ?? null)
          : (k.kelompok?.desa.nama ?? a.kelompok.desa.nama);
    const wilayahKelompokId = tingkat === "KELOMPOK" ? k.kelompokId : null;
    const wilayahKelompokNama =
      tingkat === "KELOMPOK" ? (k.kelompok?.nama ?? null) : null;

    const wilayahLabel =
      tingkat === "DAERAH"
        ? "Daerah Wonogiri Kota"
        : tingkat === "DESA"
          ? `Desa ${wilayahDesaNama ?? "-"}`
          : `${wilayahKelompokNama ?? "-"} (${wilayahDesaNama ?? "-"})`;

    let totalWajib = 0;
    let hadir = 0;
    let izin = 0;
    let sakit = 0;

    for (const sesi of periodSessions) {
      if (sesi.tingkat === "DESA" && sesi.desaId && anggotaDesaId !== sesi.desaId) {
        continue;
      }
      if (
        sesi.tingkat === "KELOMPOK" &&
        sesi.kelompokId &&
        anggotaKelompokId !== sesi.kelompokId
      ) {
        continue;
      }

      if (scopeSesi === "PENGURUS_ONLY") {
        if (
          sesi.targetPengurus.length === 0 ||
          !sesi.targetPengurus.includes(tingkat)
        ) {
          continue;
        }
      }

      const eligible = isAnggotaEligibleForSesi(
        {
          id: a.id,
          jenisKelamin: a.jenisKelamin,
          kategoriUsia,
          kepengurusans: a.kepengurusans,
        },
        sesi
      );
      if (!eligible) continue;

      totalWajib++;
      const status = absensiBySesi.get(sesi.id)?.get(a.id);
      if (status === "HADIR") hadir++;
      else if (status === "IZIN") izin++;
      else if (status === "SAKIT") sakit++;
    }

    const alpa = Math.max(0, totalWajib - (hadir + izin + sakit));
    const hadirPct =
      totalWajib > 0 ? Math.round((hadir / totalWajib) * 100) : 0;

    return {
      kepengurusanId: k.id,
      anggotaId: a.id,
      nama: a.nama,
      jenisKelamin: a.jenisKelamin as JenisKelaminType,
      kategoriUsia,
      noHp: kategoriUsia === "USIA_DINI" ? null : (a.noHp ?? null),
      anggotaKelompokId,
      anggotaKelompokNama: a.kelompok.nama,
      anggotaDesaId,
      anggotaDesaNama: a.kelompok.desa.nama,
      tingkat,
      peran,
      jabatan: k.jabatan,
      jabatanKey: jobMeta.key,
      jabatanLabel: jobMeta.label,
      jabatanPriority: jobMeta.priority,
      wilayahDesaId,
      wilayahDesaNama,
      wilayahKelompokId,
      wilayahKelompokNama,
      wilayahLabel,
      totalWajib,
      hadir,
      izin,
      sakit,
      alpa,
      hadirPct,
    };
  });

  // Tersusun rapi sesuai jabatan -> tingkat (Daerah -> Desa -> Kelompok) -> wilayah -> nama A-Z
  items.sort((a, b) => {
    const jCmp = compareJabatanGroups(
      { key: a.jabatanKey, label: a.jabatanLabel, priority: a.jabatanPriority },
      { key: b.jabatanKey, label: b.jabatanLabel, priority: b.jabatanPriority }
    );
    if (jCmp !== 0) return jCmp;

    const tCmp =
      TINGKAT_ORDER.indexOf(a.tingkat) - TINGKAT_ORDER.indexOf(b.tingkat);
    if (tCmp !== 0) return tCmp;

    const wCmp = a.wilayahLabel.localeCompare(b.wilayahLabel, "id", {
      sensitivity: "base",
    });
    if (wCmp !== 0) return wCmp;

    return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
  });

  const jabatanGroupMap = new Map<string, PengurusJabatanGroupSummary>();
  for (const item of items) {
    const cur = jabatanGroupMap.get(item.jabatanKey) ?? {
      jabatanKey: item.jabatanKey,
      jabatanLabel: item.jabatanLabel,
      priority: item.jabatanPriority,
      jumlahPersonil: 0,
      totalWajib: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
      alpa: 0,
      hadirPct: 0,
    };
    cur.jumlahPersonil++;
    cur.totalWajib += item.totalWajib;
    cur.hadir += item.hadir;
    cur.izin += item.izin;
    cur.sakit += item.sakit;
    cur.alpa += item.alpa;
    jabatanGroupMap.set(item.jabatanKey, cur);
  }

  const jabatanGroups = Array.from(jabatanGroupMap.values())
    .map((g) => ({
      ...g,
      hadirPct:
        g.totalWajib > 0 ? Math.round((g.hadir / g.totalWajib) * 100) : 0,
    }))
    .sort((a, b) =>
      compareJabatanGroups(
        { key: a.jabatanKey, label: a.jabatanLabel, priority: a.priority },
        { key: b.jabatanKey, label: b.jabatanLabel, priority: b.priority }
      )
    );

  const levelSummaries: PengurusLevelSummary[] = [
    summarizeLevel(
      "DAERAH",
      "Pengurus Daerah",
      items.filter((i) => i.tingkat === "DAERAH")
    ),
    summarizeLevel(
      "DESA",
      "Pengurus Desa",
      items.filter((i) => i.tingkat === "DESA")
    ),
    summarizeLevel(
      "KELOMPOK",
      "Pengurus Kelompok",
      items.filter((i) => i.tingkat === "KELOMPOK")
    ),
  ];

  const overall = summarizeLevel("ALL", "Semua Pengurus", items);

  return {
    bulan,
    scopeSesi,
    availableMonths,
    totalSesi: periodSessions.length,
    overall,
    levelSummaries,
    jabatanGroups,
    items,
    desaList: desasRaw,
    kelompokList: kelompoksRaw,
  };
}
