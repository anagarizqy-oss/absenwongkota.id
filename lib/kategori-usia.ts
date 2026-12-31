import type { KategoriUsiaType, TingkatSesiType } from "./types";

export interface KategoriUsiaMeta {
  id: KategoriUsiaType;
  label: string;
  shortLabel: string;
  rangeLabel: string;
  badgeClass: string;
  dotClass: string;
  barClass: string;
  cardBorderClass: string;
  cardBgClass: string;
  textClass: string;
  order: number;
}

export const KATEGORI_USIA_ORDER: KategoriUsiaType[] = [
  "USIA_DINI",
  "REMAJA",
  "USIA_MANDIRI",
  "NIKAH",
  "LANSIA",
  "BELUM_DIKETAHUI",
];

export const KATEGORI_USIA_META: Record<KategoriUsiaType, KategoriUsiaMeta> = {
  USIA_DINI: {
    id: "USIA_DINI",
    label: "Usia Dini (Caberawit)",
    shortLabel: "Usia Dini",
    rangeLabel: "TK – SD (≤ 12 th)",
    badgeClass: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    dotClass: "bg-amber-500",
    barClass: "bg-amber-500",
    cardBorderClass: "border-amber-200",
    cardBgClass: "bg-amber-50/70",
    textClass: "text-amber-700",
    order: 1,
  },
  REMAJA: {
    id: "REMAJA",
    label: "Remaja",
    shortLabel: "Remaja",
    rangeLabel: "SMP – SMA (13–16 th)",
    badgeClass: "bg-violet-50 text-violet-800 ring-1 ring-violet-200",
    dotClass: "bg-violet-500",
    barClass: "bg-violet-500",
    cardBorderClass: "border-violet-200",
    cardBgClass: "bg-violet-50/70",
    textClass: "text-violet-700",
    order: 2,
  },
  USIA_MANDIRI: {
    id: "USIA_MANDIRI",
    label: "Usia Mandiri",
    shortLabel: "Usia Mandiri",
    rangeLabel: "17 th – Belum Menikah",
    badgeClass: "bg-sky-50 text-sky-800 ring-1 ring-sky-200",
    dotClass: "bg-sky-500",
    barClass: "bg-sky-500",
    cardBorderClass: "border-sky-200",
    cardBgClass: "bg-sky-50/70",
    textClass: "text-sky-700",
    order: 3,
  },
  NIKAH: {
    id: "NIKAH",
    label: "Nikah",
    shortLabel: "Nikah",
    rangeLabel: "Sudah Menikah (M)",
    badgeClass: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
    dotClass: "bg-emerald-500",
    barClass: "bg-emerald-500",
    cardBorderClass: "border-emerald-200",
    cardBgClass: "bg-emerald-50/70",
    textClass: "text-emerald-700",
    order: 4,
  },
  LANSIA: {
    id: "LANSIA",
    label: "Lansia",
    shortLabel: "Lansia",
    rangeLabel: "≥ 60 th",
    badgeClass: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    dotClass: "bg-slate-500",
    barClass: "bg-slate-500",
    cardBorderClass: "border-slate-200",
    cardBgClass: "bg-slate-50",
    textClass: "text-slate-700",
    order: 5,
  },
  BELUM_DIKETAHUI: {
    id: "BELUM_DIKETAHUI",
    label: "Belum Ada Tgl Lahir",
    shortLabel: "Belum Diisi",
    rangeLabel: "Data lahir kosong",
    badgeClass: "bg-stone-100 text-stone-600 ring-1 ring-stone-200",
    dotClass: "bg-stone-400",
    barClass: "bg-stone-400",
    cardBorderClass: "border-stone-200",
    cardBgClass: "bg-stone-50",
    textClass: "text-stone-600",
    order: 6,
  },
};

export function extractBirthYear(
  tanggalLahir: Date | string | null | undefined
): number | null {
  if (!tanggalLahir) return null;
  if (typeof tanggalLahir === "string") {
    const match = tanggalLahir.trim().match(/^(\d{4})/);
    if (match) return Number(match[1]);
    const parsed = new Date(tanggalLahir);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
  }
  return Number.isNaN(tanggalLahir.getTime())
    ? null
    : tanggalLahir.getUTCFullYear();
}

/**
 * Menghitung umur berpatokan pada tahun sekarang (tahunSekarang - tahunLahir).
 * Contoh: "12 Agustus 2006" pada tahun 2026 => 20 tahun.
 */
