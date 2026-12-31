import * as XLSX from "xlsx";
import {
  formatJamWib,
  formatTanggalIndo,
  formatTanggalIso,
  formatTargetPesertaLabel,
  sanitizeFilenameSegment,
} from "./format";
import type {
  AnggotaAttendanceRow,
  JenisKelaminType,
  KpiStats,
  SesiSummary,
} from "./types";
import {
  KATEGORI_USIA_META,
  formatTanggalLahirIndo,
  formatTargetKategoriLabel,
  parseIsoDateToUtc,
} from "./kategori-usia";
import { formatTargetPengurusLabel } from "./kepengurusan";
import type { PengurusMonitoringPayload } from "./pengurus-monitoring";
import { normalizeNoHp } from "./phone";
import type { KategoriUsiaType } from "./types";

export interface ParsedExcelEntry {
  nama: string;
  jenisKelamin: JenisKelaminType;
  tanggalLahir: string | null; // YYYY-MM-DD
  statusMenikah: boolean;
  noHp: string | null;
}

export interface ParsedExcelNamesResult {
  names: string[];
  entries: ParsedExcelEntry[];
  totalNonEmpty: number;
  skippedDuplicates: number;
  detectedColumnHeader: string | null;
  detectedBirthCol: boolean;
  detectedStatusCol: boolean;
  detectedGenderCol: boolean;
  detectedPhoneCol: boolean;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  ags: 8,
  agust: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

function toIsoDateString(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return parseIsoDateToUtc(iso) ? iso : null;
}

/**
 * Mengurai tanggal lahir dari berbagai format Excel:
 * - Serial number Excel (mis. 38941)
 * - Date object
 * - Teks Indonesia/Inggris: "12 Agustus 2006", "Wonogiri, 12 Agustus 2006", "5 Jan 1990"
 * - Format angka: "12/08/2006", "12-08-2006", "2006-08-12"
 * - Tahun saja: "2006"
 */
export function parseBirthDateCell(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return toIsoDateString(
      raw.getFullYear(),
      raw.getMonth() + 1,
      raw.getDate()
    );
  }

  if (typeof raw === "number" && Number.isFinite(raw)) {
    // Jika 4 digit angka seperti tahun lahir (1900-2099)
    if (raw >= 1900 && raw <= new Date().getFullYear()) {
      return toIsoDateString(Math.floor(raw), 1, 1);
    }
    // Excel serial date
    if (raw > 0 && raw < 80000) {
      const parsed = XLSX.SSF.parse_date_code(raw);
      if (parsed && parsed.y >= 1900 && parsed.y <= new Date().getFullYear()) {
        return toIsoDateString(parsed.y, parsed.m, parsed.d);
      }
    }
    return null;
  }

  let text = String(raw).trim();
  if (!text) return null;

  // Jika format TTL seperti "Wonogiri, 12 Agustus 2006", ambil bagian setelah koma
  if (text.includes(",")) {
    const afterComma = text.split(",").slice(1).join(",").trim();
    if (/\d/.test(afterComma)) {
      text = afterComma;
    }
  }

  // Format ISO YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    return toIsoDateString(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    return toIsoDateString(y, m, d);
  }

  // Format "12 Agustus 2006", "12-Agu-2006", "12 Agt 2006"
  const textMonthMatch = text.match(
    /(\d{1,2})\s*[-/\s]\s*([a-zA-Z]+)\.?\s*[-/\s]\s*(\d{4})/
  );
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const monthKey = textMonthMatch[2].toLowerCase();
    const year = Number(textMonthMatch[3]);
    const month = MONTH_NAME_MAP[monthKey];
    if (month) {
      return toIsoDateString(year, month, day);
    }
  }

  // Format "Agustus 2006"
  const monthYearMatch = text.match(/^([a-zA-Z]+)\.?\s*[-/\s]\s*(\d{4})$/);
  if (monthYearMatch) {
    const month = MONTH_NAME_MAP[monthYearMatch[1].toLowerCase()];
    const year = Number(monthYearMatch[2]);
    if (month) {
      return toIsoDateString(year, month, 1);
    }
  }

  // Hanya tahun 4 digit: "2006"
  const yearOnlyMatch = text.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    return toIsoDateString(Number(yearOnlyMatch[1]), 1, 1);
  }

  return null;
}

