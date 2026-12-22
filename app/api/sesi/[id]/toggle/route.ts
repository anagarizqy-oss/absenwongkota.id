import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAdminOwnSesi, getCurrentAdmin } from "@/lib/auth";
import { serializeSesi } from "@/lib/dashboard-data";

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
      include: {
        desa: { select: { nama: true } },
        kelompok: { select: { nama: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Sesi pengajian tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!canAdminOwnSesi(admin, existing)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin membuka/menutup sesi ini." },
        { status: 403 }
      );
    }

    let targetStatus = !existing.isAktif;
    try {
      const body = await req.json();
      if (typeof body?.isAktif === "boolean") {
        targetStatus = body.isAktif;
      }
    } catch {
      // toggle default
    }

    const updated = await prisma.sesiPengajian.update({
      where: { id: sesiId },
      data: { isAktif: targetStatus },
      include: {
        desa: { select: { nama: true } },
        kelompok: { select: { nama: true } },
      },
    });

    return NextResponse.json({ sesi: serializeSesi(updated) });
  } catch (err) {
    console.error("Toggle sesi error:", err);
    return NextResponse.json(
      { error: "Gagal mengubah status sesi." },
      { status: 500 }
    );
  }
}
