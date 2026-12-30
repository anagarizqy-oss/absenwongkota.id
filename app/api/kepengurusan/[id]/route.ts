import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";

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
    const kepengurusanId = Number(id);
    if (Number.isNaN(kepengurusanId)) {
      return NextResponse.json(
        { error: "ID kepengurusan tidak valid." },
        { status: 400 }
      );
    }

    const existing = await prisma.kepengurusan.findUnique({
      where: { id: kepengurusanId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Data kepengurusan tidak ditemukan." },
        { status: 404 }
      );
    }

    const allowed =
      existing.tingkat === admin.role &&
      (admin.role === "DAERAH" ||
        (admin.role === "DESA" && existing.desaId === admin.desaId) ||
        (admin.role === "KELOMPOK" && existing.kelompokId === admin.kelompokId));

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Anda hanya dapat menghapus status pengurus/kiayi pada tingkat wilayah Anda sendiri.",
        },
        { status: 403 }
      );
    }

    await prisma.kepengurusan.delete({ where: { id: kepengurusanId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/kepengurusan/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus status kepengurusan." },
      { status: 500 }
    );
  }
}
