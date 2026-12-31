export type RoleAdminType = "DAERAH" | "DESA" | "KELOMPOK";
export type TingkatSesiType = "DAERAH" | "DESA" | "KELOMPOK";
export type StatusAbsensiType = "HADIR" | "IZIN" | "SAKIT";
export type SumberAbsensiType = "QR_MANDIRI" | "ADMIN";
export type JenisKelaminType = "LAKI_LAKI" | "PEREMPUAN";
export type TargetPesertaType = "UMUM" | "LAKI_LAKI" | "PEREMPUAN";
export type PeranPengurusType = "KIAYI" | "WAKIL_KIAYI" | "PENGURUS";
export type KategoriUsiaType =
  | "USIA_DINI"
  | "REMAJA"
  | "USIA_MANDIRI"
  | "NIKAH"
  | "LANSIA"
  | "BELUM_DIKETAHUI";

export interface MateriItem {
  materi: string;
  pemateri: string;
}

export interface AdminSession {
  id: number;
  username: string;
  namaLengkap: string;
  role: RoleAdminType;
  desaId: number | null;
  desaNama: string | null;
  kelompokId: number | null;
  kelompokNama: string | null;
}

export interface SesiSummary {
  id: number;
  kodeSesi: string;
  judulAgenda: string;
  tingkat: TingkatSesiType;
  targetPeserta: TargetPesertaType;
  targetKategori: KategoriUsiaType[];
  targetPengurus: TingkatSesiType[];
  targetAnggotaIds: number[];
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
  createdAt: string;
}

export interface KpiStats {
  totalAnggota: number;
  hadir: number;
  izin: number;
  sakit: number;
  alpa: number;
  persentase: number;
}

export interface WilayahBreakdownItem extends KpiStats {
  id: number;
  nama: string;
  kode?: string;
  desaId?: number;
  desaNama?: string;
  jumlahKelompok?: number;
}

export interface KepengurusanItem {
  id: number;
  tingkat: TingkatSesiType;
  desaId: number | null;
  desaNama: string | null;
  kelompokId: number | null;
  kelompokNama: string | null;
  peran: PeranPengurusType;
  jabatan: string | null;
}

export interface AnggotaAttendanceRow {
  id: number;
  nama: string;
  jenisKelamin: JenisKelaminType;
  tanggalLahir: string | null;
  statusMenikah: boolean;
  umur: number | null;
  kategoriUsia: KategoriUsiaType;
  noHp: string | null;
  kepengurusans: KepengurusanItem[];
  isBaru: boolean;
  kelompokId: number;
  kelompokNama: string;
  desaId: number;
  desaNama: string;
  absensi: {
    id: number;
    status: StatusAbsensiType;
    alasan: string | null;
    email: string | null;
    sumber: SumberAbsensiType;
    createdAt: string;
  } | null;
}

export interface ManagedAdminAccount {
  id: number;
  username: string;
  namaLengkap: string;
  role: RoleAdminType;
  desaId: number | null;
  desaNama: string | null;
  kelompokId: number | null;
  kelompokNama: string | null;
  passwordPlain: string | null;
}
