import {
  JenisKelamin,
  PrismaClient,
  RoleAdmin,
  StatusAbsensi,
  SumberAbsensi,
  TingkatSesi,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { encryptPassword } from "../lib/password-vault";

const prisma = new PrismaClient();

interface WilayahSeed {
  nama: string;
  kode: string;
  kelompoks: string[];
}

const WILAYAH_DATA: WilayahSeed[] = [
  {
    nama: "Wonogiri",
    kode: "WNG",
    kelompoks: [
      "Bulusari",
      "Pokoh",
      "Sendang",
      "Wonogiri Kota 1",
      "Wonogiri Kota 2",
      "Wonokarto",
      "Segawe",
    ],
  },
  {
    nama: "Selogiri",
    kode: "SLG",
    kelompoks: [
      "Blalit",
      "Brajan",
      "Getas",
      "Nangger",
      "Ngaliyan",
      "Sanggrahan",
      "Tulakan",
      "Karang Tengah",
      "Matah",
    ],
  },
  {
    nama: "Ngadirojo",
    kode: "NGR",
    kelompoks: [
      "Kasihan",
      "Kerjo Kidul",
      "Ngadirojo",
      "Wahyu",
      "Dungsari",
      "Wonorejo",
    ],
  },
  {
    nama: "Sidoharjo",
    kode: "SDH",
    kelompoks: [
      "Donayan",
      "Sidoharjo 1",
      "Keron",
      "Mojoreno",
      "Sidoharjo 2",
      "Nongkorejo",
      "Wates",
    ],
  },
  {
    nama: "Betal",
    kode: "BTL",
    kelompoks: [
      "Betal Baru",
      "Petir 1",
      "Petir 2 Umar Hamdan",
      "Ronggo Jati Satu",
      "Ronggo Jati Dua",
      "Joyojiroto",
      "Manggis",
      "Beder",
      "Banyu Anget",
      "Pc.Sawit",
    ],
  },
];

const NAMA_DEPAN = [
  "Ahmad",
  "Aisyah",
  "Anisa",
  "Bagus",
  "Budi",
  "Cahyo",
  "Dewi",
  "Dimas",
  "Eko",
  "Fajar",
  "Fatimah",
  "Galih",
  "Hafiz",
  "Hendra",
  "Indah",
  "Irwan",
  "Joko",
  "Kartika",
  "Lestari",
  "Lukman",
  "Muhammad",
  "Nadia",
  "Nurul",
  "Prasetyo",
  "Putri",
  "Rahmat",
  "Rina",
  "Rizky",
  "Siti",
  "Slamet",
  "Sri",
  "Teguh",
  "Tri",
  "Umar",
  "Wahyu",
  "Wulan",
  "Yusuf",
  "Zahra",
  "Zainal",
];

const NAMA_BELAKANG = [
  "Abdullah",
  "Arifin",
  "Fauzan",
  "Hakim",
  "Hartono",
  "Hidayat",
  "Kusuma",
  "Maulana",
  "Nugroho",
  "Permana",
  "Pratama",
  "Purnomo",
  "Putra",
  "Rahayu",
  "Ramadhan",
  "Santoso",
  "Saputra",
  "Setiawan",
  "Susanto",
  "Utami",
  "Wibowo",
  "Wijaya",
];

const NAMA_PEREMPUAN = new Set([
  "Aisyah",
  "Anisa",
  "Dewi",
  "Fatimah",
  "Indah",
  "Kartika",
  "Lestari",
  "Nadia",
  "Nurul",
  "Putri",
  "Rina",
  "Siti",
  "Sri",
  "Wulan",
  "Zahra",
]);

function detectSampleGender(nama: string): JenisKelamin {
  const firstWord = nama.trim().split(/\s+/)[0] ?? "";
  return NAMA_PEREMPUAN.has(firstWord)
    ? JenisKelamin.PEREMPUAN
    : JenisKelamin.LAKI_LAKI;
}

function buildSampleBirthAndMarital(
  kelompokIdx: number,
  memberIdx: number
): { tanggalLahir: Date; statusMenikah: boolean; noHp: string | null } {
  const currentYear = new Date().getFullYear();
  // Distribusi sampel mencakup seluruh kategori:
  // 0: Usia Dini (9 th, noHp dikosongi), 1: Remaja (15 th), 2: Usia Mandiri (20 th, belum menikah),
  // 3: Usia Mandiri (23 th, belum menikah), 4: Nikah (30 th, (M)),
  // 5: Nikah (42 th, (M)), 6: Lansia (64 th, (M))
  const slots: Array<{ age: number; month: number; day: number; married: boolean }> = [
    { age: 9, month: 3, day: 14, married: false },
    { age: 15, month: 6, day: 21, married: false },
    { age: 20, month: 8, day: 12, married: false },
    { age: 23, month: 11, day: 5, married: false },
    { age: 30, month: 4, day: 18, married: true },
    { age: 42, month: 9, day: 27, married: true },
    { age: 64, month: 2, day: 9, married: true },
  ];
  const slot = slots[(memberIdx + kelompokIdx) % slots.length];
  const birthYear = currentYear - slot.age;
  const suffix = String((kelompokIdx * 100 + memberIdx + 1) % 10000).padStart(
    4,
    "0"
  );
  return {
    tanggalLahir: new Date(Date.UTC(birthYear, slot.month - 1, slot.day)),
    statusMenikah: slot.married,
    noHp: slot.age <= 12 ? null : `08122810${suffix}`,
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function generateSampleNames(kelompokIndex: number, count = 7): string[] {
  const names = new Set<string>();
  let offset = kelompokIndex * 5;
  while (names.size < count) {
    const first = NAMA_DEPAN[(offset * 3 + names.size * 7) % NAMA_DEPAN.length];
    const last =
      NAMA_BELAKANG[(offset * 5 + names.size * 11) % NAMA_BELAKANG.length];
    if (first !== last) {
      names.add(`${first} ${last}`);
    }
    offset++;
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b, "id"));
}

async function main() {
  const seedDemo =
    !process.argv.includes("--no-demo") && process.env.SEED_DEMO !== "false";

  console.log(
    `Memulai seeding database ABSEN WONGKOTA (Daerah Wonogiri Kota)${
      seedDemo ? "" : " [Mode Produksi: Tanpa Data Demo]"
    }...`
  );

  const passwordHash = await bcrypt.hash("admin313354", 10);
  const passwordEncrypted = encryptPassword("admin313354");

  await prisma.admin.upsert({
    where: { username: "admin_daerah" },
    update: {
      namaLengkap: "Admin Daerah Wonogiri Kota",
      role: RoleAdmin.DAERAH,
      passwordHash,
      passwordEncrypted,
      desaId: null,
      kelompokId: null,
    },
    create: {
      username: "admin_daerah",
      passwordHash,
      passwordEncrypted,
      namaLengkap: "Admin Daerah Wonogiri Kota",
      role: RoleAdmin.DAERAH,
    },
  });

  let kelompokCounter = 0;

  for (const desaSeed of WILAYAH_DATA) {
    const desa = await prisma.desa.upsert({
      where: { nama: desaSeed.nama },
      update: { kode: desaSeed.kode },
      create: {
        nama: desaSeed.nama,
        kode: desaSeed.kode,
      },
    });

    const desaUsername = `admin_${slugify(desa.nama)}`;
    await prisma.admin.upsert({
      where: { username: desaUsername },
      update: {
        namaLengkap: `Admin Desa ${desa.nama}`,
        role: RoleAdmin.DESA,
        desaId: desa.id,
        kelompokId: null,
        passwordHash,
        passwordEncrypted,
      },
      create: {
        username: desaUsername,
        passwordHash,
        passwordEncrypted,
        namaLengkap: `Admin Desa ${desa.nama}`,
        role: RoleAdmin.DESA,
        desaId: desa.id,
      },
    });

    for (const namaKelompok of desaSeed.kelompoks) {
      const kelompok = await prisma.kelompok.upsert({
        where: {
          desaId_nama: {
            desaId: desa.id,
            nama: namaKelompok,
          },
        },
        update: {},
        create: {
          nama: namaKelompok,
          desaId: desa.id,
        },
      });

      const rawKelompokSlug = `admin_${slugify(namaKelompok)}`;
      const kelompokUsername =
        rawKelompokSlug === desaUsername
          ? `admin_kelompok_${slugify(namaKelompok)}`
          : rawKelompokSlug;
      await prisma.admin.upsert({
        where: { username: kelompokUsername },
        update: {
          namaLengkap: `Admin Kelompok ${namaKelompok}`,
          role: RoleAdmin.KELOMPOK,
          desaId: desa.id,
          kelompokId: kelompok.id,
          passwordHash,
          passwordEncrypted,
        },
        create: {
          username: kelompokUsername,
          passwordHash,
          passwordEncrypted,
          namaLengkap: `Admin Kelompok ${namaKelompok}`,
          role: RoleAdmin.KELOMPOK,
          desaId: desa.id,
          kelompokId: kelompok.id,
        },
      });

      if (seedDemo) {
        const existingAnggotaCount = await prisma.anggota.count({
          where: { kelompokId: kelompok.id },
        });

      if (existingAnggotaCount === 0) {
        const sampleNames = generateSampleNames(kelompokCounter, 7);
        await prisma.anggota.createMany({
          data: sampleNames.map((nama, idx) => {
            const sampleMeta = buildSampleBirthAndMarital(kelompokCounter, idx);
            return {
              nama,
              jenisKelamin: detectSampleGender(nama),
              tanggalLahir: sampleMeta.tanggalLahir,
              statusMenikah: sampleMeta.statusMenikah,
              noHp: sampleMeta.noHp,
              kelompokId: kelompok.id,
              isBaru: false,
            };
          }),
        });
      } else {
        const existingList = await prisma.anggota.findMany({
          where: { kelompokId: kelompok.id },
          select: {
            id: true,
            nama: true,
            jenisKelamin: true,
            tanggalLahir: true,
            statusMenikah: true,
            noHp: true,
          },
          orderBy: { nama: "asc" },
        });
        for (let idx = 0; idx < existingList.length; idx++) {
          const item = existingList[idx];
          const detected = detectSampleGender(item.nama);
          const patchData: {
            jenisKelamin?: JenisKelamin;
            tanggalLahir?: Date;
            statusMenikah?: boolean;
            noHp?: string | null;
          } = {};
          if (
            detected === JenisKelamin.PEREMPUAN &&
            item.jenisKelamin !== JenisKelamin.PEREMPUAN
          ) {
            patchData.jenisKelamin = JenisKelamin.PEREMPUAN;
          }
          const sampleMeta = buildSampleBirthAndMarital(kelompokCounter, idx);
          const effectiveBirth = patchData.tanggalLahir ?? item.tanggalLahir;
          const approxAge = effectiveBirth
            ? new Date().getFullYear() - effectiveBirth.getUTCFullYear()
            : 25;
          if (!item.tanggalLahir) {
            patchData.tanggalLahir = sampleMeta.tanggalLahir;
            patchData.statusMenikah = sampleMeta.statusMenikah;
          }
          if (!item.noHp && sampleMeta.noHp && approxAge > 12) {
            patchData.noHp = sampleMeta.noHp;
          }
          if (Object.keys(patchData).length > 0) {
            await prisma.anggota.update({
              where: { id: item.id },
              data: patchData,
            });
          }
        }
      }
      }

      kelompokCounter++;
    }
  }

  if (seedDemo) {
    const existingSesi = await prisma.sesiPengajian.findUnique({
      where: { kodeSesi: "WKT-DAERAH-DEMO" },
    });

  if (!existingSesi) {
    const today = new Date();
    const dateOnly = new Date(
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
    );

    const sesi = await prisma.sesiPengajian.create({
      data: {
        kodeSesi: "WKT-DAERAH-DEMO",
        judulAgenda: "Pengajian Umum Daerah Wonogiri Kota",
        tingkat: TingkatSesi.DAERAH,
        tanggal: dateOnly,
        jamMulai: "08:00",
        jamSelesai: "10:30",
        tempat: "Masjid Agung Wonogiri Kota",
        daftarMateriJson: [
          { materi: "Makna Al-Quran", pemateri: "Bp Imran" },
          { materi: "Nasehat & Pembinaan", pemateri: "Bp Rizqy" },
        ],
        isAktif: true,
      },
    });

    const sampleMembers = await prisma.anggota.findMany({
      take: 45,
      orderBy: [{ kelompokId: "asc" }, { nama: "asc" }],
    });

    const absensiData = sampleMembers.map((anggota, idx) => {
      if (idx % 9 === 0) {
        return {
          sesiId: sesi.id,
          anggotaId: anggota.id,
          email: `anggota${anggota.id}@wongkota.test`,
          status: StatusAbsensi.IZIN,
          alasan: "Ada keperluan keluarga di luar kota",
          sumber: SumberAbsensi.QR_MANDIRI,
        };
      }
      if (idx % 13 === 0) {
        return {
          sesiId: sesi.id,
          anggotaId: anggota.id,
          email: null,
          status: StatusAbsensi.SAKIT,
          alasan: "Sedang kurang sehat / demam",
          sumber: SumberAbsensi.ADMIN,
        };
      }
      return {
        sesiId: sesi.id,
        anggotaId: anggota.id,
        email: idx % 2 === 0 ? `peserta${anggota.id}@wongkota.test` : null,
        status: StatusAbsensi.HADIR,
        alasan: null,
        sumber: idx % 2 === 0 ? SumberAbsensi.QR_MANDIRI : SumberAbsensi.ADMIN,
      };
    });

    await prisma.absensi.createMany({
      data: absensiData,
      skipDuplicates: true,
    });
  }
  }

  console.log(
    `Seeding selesai: 5 Desa, ${kelompokCounter} Kelompok, ${kelompokCounter + 6} Akun Admin${
      seedDemo ? ", dan data demo anggota & sesi A-Z" : " (tanpa data demo)"
    }.`
  );
}

main()
  .catch((err) => {
    console.error("Gagal melakukan seeding:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
