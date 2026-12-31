import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  isAnggotaEligibleForSesi,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "@/lib/kategori-usia";
import { parseTargetPengurusJson } from "@/lib/kepengurusan";

export async function GET(
  req: Request,
  context: { params: Promise<{ kodeSesi: string }> }
) {
  try {
    const { kodeSesi } = await context.params;
    const cleanCode = decodeURIComponent(kodeSesi).trim();
    const { searchParams } = new URL(req.url);
    const kelompokId = Number(searchParams.get("kelompokId"));

    if (!Number.isInteger(kelompokId) || kelompokId <= 0) {
      return NextResponse.json(
        { error: "Parameter kelompokId tidak valid." },
        { status: 400 }
      );
    }

    const sesi = await prisma.sesiPengajian.findUnique({
      where: { kodeSesi: cleanCode },
      select: {
        id: true,
        tingkat: true,
        targetPeserta: true,
        targetKategoriJson: true,
        targetPengurusJson: true,
        desaId: true,
        kelompokId: true,
        isAktif: true,
        pesertaKhusus: { select: { anggotaId: true } },
      },
    });

    if (!sesi || !sesi.isAktif) {
      return NextResponse.json(
        { error: "Sesi absensi belum dibuka atau sudah ditutup." },
        { status: 403 }
      );
    }

    const kelompok = await prisma.kelompok.findUnique({
      where: { id: kelompokId },
      select: { id: true, desaId: true },
    });

    if (!kelompok) {
      return NextResponse.json(
        { error: "Kelompok tidak ditemukan." },
        { status: 404 }
      );
    }

    if (
      (sesi.tingkat === "KELOMPOK" && sesi.kelompokId !== kelompok.id) ||
      (sesi.tingkat === "DESA" && sesi.desaId !== kelompok.desaId)
    ) {
      return NextResponse.json(
        { error: "Kelompok tidak termasuk dalam sesi pengajian ini." },
        { status: 403 }
      );
    }

    const targetKategori = parseTargetKategoriJson(sesi.targetKategoriJson);
    const targetPengurus = parseTargetPengurusJson(sesi.targetPengurusJson);
    const targetAnggotaIds = sesi.pesertaKhusus.map((p) => p.anggotaId);

    const anggotasRaw = await prisma.anggota.findMany({
      where: {
        kelompokId: kelompok.id,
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
    });

    const referenceYear = new Date().getFullYear();
    const anggotas = anggotasRaw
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

    return NextResponse.json({
      kelompokId: kelompok.id,
      anggotas,
    });
  } catch (err) {
    console.error("Public kelompok anggota lookup error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar anggota kelompok." },
      { status: 500 }
    );
  }
}