/**
 * Mengurai status menikah dari Excel:
 * - Tanda "(M)" atau "M" atau "Menikah"/"Kawin" => true
 * - Kosong atau "Belum Menikah" => false
 */
export function parseMaritalStatusCell(raw: unknown): boolean {
  const val = String(raw ?? "").trim().toLowerCase();
  if (!val) return false;
  if (val.includes("belum")) return false;
  if (/\(\s*m\s*\)/i.test(val)) return true;
  if (val === "m") return true;
  if (/^(menikah|sudah\s+menikah|kawin|sudah\s+kawin|married|nikah)$/i.test(val)) {
    return true;
  }
  return false;
}

function parseGenderCell(
  raw: string,
  fallback: JenisKelaminType
): JenisKelaminType {
  const val = raw.trim().toLowerCase();
  if (!val) return fallback;
  if (
    val === "p" ||
    val === "pr" ||
    val === "w" ||
    val.includes("perempuan") ||
    val.includes("wanita") ||
    val.includes("putri") ||
    val === "female"
  ) {
    return "PEREMPUAN";
  }
  if (
    val === "l" ||
    val === "lk" ||
    val.includes("laki") ||
    val.includes("pria") ||
    val.includes("putra") ||
    val === "male"
  ) {
    return "LAKI_LAKI";
  }
  return fallback;
}

/**
 * Membaca sheet pertama file .xlsx, mendeteksi kolom Nama (serta opsional Jenis Kelamin/L/P,
 * Tanggal Lahir/TTL/Tahun Lahir, dan Status Nikah/(M)), menghapus baris kosong/duplikat,
 * lalu mengurutkannya A-Z.
 */
