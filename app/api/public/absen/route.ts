import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isValidEmail, normalizeEmail } from "@/lib/format";
import {
  isAnggotaEligibleForSesi,
  parseIsoDateToUtc,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "@/lib/kategori-usia";
import { parseTargetPengurusJson } from "@/lib/kepengurusan";
import type { StatusAbsensiType } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const kodeSesi = String(body.kodeSesi ?? "").trim();
    const email = normalizeEmail(String(body.email ?? ""));
    const status = String(body.status ?? "").toUpperCase();
    const alasan = body.alasan ? String(body.alasan).trim() : null;
    const isNamaBaru = Boolean(body.isNamaBaru);
    const namaBaru = String(body.namaBaru ?? "").replace(/\s+/g, " ").trim();
    const rawGenderBaru = String(body.jenisKelaminBaru ?? "LAKI_LAKI").toUpperCase();
    const jenisKelaminBaru =
      rawGenderBaru === "PEREMPUAN" ? "PEREMPUAN" : "LAKI_LAKI";
    const tanggalLahirBaru = body.tanggalLahirBaru
      ? parseIsoDateToUtc(String(body.tanggalLahirBaru))
      : null;
    const statusMenikahBaru = Boolean(body.statusMenikahBaru);
    const requestedAnggotaId = body.anggotaId ? Number(body.anggotaId) : null;
    const requestedKelompokId = body.kelompokId ? Number(body.kelompokId) : null;

    if (!kodeSesi) {
      return NextResponse.json(
        { error: "Kode sesi tidak valid." },
        { status: 400 }
      );
    }

    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Masukkan alamat email yang valid." },
        { status: 400 }
      );
    }

    if (!["HADIR", "IZIN", "SAKIT"].includes(status)) {
      return NextResponse.json(
        { error: "Pilih status kehadiran: HADIR, IZIN, atau SAKIT." },
        { status: 400 }
      );
    }

    if ((status === "IZIN" || status === "SAKIT") && !alasan) {
      return NextResponse.json(
        { error: `Alasan wajib diisi apabila memilih status ${status}.` },
        { status: 400 }
      );
    }

    const sesi = await prisma.sesiPengajian.findUnique({
      where: { kodeSesi },
      include: {
        pesertaKhusus: { select: { anggotaId: true } },
      },
    });

    if (!sesi || !sesi.isAktif) {
      return NextResponse.json(
        { error: "Sesi absensi belum dibuka atau sudah ditutup." },
        { status: 403 }
      );
    }

    const existingByEmail = await prisma.absensi.findUnique({
      where: { sesiId_email: { sesiId: sesi.id, email } },
    });

    if (existingByEmail) {
      return NextResponse.json(
        {
          error:
            "Email ini sudah digunakan untuk melakukan presensi pada sesi ini (1 Email = 1 Absen).",
        },
        { status: 409 }
      );
    }

    const targetKelompokId =
      sesi.tingkat === "KELOMPOK" ? sesi.kelompokId : requestedKelompokId;

    if (!targetKelompokId || Number.isNaN(targetKelompokId)) {
      return NextResponse.json(
        { error: "Kelompok wajib dipilih." },
        { status: 400 }
      );
    }

    const kelompok = await prisma.kelompok.findUnique({
      where: { id: targetKelompokId },
      include: { desa: true },
    });

    if (!kelompok) {
      return NextResponse.json(
        { error: "Kelompok tidak ditemukan." },
        { status: 404 }
      );
    }

    if (sesi.tingkat === "DESA" && kelompok.desaId !== sesi.desaId) {
      return NextResponse.json(
        { error: "Kelompok yang dipilih tidak termasuk dalam Desa sesi ini." },
        { status: 400 }
      );
    }

    if (sesi.tingkat === "KELOMPOK" && kelompok.id !== sesi.kelompokId) {
      return NextResponse.json(
        { error: "Kelompok tidak sesuai dengan sesi ini." },
        { status: 400 }
      );
    }

    const targetPengurus = parseTargetPengurusJson(sesi.targetPengurusJson);
    const targetAnggotaIds = sesi.pesertaKhusus.map((p) => p.anggotaId);

    if (
      isNamaBaru &&
      (targetPengurus.length > 0 || targetAnggotaIds.length > 0)
    ) {
      return NextResponse.json(
        {
          error:
            targetAnggotaIds.length > 0
              ? "Sesi ini khusus untuk peserta yang dipilih oleh admin."
              : "Sesi pengajian khusus pengurus hanya dapat diisi oleh anggota yang sudah ditandai sebagai Pengurus / Kiayi / Wakil Kiayi oleh admin.",
        },
        { status: 403 }
      );
    }

    if (isNamaBaru && !namaBaru) {
      return NextResponse.json(
        { error: "Tuliskan nama lengkap Anda." },
        { status: 400 }
      );
    }

    if (!isNamaBaru && (!requestedAnggotaId || Number.isNaN(requestedAnggotaId))) {
      return NextResponse.json(
        { error: "Pilih nama anggota atau pilih '+ Nama saya belum terdaftar'." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      let finalAnggotaId = requestedAnggotaId;
      let finalAnggotaNama = "";

      if (isNamaBaru) {
        const finalGender =
          sesi.targetPeserta !== "UMUM"
            ? sesi.targetPeserta
            : jenisKelaminBaru;
        const targetKategori = parseTargetKategoriJson(sesi.targetKategoriJson);
        const autoMarried =
          targetKategori.length === 1 && targetKategori[0] === "NIKAH"
            ? true
            : statusMenikahBaru;
        const createdAnggota = await tx.anggota.create({
          data: {
            nama: namaBaru,
            jenisKelamin: finalGender,
            tanggalLahir: tanggalLahirBaru,
            statusMenikah: autoMarried,
            kelompokId: kelompok.id,
            isBaru: true,
          },
        });
        finalAnggotaId = createdAnggota.id;
        finalAnggotaNama = createdAnggota.nama;
      } else {
        const anggota = await tx.anggota.findUnique({
          where: { id: finalAnggotaId as number },
          include: {
            kepengurusans: { select: { tingkat: true } },
          },
        });
        if (!anggota || anggota.kelompokId !== kelompok.id) {
          throw new Error("ANGGOTA_NOT_FOUND");
        }
        const targetKategori = parseTargetKategoriJson(sesi.targetKategoriJson);
        const { kategoriUsia } = tentukanKategoriUsia({
          tanggalLahir: anggota.tanggalLahir,
          statusMenikah: anggota.statusMenikah,
        });
        if (
          !isAnggotaEligibleForSesi(
            {
              id: anggota.id,
              jenisKelamin: anggota.jenisKelamin,
              kategoriUsia,
              kepengurusans: anggota.kepengurusans,
            },
            {
              targetPeserta: sesi.targetPeserta,
              targetKategori,
              targetPengurus,
              targetAnggotaIds,
            }
          )
        ) {
          throw new Error("GENDER_MISMATCH");
        }
        finalAnggotaNama = anggota.nama;

        const existingByAnggota = await tx.absensi.findUnique({
          where: {
            sesiId_anggotaId: {
              sesiId: sesi.id,
              anggotaId: anggota.id,
            },
          },
        });
        if (existingByAnggota) {
          throw new Error("DUPLICATE_ANGGOTA");
        }
      }

      const absensi = await tx.absensi.create({
        data: {
          sesiId: sesi.id,
          anggotaId: finalAnggotaId as number,
          email,
          status: status as StatusAbsensiType,
          alasan: status === "HADIR" ? null : alasan,
          sumber: "QR_MANDIRI",
        },
      });

      return {
        absensi,
        anggotaNama: finalAnggotaNama,
        kelompokNama: kelompok.nama,
        desaNama: kelompok.desa.nama,
      };
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Presensi berhasil dicatat. Jazakumullahu khairan.",
        data: {
          nama: result.anggotaNama,
          kelompok: result.kelompokNama,
          desa: result.desaNama,
          email: result.absensi.email,
          status: result.absensi.status,
          alasan: result.absensi.alasan,
          waktu: result.absensi.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "ANGGOTA_NOT_FOUND") {
        return NextResponse.json(
          { error: "Anggota tidak ditemukan pada kelompok terpilih." },
          { status: 404 }
        );
      }
      if (err.message === "GENDER_MISMATCH") {
        return NextResponse.json(
          { error: "Kegiatan ini khusus untuk kategori peserta yang berbeda." },
          { status: 400 }
        );
      }
      if (err.message === "DUPLICATE_ANGGOTA") {
        return NextResponse.json(
          { error: "Nama anggota ini sudah tercatat presensinya pada sesi ini." },
          { status: 409 }
        );
      }
    }

    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "Email atau nama anggota ini sudah tercatat presensinya pada sesi ini.",
        },
        { status: 409 }
      );
    }

    console.error("Public absen error:", err);
    return NextResponse.json(
      { error: "Gagal mencatat presensi. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
