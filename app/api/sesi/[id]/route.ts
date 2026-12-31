import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAdminOwnSesi, getCurrentAdmin } from "@/lib/auth";
import { parseTargetKategoriJson } from "@/lib/kategori-usia";
import {
  getAllowedTargetPengurusOptions,
  parseTargetPengurusJson,
} from "@/lib/kepengurusan";
import { serializeSesi, validateScopedAnggotaIds } from "@/lib/dashboard-data";
import type { MateriItem } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const sesiId = Number(id);
    if (Number.isNaN(sesiId)) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }

    const existing = await prisma.sesiPengajian.findUnique({
      where: { id: sesiId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Sesi pengajian tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!canAdminOwnSesi(admin, existing)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah sesi ini." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const judulAgenda = String(body.judulAgenda ?? "").trim();
    const tanggalStr = String(body.tanggal ?? "").trim();
    const jamMulai = String(body.jamMulai ?? "").trim();
    const jamSelesai = String(body.jamSelesai ?? "").trim();
    const tempat = String(body.tempat ?? "").trim();
    const rawTarget = String(body.targetPeserta ?? existing.targetPeserta).toUpperCase();
    const targetPeserta =
      rawTarget === "LAKI_LAKI" || rawTarget === "PEREMPUAN"
        ? rawTarget
        : "UMUM";
    const targetKategori = parseTargetKategoriJson(body.targetKategori);
    const allowedPengurusSet = new Set(
      getAllowedTargetPengurusOptions(admin.role).map((o) => o.id)
    );
    const targetPengurus =
      body.targetPengurus !== undefined
        ? parseTargetPengurusJson(body.targetPengurus).filter((t) =>
            allowedPengurusSet.has(t)
          )
        : parseTargetPengurusJson(existing.targetPengurusJson);
    const isAktif =
      body.isAktif !== undefined ? Boolean(body.isAktif) : existing.isAktif;
    const hasAnggotaIdsField = body.targetAnggotaIds !== undefined;
    let targetAnggotaIds: number[] = [];
    if (hasAnggotaIdsField) {
      const validated = await validateScopedAnggotaIds(
        admin,
        body.targetAnggotaIds
      );
      if (validated.error) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      targetAnggotaIds = validated.ids;
    }

    const rawMateri = Array.isArray(body.daftarMateri) ? body.daftarMateri : [];
    const daftarMateri: MateriItem[] = rawMateri
      .map((item: Record<string, unknown>) => ({
        materi: String(item?.materi ?? "").trim(),
        pemateri: String(item?.pemateri ?? "").trim(),
      }))
      .filter((item: MateriItem) => item.materi && item.pemateri);

    if (!judulAgenda || !tanggalStr || !jamMulai || !jamSelesai || !tempat) {
      return NextResponse.json(
        {
          error:
            "Judul agenda, tanggal, jam mulai/selesai, dan tempat wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (daftarMateri.length === 0) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 pasangan Materi & Pemateri." },
        { status: 400 }
      );
    }

    const [year, month, day] = tanggalStr.split("-").map(Number);
    const tanggal =
      year && month && day
        ? new Date(Date.UTC(year, month - 1, day))
        : new Date(tanggalStr);

    if (Number.isNaN(tanggal.getTime())) {
      return NextResponse.json(
        { error: "Format tanggal tidak valid." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (hasAnggotaIdsField) {
        await tx.sesiPesertaKhusus.deleteMany({ where: { sesiId } });
        if (targetAnggotaIds.length > 0) {
          await tx.sesiPesertaKhusus.createMany({
            data: targetAnggotaIds.map((anggotaId) => ({ sesiId, anggotaId })),
          });
        }
      }

      return tx.sesiPengajian.update({
        where: { id: sesiId },
        data: {
          judulAgenda,
          tanggal,
          jamMulai,
          jamSelesai,
          tempat,
          targetPeserta,
          targetKategoriJson:
            targetKategori.length > 0
              ? (targetKategori as unknown as object)
              : Prisma.DbNull,
          targetPengurusJson:
            targetPengurus.length > 0
              ? (targetPengurus as unknown as object)
              : Prisma.DbNull,
          daftarMateriJson: daftarMateri as unknown as object,
          isAktif,
        },
        include: {
          desa: { select: { nama: true } },
          kelompok: { select: { nama: true } },
          pesertaKhusus: { select: { anggotaId: true } },
        },
      });
    });

    return NextResponse.json({ sesi: serializeSesi(updated) });
  } catch (err) {
    console.error("Update sesi error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui sesi pengajian." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const sesiId = Number(id);
    if (Number.isNaN(sesiId)) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }

    const existing = await prisma.sesiPengajian.findUnique({
      where: { id: sesiId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Sesi pengajian tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!canAdminOwnSesi(admin, existing)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus sesi ini." },
        { status: 403 }
      );
    }

    await prisma.sesiPengajian.delete({ where: { id: sesiId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete sesi error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus sesi pengajian." },
      { status: 500 }
    );
  }
}
