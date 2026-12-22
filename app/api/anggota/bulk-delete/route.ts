import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const mode = String(body.mode ?? "ids");

    if (mode === "clear_kelompok") {
      let targetKelompokId: number | null = null;

      if (admin.role === "KELOMPOK") {
        targetKelompokId = admin.kelompokId ?? null;
      } else {
        const parsed = Number(body.kelompokId);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          return NextResponse.json(
            {
              error:
                "Pilih satu kelompok terlebih dahulu sebelum mengosongkan data.",
            },
            { status: 400 }
          );
        }
        const kelompok = await prisma.kelompok.findUnique({
          where: { id: parsed },
          select: { id: true, desaId: true },
        });
        if (!kelompok) {
          return NextResponse.json(
            { error: "Kelompok tidak ditemukan." },
            { status: 404 }
          );
        }
        if (admin.role === "DESA" && kelompok.desaId !== admin.desaId) {
          return NextResponse.json(
            { error: "Kelompok di luar cakupan desa Anda." },
            { status: 403 }
          );
        }
        targetKelompokId = kelompok.id;
      }

      if (!targetKelompokId) {
        return NextResponse.json(
          { error: "Kelompok admin tidak valid." },
          { status: 400 }
        );
      }

      const result = await prisma.anggota.deleteMany({
        where: { kelompokId: targetKelompokId },
      });

      return NextResponse.json({
        ok: true,
        deletedCount: result.count,
      });
    }

    const rawIds: unknown[] = Array.isArray(body.ids) ? body.ids : [];
    const cleanIds = Array.from(
      new Set(
        rawIds
          .map((item) => Number(item))
          .filter((num) => Number.isInteger(num) && num > 0)
      )
    );

    if (cleanIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 anggota untuk dihapus." },
        { status: 400 }
      );
    }

    const where =
      admin.role === "DAERAH"
        ? { id: { in: cleanIds } }
        : admin.role === "DESA"
          ? {
              id: { in: cleanIds },
              kelompok: { desaId: admin.desaId ?? -1 },
            }
          : {
              id: { in: cleanIds },
              kelompokId: admin.kelompokId ?? -1,
            };

    const result = await prisma.anggota.deleteMany({ where });

    return NextResponse.json({
      ok: true,
      deletedCount: result.count,
    });
  } catch (err) {
    console.error("Bulk delete anggota error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus data anggota secara massal." },
      { status: 500 }
    );
  }
}
