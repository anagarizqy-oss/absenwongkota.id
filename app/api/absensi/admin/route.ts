import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAdminMarkAttendance, getCurrentAdmin } from "@/lib/auth";
import {
  isAnggotaEligibleForSesi,
  parseTargetKategoriJson,
  tentukanKategoriUsia,
} from "@/lib/kategori-usia";
import type { StatusAbsensiType } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const sesiId = Number(body.sesiId);
    const anggotaId = Number(body.anggotaId);
    const status = String(body.status ?? "").toUpperCase();
    const alasan = body.alasan ? String(body.alasan).trim() : null;

    if (Number.isNaN(sesiId) || Number.isNaN(anggotaId)) {
      return NextResponse.json(
        { error: "Parameter sesi dan anggota tidak valid." },
        { status: 400 }
      );
    }

    if (!["HADIR", "IZIN", "SAKIT", "ALPA"].includes(status)) {
      return NextResponse.json(
        { error: "Status absensi harus HADIR, IZIN, SAKIT, atau ALPA." },
        { status: 400 }
      );
    }

    const [sesi, anggota] = await Promise.all([
      prisma.sesiPengajian.findUnique({ where: { id: sesiId } }),
      prisma.anggota.findUnique({
        where: { id: anggotaId },
        include: { kelompok: { select: { desaId: true } } },
      }),
    ]);

    if (!sesi || !anggota) {
      return NextResponse.json(
        { error: "Sesi atau anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!canAdminMarkAttendance(admin, sesi, anggota)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah absensi anggota ini." },
        { status: 403 }
      );
    }

    const { kategoriUsia } = tentukanKategoriUsia({
      tanggalLahir: anggota.tanggalLahir,
      statusMenikah: anggota.statusMenikah,
    });
    const targetKategori = parseTargetKategoriJson(sesi.targetKategoriJson);

    if (
      !isAnggotaEligibleForSesi(
        { jenisKelamin: anggota.jenisKelamin, kategoriUsia },
        { targetPeserta: sesi.targetPeserta, targetKategori }
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Anggota ini tidak termasuk dalam target peserta (gender / kategori usia) kegiatan ini.",
        },
        { status: 400 }
      );
    }

    if (status === "ALPA") {
      await prisma.absensi.deleteMany({
        where: { sesiId, anggotaId },
      });
      return NextResponse.json({ absensi: null });
    }

    const cleanAlasan =
      status === "IZIN" || status === "SAKIT"
        ? alasan || (status === "IZIN" ? "Izin (Input Admin)" : "Sakit (Input Admin)")
        : null;

    const existing = await prisma.absensi.findUnique({
      where: { sesiId_anggotaId: { sesiId, anggotaId } },
    });

    const saved = existing
      ? await prisma.absensi.update({
        where: { id: existing.id },
        data: {
          status: status as StatusAbsensiType,
          alasan: cleanAlasan,
          sumber: "ADMIN",
        },
      })
      : await prisma.absensi.create({
        data: {
          sesiId,
          anggotaId,
          email: null,
          status: status as StatusAbsensiType,
          alasan: cleanAlasan,
          sumber: "ADMIN",
        },
      });

    return NextResponse.json({
      absensi: {
        id: saved.id,
        status: saved.status,
        alasan: saved.alasan,
        email: saved.email,
        sumber: saved.sumber,
        createdAt: saved.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("Admin absensi error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan status presensi." },
      { status: 500 }
    );
  }
}