export function hitungUmur(
  tanggalLahir: Date | string | null | undefined,
  referenceYear: number = new Date().getFullYear()
): number | null {
  const birthYear = extractBirthYear(tanggalLahir);
  if (birthYear === null) return null;
  const age = referenceYear - birthYear;
  return age >= 0 && age <= 130 ? age : null;
}

/**
 * Menentukan kategori usia anggota:
 * - Lansia: >= 60 tahun
 * - Nikah: statusMenikah = true (tanda (M) dari Excel atau diubah admin)
 * - Usia Mandiri: 17 – 59 tahun & belum menikah
 * - Remaja: > 12 tahun & < 17 tahun (13–16 tahun, SMP – SMA)
 * - Usia Dini (Caberawit): <= 12 tahun (TK – SD)
 */
export function tentukanKategoriUsia(params: {
  tanggalLahir: Date | string | null | undefined;
  statusMenikah: boolean;
  referenceYear?: number;
}): { umur: number | null; kategoriUsia: KategoriUsiaType } {
  const umur = hitungUmur(params.tanggalLahir, params.referenceYear);

  if (umur !== null && umur >= 60) {
    return { umur, kategoriUsia: "LANSIA" };
  }

  if (params.statusMenikah) {
    return { umur, kategoriUsia: "NIKAH" };
  }

  if (umur === null) {
    return { umur: null, kategoriUsia: "BELUM_DIKETAHUI" };
  }

  if (umur >= 17) {
    return { umur, kategoriUsia: "USIA_MANDIRI" };
  }

  if (umur > 12) {
    return { umur, kategoriUsia: "REMAJA" };
  }

  return { umur, kategoriUsia: "USIA_DINI" };
}

export function formatTanggalLahirIndo(
  tanggalLahir: Date | string | null | undefined
): string {
  if (!tanggalLahir) return "-";
  const iso =
    typeof tanggalLahir === "string"
      ? tanggalLahir.slice(0, 10)
      : tanggalLahir.toISOString().slice(0, 10);
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return "-";
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function parseIsoDateToUtc(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > new Date().getFullYear() + 1) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export const SELECTABLE_KATEGORI_USIA: KategoriUsiaType[] = [
  "USIA_DINI",
  "REMAJA",
  "USIA_MANDIRI",
  "NIKAH",
  "LANSIA",
];

export function parseTargetKategoriJson(raw: unknown): KategoriUsiaType[] {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<string>(SELECTABLE_KATEGORI_USIA);
  const unique = Array.from(
    new Set(
      raw
        .map((v) => String(v ?? "").toUpperCase().trim())
        .filter((v) => validSet.has(v))
    )
  ) as KategoriUsiaType[];
  if (unique.length === 0 || unique.length >= SELECTABLE_KATEGORI_USIA.length) {
    return [];
  }
  return unique.sort(
    (a, b) => KATEGORI_USIA_META[a].order - KATEGORI_USIA_META[b].order
  );
}

export function isAnggotaEligibleForSesi(
  anggota: {
    id?: number;
    jenisKelamin: string;
    kategoriUsia: KategoriUsiaType;
    kepengurusans?: Array<{ tingkat: TingkatSesiType | string }>;
  },
  sesi: {
    targetPeserta: string;
    targetKategori: KategoriUsiaType[];
    targetPengurus?: TingkatSesiType[];
    targetAnggotaIds?: number[];
  }
): boolean {
  if (sesi.targetAnggotaIds && sesi.targetAnggotaIds.length > 0) {
    return (
      anggota.id !== undefined && sesi.targetAnggotaIds.includes(anggota.id)
    );
  }
  if (
    sesi.targetPeserta !== "UMUM" &&
    anggota.jenisKelamin !== sesi.targetPeserta
  ) {
    return false;
  }
  if (sesi.targetKategori.length > 0) {
    if (!sesi.targetKategori.includes(anggota.kategoriUsia)) {
      return false;
    }
  }
  if (sesi.targetPengurus && sesi.targetPengurus.length > 0) {
    const memberLevels = new Set(
      (anggota.kepengurusans ?? []).map((k) => String(k.tingkat).toUpperCase())
    );
    const matchesPengurus = sesi.targetPengurus.some((t) =>
      memberLevels.has(t)
    );
    if (!matchesPengurus) {
      return false;
    }
  }
  return true;
}

export function formatTargetKategoriLabel(
  targetKategori: KategoriUsiaType[] | undefined | null
): string {
  if (!targetKategori || targetKategori.length === 0) return "Semua Usia";
  return targetKategori
    .map((k) => KATEGORI_USIA_META[k]?.shortLabel ?? k)
    .join(", ");
}
