import { prisma } from "@/lib/prisma";
import { parseDaftarMateri } from "@/lib/format";
import {
  isAnggotaEligibleForSesi,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "@/lib/kategori-usia";
import { parseTargetPengurusJson } from "@/lib/kepengurusan";
import {
  PublicAbsenClient,
  type PublicDesaData,
  type PublicSesiData,
} from "@/components/PublicAbsenClient";
import type { TargetPesertaType, TingkatSesiType } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PublicAbsenPage(props: {
  params: Promise<{ kodeSesi: string }>;
}) {
  const { kodeSesi } = await props.params;
  const cleanCode = decodeURIComponent(kodeSesi).trim();

  const sesiRaw = await prisma.sesiPengajian.findUnique({
    where: { kodeSesi: cleanCode },
    include: {
      desa: { select: { id: true, nama: true } },
      kelompok: { select: { id: true, nama: true, desaId: true } },
      pesertaKhusus: { select: { anggotaId: true } },
    },
  });

  if (!sesiRaw) {
    return <PublicAbsenClient found={false} sesi={null} desas={[]} />;
  }

  const targetKategori = parseTargetKategoriJson(sesiRaw.targetKategoriJson);
  const targetPengurus = parseTargetPengurusJson(sesiRaw.targetPengurusJson);
  const targetAnggotaIds = sesiRaw.pesertaKhusus.map((p) => p.anggotaId);

  const sesi: PublicSesiData = {
    kodeSesi: sesiRaw.kodeSesi,
    judulAgenda: sesiRaw.judulAgenda,
    tingkat: sesiRaw.tingkat as TingkatSesiType,
    targetPeserta: (sesiRaw.targetPeserta as TargetPesertaType) || "UMUM",
    targetKategori,
    targetPengurus,
    targetAnggotaIds,
    desaId: sesiRaw.desaId,
    desaNama: sesiRaw.desa?.nama ?? null,
    kelompokId: sesiRaw.kelompokId,
    kelompokNama: sesiRaw.kelompok?.nama ?? null,
    tanggal: sesiRaw.tanggal.toISOString(),
    jamMulai: sesiRaw.jamMulai,
    jamSelesai: sesiRaw.jamSelesai,
    tempat: sesiRaw.tempat,
    daftarMateri: parseDaftarMateri(sesiRaw.daftarMateriJson),
    isAktif: sesiRaw.isAktif,
  };

  if (!sesi.isAktif) {
    return <PublicAbsenClient found={true} sesi={sesi} desas={[]} />;
  }

  const desaFilter = {
    ...(sesi.tingkat === "DESA" && sesi.desaId
      ? { id: sesi.desaId }
      : sesi.tingkat === "KELOMPOK" && sesi.desaId
        ? { id: sesi.desaId }
        : {}),
    ...(targetAnggotaIds.length > 0
      ? {
          kelompoks: {
            some: {
              anggotas: { some: { id: { in: targetAnggotaIds } } },
            },
          },
        }
      : {}),
  };

  const kelompokFilter = {
    ...(sesi.tingkat === "KELOMPOK" && sesi.kelompokId
      ? { id: sesi.kelompokId }
      : {}),
    ...(targetAnggotaIds.length > 0
      ? { anggotas: { some: { id: { in: targetAnggotaIds } } } }
      : {}),
  };

  const desasRaw = await prisma.desa.findMany({
    where: desaFilter,
    include: {
      kelompoks: {
        where: kelompokFilter,
        orderBy: { nama: "asc" },
        select: {
          id: true,
          nama: true,
          desaId: true,
        },
      },
    },
    orderBy: { nama: "asc" },
  });

  const initialKelompokId =
    sesi.kelompokId ?? desasRaw[0]?.kelompoks[0]?.id ?? null;

  const initialAnggotasRaw = initialKelompokId
    ? await prisma.anggota.findMany({
        where: {
          kelompokId: initialKelompokId,
          ...(targetAnggotaIds.length > 0
            ? { id: { in: targetAnggotaIds } }
            : sesi.targetPeserta !== "UMUM"
              ? { jenisKelamin: sesi.targetPeserta }
              : {}),
        },
        orderBy: { nama: "asc" },
        select: {
          id: true,
          nama: true,
          isBaru: true,
          jenisKelamin: true,
          tanggalLahir: true,
          statusMenikah: true,
          ...(targetPengurus.length > 0
            ? {
                kepengurusans: {
                  select: { tingkat: true },
                },
              }
            : {}),
        },
      })
    : [];

  const referenceYear = new Date().getFullYear();
  const initialAnggotas = initialAnggotasRaw
    .filter((a) => {
      const { kategoriUsia } = tentukanKategoriUsia({
        tanggalLahir: a.tanggalLahir,
        statusMenikah: a.statusMenikah,
        referenceYear,
      });
      return isAnggotaEligibleForSesi(
        {
          id: a.id,
          jenisKelamin: a.jenisKelamin,
          kategoriUsia,
          kepengurusans:
            "kepengurusans" in a && Array.isArray(a.kepengurusans)
              ? a.kepengurusans
              : undefined,
        },
        {
          targetPeserta: sesi.targetPeserta,
          targetKategori,
          targetPengurus,
          targetAnggotaIds,
        }
      );
    })
    .map((a) => ({
      id: a.id,
      nama: a.nama,
      isBaru: a.isBaru,
    }));

  const desas: PublicDesaData[] = desasRaw.map((d) => ({
    id: d.id,
    nama: d.nama,
    kelompoks: d.kelompoks.map((k) => ({
      id: k.id,
      nama: k.nama,
      desaId: k.desaId,
      anggotasLoaded: k.id === initialKelompokId,
      anggotas: k.id === initialKelompokId ? initialAnggotas : [],
    })),
  }));

  return <PublicAbsenClient found={true} sesi={sesi} desas={desas} />;
}
