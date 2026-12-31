import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseDaftarMateri } from "@/lib/format";
import {
  isAnggotaEligibleForSesi,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "@/lib/kategori-usia";
import { parseTargetPengurusJson } from "@/lib/kepengurusan";

export async function GET(
  _req: Request,
  context: { params: Promise<{ kodeSesi: string }> }
) {
  try {
    const { kodeSesi } = await context.params;
    const cleanCode = decodeURIComponent(kodeSesi).trim();

    const sesi = await prisma.sesiPengajian.findUnique({
      where: { kodeSesi: cleanCode },
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true, desaId: true } },
        pesertaKhusus: { select: { anggotaId: true } },
      },
    });

    if (!sesi) {
      return NextResponse.json(
        { found: false, isAktif: false, sesi: null },
        { status: 404 }
      );
    }

    const targetKategori = parseTargetKategoriJson(sesi.targetKategoriJson);
    const targetPengurus = parseTargetPengurusJson(sesi.targetPengurusJson);
    const targetAnggotaIds = sesi.pesertaKhusus.map((p) => p.anggotaId);

    if (!sesi.isAktif) {
      return NextResponse.json({
        found: true,
        isAktif: false,
        sesi: {
          kodeSesi: sesi.kodeSesi,
          judulAgenda: sesi.judulAgenda,
          tingkat: sesi.tingkat,
          targetPeserta: sesi.targetPeserta,
          targetKategori,
          targetPengurus,
          targetAnggotaIds,
          tanggal: sesi.tanggal.toISOString(),
          jamMulai: sesi.jamMulai,
          jamSelesai: sesi.jamSelesai,
          tempat: sesi.tempat,
          daftarMateri: parseDaftarMateri(sesi.daftarMateriJson),
        },
      });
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

    const desas = desasRaw.map((d) => ({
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

    return NextResponse.json({
      found: true,
      isAktif: true,
      sesi: {
        id: sesi.id,
        kodeSesi: sesi.kodeSesi,
        judulAgenda: sesi.judulAgenda,
        tingkat: sesi.tingkat,
        targetPeserta: sesi.targetPeserta,
        targetKategori,
        targetPengurus,
        targetAnggotaIds,
        desaId: sesi.desaId,
        desaNama: sesi.desa?.nama ?? null,
        kelompokId: sesi.kelompokId,
        kelompokNama: sesi.kelompok?.nama ?? null,
        tanggal: sesi.tanggal.toISOString(),
        jamMulai: sesi.jamMulai,
        jamSelesai: sesi.jamSelesai,
        tempat: sesi.tempat,
        daftarMateri: parseDaftarMateri(sesi.daftarMateriJson),
      },
      desas,
    });
  } catch (err) {
    console.error("Public sesi lookup error:", err);
    return NextResponse.json(
      { error: "Gagal memuat informasi sesi presensi." },
      { status: 500 }
    );
  }
}