export function parseAnggotaNamesFromWorkbook(
  buffer: ArrayBuffer,
  defaultGender: JenisKelaminType = "LAKI_LAKI"
): ParsedExcelNamesResult {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      names: [],
      entries: [],
      totalNonEmpty: 0,
      skippedDuplicates: 0,
      detectedColumnHeader: null,
      detectedBirthCol: false,
      detectedStatusCol: false,
      detectedGenderCol: false,
      detectedPhoneCol: false,
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
    raw: true,
  });

  if (rows.length === 0) {
    return {
      names: [],
      entries: [],
      totalNonEmpty: 0,
      skippedDuplicates: 0,
      detectedColumnHeader: null,
      detectedBirthCol: false,
      detectedStatusCol: false,
      detectedGenderCol: false,
      detectedPhoneCol: false,
    };
  }

  let headerRowIndex = -1;
  let nameColIndex = -1;
  let genderColIndex = -1;
  let birthColIndex = -1;
  let statusColIndex = -1;
  let phoneColIndex = -1;
  let detectedColumnHeader: string | null = null;

  const exactHeaderPattern =
    /^(nama|nama\s*lengkap|nama\s*anggota|nama\s*peserta|nama\s*jamaah|name|full\s*name)$/i;
  const looseHeaderPattern = /^nama\b/i;
  const genderHeaderPattern =
    /^(jk|j\.k\.|l\/p|jenis\s*kelamin|kelamin|gender)$/i;
  const birthHeaderPattern =
    /(tanggal\s*lahir|tgl\.?\s*lahir|kelahiran|tahun\s*lahir|thn\.?\s*lahir|^ttl$|^tempat.*lahir|birth\s*date|^dob$|^lahir$)/i;
  const statusHeaderPattern =
    /(status\s*(nikah|pernikahan|perkawinan|kawin|\(m\))?|^nikah$|^pernikahan$|^kawin$|^ket\.?$|^keterangan$)/i;
  const phoneHeaderPattern =
    /(no\.?\s*(hp|wa|whatsapp|telp|telepon|handphone)|^(hp|wa|whatsapp|telepon|kontak)$)/i;

  const scanLimit = Math.min(rows.length, 10);
  for (let r = 0; r < scanLimit; r++) {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    for (let c = 0; c < row.length; c++) {
      const cellText = String(row[c] ?? "").trim();
      if (!cellText) continue;
      if (exactHeaderPattern.test(cellText)) {
        headerRowIndex = r;
        nameColIndex = c;
        detectedColumnHeader = cellText;
      }
      if (genderColIndex === -1 && genderHeaderPattern.test(cellText)) {
        genderColIndex = c;
      }
      if (birthColIndex === -1 && birthHeaderPattern.test(cellText)) {
        birthColIndex = c;
      }
      if (statusColIndex === -1 && statusHeaderPattern.test(cellText)) {
        statusColIndex = c;
      }
      if (phoneColIndex === -1 && phoneHeaderPattern.test(cellText)) {
        phoneColIndex = c;
      }
    }
    if (nameColIndex !== -1) break;
  }

  // Jika ditemukan nama di baris tertentu, pastikan kolom tambahan di baris header yang sama ikut terpindai
  if (headerRowIndex >= 0) {
    const headerRow = Array.isArray(rows[headerRowIndex])
      ? rows[headerRowIndex]
      : [];
    for (let c = 0; c < headerRow.length; c++) {
      const cellText = String(headerRow[c] ?? "").trim();
      if (!cellText || c === nameColIndex) continue;
      if (genderColIndex === -1 && genderHeaderPattern.test(cellText)) {
        genderColIndex = c;
      }
      if (birthColIndex === -1 && birthHeaderPattern.test(cellText)) {
        birthColIndex = c;
      }
      if (statusColIndex === -1 && statusHeaderPattern.test(cellText)) {
        statusColIndex = c;
      }
      if (phoneColIndex === -1 && phoneHeaderPattern.test(cellText)) {
        phoneColIndex = c;
      }
    }
  }

  if (nameColIndex === -1) {
    for (let r = 0; r < scanLimit; r++) {
      const row = Array.isArray(rows[r]) ? rows[r] : [];
      for (let c = 0; c < row.length; c++) {
        const cellText = String(row[c] ?? "").trim();
        if (
          looseHeaderPattern.test(cellText) &&
          !/kelompok|desa|daerah|ayah|ibu|orang\s*tua/i.test(cellText)
        ) {
          headerRowIndex = r;
          nameColIndex = c;
          detectedColumnHeader = cellText;
          break;
        }
      }
      if (nameColIndex !== -1) break;
    }
  }

  // Fallback: cari kolom dengan proporsi string nama alfabetis tertinggi (abaikan kolom nomor urut)
  if (nameColIndex === -1) {
    const maxCols = rows.reduce(
      (max, row) => Math.max(max, Array.isArray(row) ? row.length : 0),
      0
    );
    let bestScore = -1;
    for (let c = 0; c < maxCols; c++) {
      let score = 0;
      for (let r = 0; r < rows.length; r++) {
        const val = String(
          (Array.isArray(rows[r]) ? rows[r][c] : "") ?? ""
        ).trim();
        if (!val) continue;
        if (/^[a-zA-Z\s.'`-]{2,}$/.test(val) && !/^(no|alamat|hp|ket)$/i.test(val)) {
          score += val.includes(" ") ? 2 : 1;
        } else if (/^\d+$/.test(val)) {
          score -= 1;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        nameColIndex = c;
      }
    }
    if (nameColIndex === -1) nameColIndex = 0;
  }

  const startRow = headerRowIndex >= 0 ? headerRowIndex + 1 : 0;
  const ignoreLabels = new Set([
    "no",
    "nama",
    "nama lengkap",
    "nama anggota",
    "nama peserta",
    "alamat",
    "no hp",
    "telepon",
    "keterangan",
  ]);

  const uniqueMap = new Map<string, ParsedExcelEntry>();
  let totalNonEmpty = 0;

  for (let r = startRow; r < rows.length; r++) {
    const row = Array.isArray(rows[r]) ? rows[r] : [];
    const rawCell = String(row[nameColIndex] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (!rawCell) continue;
    if (/^\d+$/.test(rawCell)) continue;
    if (ignoreLabels.has(rawCell.toLowerCase())) continue;

    // Deteksi jika tanda (M) menempel di kolom nama, lalu bersihkan dari nama
    const marriedInName = /\(\s*m\s*\)/i.test(rawCell);
    const cleanedName = rawCell
      .replace(/\s*\(\s*m\s*\)\s*/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleanedName) continue;

    totalNonEmpty++;
    const key = cleanedName.toLowerCase();
    if (!uniqueMap.has(key)) {
      const rawGender =
        genderColIndex >= 0 ? String(row[genderColIndex] ?? "") : "";
      const rawBirth = birthColIndex >= 0 ? row[birthColIndex] : null;
      const rawStatus = statusColIndex >= 0 ? row[statusColIndex] : "";
      const rawPhone = phoneColIndex >= 0 ? row[phoneColIndex] : null;

      uniqueMap.set(key, {
        nama: cleanedName,
        jenisKelamin: parseGenderCell(rawGender, defaultGender),
        tanggalLahir: parseBirthDateCell(rawBirth),
        statusMenikah: marriedInName || parseMaritalStatusCell(rawStatus),
        noHp: normalizeNoHp(rawPhone),
      });
    }
  }

  const entries = Array.from(uniqueMap.values()).sort((a, b) =>
    a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
  );
  const names = entries.map((e) => e.nama);

  return {
    names,
    entries,
    totalNonEmpty,
    skippedDuplicates: totalNonEmpty - entries.length,
    detectedColumnHeader,
    detectedBirthCol: birthColIndex >= 0,
    detectedStatusCol: statusColIndex >= 0,
    detectedGenderCol: genderColIndex >= 0,
    detectedPhoneCol: phoneColIndex >= 0,
  };
}

export function buildRekapWorkbook(params: {
  sesi: SesiSummary;
  kpi: KpiStats;
  rows: AnggotaAttendanceRow[];
}): { buffer: Buffer; filename: string } {
  const { sesi, kpi, rows } = params;

  const materiStr =
    sesi.daftarMateri.length > 0
      ? sesi.daftarMateri
        .map((m) => `${m.materi} / ${m.pemateri}`)
        .join("; ")
      : "-";

  const tanggalLabel = formatTanggalIndo(sesi.tanggal);
  const tanggalFile = formatTanggalIso(sesi.tanggal) || "sesi";

  const aoa: (string | number)[][] = [
    ["LAPORAN PRESENSI PENGAJIAN - ABSEN WONGKOTA"],
    [`Agenda : ${sesi.judulAgenda}`],
    [
      `Waktu & Tempat : ${tanggalLabel} | ${sesi.jamMulai} - ${sesi.jamSelesai} | ${sesi.tempat}`,
    ],
    [`Materi & Pemateri : ${materiStr}`],
    [
      `Ringkasan Kehadiran : Total Anggota: ${kpi.totalAnggota} | Hadir: ${kpi.hadir} | Izin: ${kpi.izin} | Sakit: ${kpi.sakit} | Alpa: ${kpi.alpa} | Persentase: ${kpi.persentase}%`,
    ],
    [],
    [
      "No",
      "Nama Anggota",
      "Kelompok",
      "Desa",
      "Status",
      "Alasan",
      "Waktu Absen",
      "Metode Absen",
    ],
  ];

  const sortedRows = [...rows].sort((a, b) =>
    a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
  );

  sortedRows.forEach((row, index) => {
    const status = row.absensi ? row.absensi.status : "ALPA";
    const alasan =
      row.absensi &&
        (row.absensi.status === "IZIN" || row.absensi.status === "SAKIT") &&
        row.absensi.alasan
        ? row.absensi.alasan
        : "-";
    const waktuAbsen = row.absensi ? formatJamWib(row.absensi.createdAt) : "-";
    const metodeAbsen = row.absensi
      ? row.absensi.sumber === "QR_MANDIRI"
        ? "Scan QR Mandiri"
        : "Input Admin"
      : "-";

    aoa.push([
      index + 1,
      row.nama,
      row.kelompokNama,
      row.desaNama,
      status,
      alasan,
      waktuAbsen,
      metodeAbsen,
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Atur lebar kolom otomatis (!cols) agar seluruh teks terbaca rapi tanpa terpotong
  const colWidths = [
    { wch: 6 },
    { wch: 28 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 32 },
    { wch: 16 },
    { wch: 20 },
  ];

  for (let r = 6; r < aoa.length; r++) {
    const row = aoa[r];
    for (let c = 0; c < colWidths.length; c++) {
      const len = String(row[c] ?? "").length + 4;
      if (len > colWidths[c].wch) {
        colWidths[c].wch = Math.min(len, 50);
      }
    }
  }
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Presensi");

  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  const safeTitle = sanitizeFilenameSegment(sesi.judulAgenda) || "Pengajian";
  const filename = `Rekap_Absen_Wongkota_${safeTitle}_${tanggalFile}.xlsx`;

  return { buffer, filename };
}

export interface AnggotaExportRow {
  nama: string;
  jenisKelamin: JenisKelaminType;
  tanggalLahir: string | null;
  statusMenikah: boolean;
  umur: number | null;
  kategoriUsia: KategoriUsiaType;
  noHp: string | null;
  kepengurusanLabel?: string;
  kelompokNama: string;
  desaNama: string;
}

export function buildAnggotaWorkbook(params: {
  wilayahLabel: string;
  filterLabel: string;
  rows: AnggotaExportRow[];
}): { buffer: Buffer; filename: string } {
  const { wilayahLabel, filterLabel, rows } = params;
  const now = new Date();
  const currentYear = now.getFullYear();
  const tanggalExportIndo = formatTanggalIndo(now);
  const tanggalFile = formatTanggalIso(now) || "export";

  const sortedRows = [...rows].sort((a, b) => {
    const desaCmp = a.desaNama.localeCompare(b.desaNama, "id", {
      sensitivity: "base",
    });
    if (desaCmp !== 0) return desaCmp;
    const kelCmp = a.kelompokNama.localeCompare(b.kelompokNama, "id", {
      sensitivity: "base",
    });
    if (kelCmp !== 0) return kelCmp;
    return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" });
  });

  const total = sortedRows.length;
  const lakiCount = sortedRows.filter(
    (r) => r.jenisKelamin === "LAKI_LAKI"
  ).length;
  const perempuanCount = total - lakiCount;
  const pctLaki = total > 0 ? Math.round((lakiCount / total) * 100) : 0;
  const pctPerempuan = total > 0 ? 100 - pctLaki : 0;

  const countByKat = (kat: KategoriUsiaType) =>
    sortedRows.filter((r) => r.kategoriUsia === kat).length;

  const aoa: (string | number)[][] = [
    ["DATA ANGGOTA TERKINI - ABSEN WONGKOTA"],
    [`Wilayah : ${wilayahLabel}`],
    [
      `Tanggal Export : ${tanggalExportIndo} | Patokan Umur : Tahun ${currentYear}`,
    ],
    [`Filter Aktif : ${filterLabel}`],
    [
      `Ringkasan : Total: ${total} | Laki-laki: ${lakiCount} (${pctLaki}%) | Perempuan: ${perempuanCount} (${pctPerempuan}%) | Usia Dini: ${countByKat("USIA_DINI")} | Remaja: ${countByKat("REMAJA")} | Usia Mandiri: ${countByKat("USIA_MANDIRI")} | Nikah: ${countByKat("NIKAH")} | Lansia: ${countByKat("LANSIA")}`,
    ],
    [],
    [
      "No",
      "Nama Anggota",
      "Jenis Kelamin",
      "Tanggal Lahir",
      "Umur",
      "Kategori Usia",
      "Status",
      "No HP / WA",
      "Kepengurusan / Kiayi",
      "Kelompok",
      "Desa",
    ],
  ];

  sortedRows.forEach((row, index) => {
    aoa.push([
      index + 1,
      row.nama,
      row.jenisKelamin === "LAKI_LAKI" ? "Laki-laki" : "Perempuan",
      row.tanggalLahir ? formatTanggalLahirIndo(row.tanggalLahir) : "-",
      row.umur !== null ? `${row.umur} th` : "-",
      KATEGORI_USIA_META[row.kategoriUsia].label,
      row.statusMenikah ? "(M)" : "Belum Menikah",
      row.kategoriUsia === "USIA_DINI" ? "-" : (row.noHp || "-"),
      row.kepengurusanLabel || "-",
      row.kelompokNama,
      row.desaNama,
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  const colWidths = [
    { wch: 6 },
    { wch: 28 },
    { wch: 15 },
    { wch: 20 },
    { wch: 10 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 16 },
  ];

  for (let r = 6; r < aoa.length; r++) {
    const row = aoa[r];
    for (let c = 0; c < colWidths.length; c++) {
      const len = String(row[c] ?? "").length + 4;
      if (len > colWidths[c].wch) {
        colWidths[c].wch = Math.min(len, 48);
      }
    }
  }
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Data Anggota");

  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  const safeScope = sanitizeFilenameSegment(wilayahLabel) || "Wonogiri_Kota";
  const filename = `Data_Anggota_Wongkota_${safeScope}_${tanggalFile}.xlsx`;

  return { buffer, filename };
}

export function buildAnggotaTemplateWorkbook(): {
  buffer: Buffer;
  filename: string;
} {
  const sampleAoa: (string | number)[][] = [
    ["No", "Nama Anggota", "JK", "Tanggal Lahir", "Status", "No HP / WA"],
    [1, "Ahmad Fauzi", "L", "12 Agustus 2006", "", "081234567890"],
    [2, "Siti Aminah", "P", "15 Mei 1996", "(M)", "085678901234"],
    [3, "Muhammad Ridwan", "L", "3 November 2015", "", ""],
    [4, "Hj. Suparmi", "P", "10 Januari 1962", "(M)", "081398765432"],
  ];

  const guideAoa: (string | number)[][] = [
    ["PANDUAN PENGISIAN TEMPLATE IMPORT ANGGOTA - ABSEN WONGKOTA"],
    [],
    ["Kolom", "Keterangan", "Contoh Isi"],
    [
      "Nama Anggota",
      "Wajib diisi. Nama lengkap jamaah (otomatis diurutkan A-Z saat import).",
      "Ahmad Fauzi",
    ],
    [
      "JK",
      "Jenis Kelamin: isi L (Laki-laki) atau P (Perempuan).",
      "L atau P",
    ],
    [
      "Tanggal Lahir",
      "Format bebas: '12 Agustus 2006', '12/08/2006', atau '2006-08-12'. Dipakai menghitung umur & kategori usia otomatis.",
      "12 Agustus 2006",
    ],
    [
      "Status",
      "Isi (M) jika sudah menikah, kosongkan jika belum menikah. Usia 60+ otomatis masuk Lansia.",
      "(M) atau kosong",
    ],
    [
      "No HP / WA",
      "Nomor WhatsApp aktif (misal 081234567890). Untuk kategori Usia Dini (12 th ke bawah) dikosongkan saja.",
      "081234567890 atau kosong",
    ],
  ];

  const templateSheet = XLSX.utils.aoa_to_sheet(sampleAoa);
  templateSheet["!cols"] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 8 },
    { wch: 22 },
    { wch: 14 },
    { wch: 18 },
  ];

  const guideSheet = XLSX.utils.aoa_to_sheet(guideAoa);
  guideSheet["!cols"] = [{ wch: 18 }, { wch: 64 }, { wch: 22 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, templateSheet, "Template Anggota");
  XLSX.utils.book_append_sheet(workbook, guideSheet, "Panduan");

  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  return {
    buffer,
    filename: "Template_Import_Anggota_Wongkota.xlsx",
  };
}

export function buildMonthlyRekapWorkbook(params: {
  wilayahLabel: string;
  periodeLabel: string;
  tingkatLabel: string;
  summary: {
    totalSesi: number;
    totalAnggotaSesi: number;
    totalHadir: number;
    totalIzin: number;
    totalSakit: number;
    totalAlpa: number;
    rataPersentase: number;
  };
  items: Array<{ sesi: SesiSummary; kpi: KpiStats }>;
}): { buffer: Buffer; filename: string } {
  const { wilayahLabel, periodeLabel, tingkatLabel, summary, items } = params;

  const aoa: (string | number)[][] = [
    ["REKAP PRESENSI PENGAJIAN BULANAN - ABSEN WONGKOTA"],
    [`Wilayah Pantauan : ${wilayahLabel}`],
    [`Periode : ${periodeLabel} | Tingkat : ${tingkatLabel}`],
    [
      `Ringkasan : Total Sesi: ${summary.totalSesi} | Hadir: ${summary.totalHadir} | Izin: ${summary.totalIzin} | Sakit: ${summary.totalSakit} | Alpa: ${summary.totalAlpa} | Rata-rata Kehadiran: ${summary.rataPersentase}%`,
    ],
    [],
    [
      "No",
      "Tanggal",
      "Jam",
      "Kode Sesi",
      "Tingkat",
      "Wilayah Sesi",
      "Judul Agenda",
      "Target Peserta",
      "Tempat",
      "Total Peserta",
      "Hadir",
      "Izin",
      "Sakit",
      "Alpa",
      "Persentase (%)",
    ],
  ];

  items.forEach(({ sesi, kpi }, idx) => {
    const wilayahSesi =
      sesi.tingkat === "DAERAH"
        ? "Daerah Wonogiri Kota"
        : sesi.tingkat === "DESA"
          ? `Desa ${sesi.desaNama ?? "-"}`
          : `Kelompok ${sesi.kelompokNama ?? "-"}`;

    const targetLabel =
      sesi.targetAnggotaIds && sesi.targetAnggotaIds.length > 0
        ? `Khusus ${sesi.targetAnggotaIds.length} Orang Terpilih`
        : `${formatTargetPesertaLabel(sesi.targetPeserta)} • ${formatTargetKategoriLabel(sesi.targetKategori)}${
            sesi.targetPengurus && sesi.targetPengurus.length > 0
              ? ` • ${formatTargetPengurusLabel(sesi.targetPengurus)}`
              : ""
          }`;

    aoa.push([
      idx + 1,
      formatTanggalIndo(sesi.tanggal),
      `${sesi.jamMulai} - ${sesi.jamSelesai} WIB`,
      sesi.kodeSesi,
      sesi.tingkat,
      wilayahSesi,
      sesi.judulAgenda,
      targetLabel,
      sesi.tempat,
      kpi.totalAnggota,
      kpi.hadir,
      kpi.izin,
      kpi.sakit,
      kpi.alpa,
      `${kpi.persentase}%`,
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  const colWidths = [
    { wch: 6 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
    { wch: 30 },
    { wch: 26 },
    { wch: 24 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 15 },
  ];

  for (let r = 5; r < aoa.length; r++) {
    const row = aoa[r];
    for (let c = 0; c < colWidths.length; c++) {
      const len = String(row[c] ?? "").length + 3;
      if (len > colWidths[c].wch) {
        colWidths[c].wch = Math.min(len, 45);
      }
    }
  }
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Bulanan");

  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  const safePeriod = sanitizeFilenameSegment(periodeLabel) || "Semua_Periode";
  const safeScope = sanitizeFilenameSegment(wilayahLabel) || "Wongkota";
  const filename = `Rekap_Bulanan_Wongkota_${safeScope}_${safePeriod}.xlsx`;

  return { buffer, filename };
}

export function buildPengurusMonitoringWorkbook(
  payload: PengurusMonitoringPayload,
  periodeLabel: string
): { buffer: Buffer; filename: string } {
  const scopeLabel =
    payload.scopeSesi === "PENGURUS_ONLY"
      ? "Khusus Pengajian Pengurus"
      : "Semua Sesi yang Diikuti";

  const aoa: (string | number)[][] = [
    ["LAPORAN KEHADIRAN PENGURUS - ABSEN WONGKOTA"],
    [`Periode : ${periodeLabel} | Cakupan Sesi : ${scopeLabel}`],
    [
      `Ringkasan Keseluruhan : Total Jabatan Terdaftar: ${payload.overall.jumlahPersonil} | Total Sesi: ${payload.totalSesi} | Hadir: ${payload.overall.hadir} (${payload.overall.hadirPct}%) | Izin: ${payload.overall.izin} | Sakit: ${payload.overall.sakit} | Alpa: ${payload.overall.alpa}`,
    ],
    [],
    [
      "No",
      "Jabatan / Peran",
      "Tingkat",
      "Wilayah Tugas",
      "Nama Pengurus",
      "Asal Kelompok",
      "Asal Desa",
      "No. HP / WA",
      "Sesi Wajib",
      "Hadir",
      "Izin",
      "Sakit",
      "Alpa",
      "Persentase Hadir",
    ],
  ];

  payload.items.forEach((item, idx) => {
    const tingkatLabel =
      item.tingkat === "DAERAH"
        ? "Daerah"
        : item.tingkat === "DESA"
          ? "Desa"
          : "Kelompok";
    aoa.push([
      idx + 1,
      item.jabatanLabel,
      tingkatLabel,
      item.wilayahLabel,
      item.nama,
      item.anggotaKelompokNama,
      item.anggotaDesaNama,
      item.noHp ?? "-",
      item.totalWajib,
      item.hadir,
      item.izin,
      item.sakit,
      item.alpa,
      `${item.hadirPct}%`,
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  const colWidths = [
    { wch: 6 },
    { wch: 24 },
    { wch: 12 },
    { wch: 26 },
    { wch: 26 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
  ];

  for (let r = 4; r < aoa.length; r++) {
    const row = aoa[r];
    for (let c = 0; c < colWidths.length; c++) {
      const len = String(row[c] ?? "").length + 3;
      if (len > colWidths[c].wch) {
        colWidths[c].wch = Math.min(len, 42);
      }
    }
  }
  worksheet["!cols"] = colWidths;

  const summaryAoa: (string | number)[][] = [
    ["RINGKASAN KEHADIRAN PER JABATAN PENGURUS"],
    [`Periode : ${periodeLabel} | Cakupan Sesi : ${scopeLabel}`],
    [],
    [
      "No",
      "Jabatan / Peran",
      "Jumlah Pengurus",
      "Total Kehadiran Wajib",
      "Hadir",
      "Izin",
      "Sakit",
      "Alpa",
      "Persentase Hadir",
    ],
  ];

  payload.jabatanGroups.forEach((g, idx) => {
    summaryAoa.push([
      idx + 1,
      g.jabatanLabel,
      g.jumlahPersonil,
      g.totalWajib,
      g.hadir,
      g.izin,
      g.sakit,
      g.alpa,
      `${g.hadirPct}%`,
    ]);
  });

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoa);
  summarySheet["!cols"] = [
    { wch: 6 },
    { wch: 30 },
    { wch: 18 },
    { wch: 22 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Daftar Pengurus");
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Ringkasan Jabatan");

  const buffer = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;

  const safePeriod = sanitizeFilenameSegment(periodeLabel) || "Semua_Periode";
  const filename = `Rekap_Pengurus_Wongkota_${safePeriod}.xlsx`;
  return { buffer, filename };
}
