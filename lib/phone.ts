import type { KategoriUsiaType } from "./types";

/**
 * Menormalkan nomor HP/WhatsApp Indonesia ke format lokal "08..." untuk penyimpanan & tampilan.
 * Otomatis menambahkan leading "0" apabila angka dimulai dari "8" (umum terjadi saat import Excel)
 * dan mengonversi awalan "62" / "+62" menjadi "0".
 */
export function normalizeNoHp(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let str = String(raw).trim();
  if (!str) return null;

  // Abaikan teks placeholder
  if (/^(-|kosong|tidak\s*ada|none|null)$/i.test(str)) {
    return null;
  }

  // Ambil hanya digit (abaikan spasi, tanda hubung, titik, kurung, tanda +)
  let digits = str.replace(/[^\d]/g, "");
  if (!digits) return null;

  if (digits.startsWith("62")) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith("8")) {
    digits = `0${digits}`;
  }

  if (digits.length < 8 || digits.length > 16) {
    return null;
  }

  str = digits;
  return str;
}

/**
 * Sesuai aturan operasional: nomor HP/WA kategori USIA DINI selalu dikosongkan.
 */
export function sanitizeNoHpByKategori(
  raw: unknown,
  kategoriUsia: KategoriUsiaType
): string | null {
  if (kategoriUsia === "USIA_DINI") {
    return null;
  }
  return normalizeNoHp(raw);
}

/**
 * Mengonversi nomor HP tersimpan ("08...") menjadi nomor internasional ("628...") untuk link WhatsApp.
 */
export function formatWaDigits(noHp: string | null | undefined): string | null {
  const normalized = normalizeNoHp(noHp);
  if (!normalized) return null;
  if (normalized.startsWith("0")) {
    return `62${normalized.slice(1)}`;
  }
  return normalized;
}

export function buildWhatsappUrl(
  noHp: string | null | undefined
): string | null {
  const digits = formatWaDigits(noHp);
  if (!digits) return null;
  return `https://wa.me/${digits}`;
}
