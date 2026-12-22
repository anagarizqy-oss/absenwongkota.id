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

    if (admin.role !== "DAERAH" && admin.role !== "DESA") {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mereset sesi login admin." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const targetId = Number(id);
    if (Number.isNaN(targetId)) {
      return NextResponse.json({ error: "ID admin tidak valid." }, { status: 400 });
    }

    const target = await prisma.admin.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        username: true,
        namaLengkap: true,
        role: true,
        desaId: true,
      },
    });

    if (!target) {
      return NextResponse.json(
        { error: "Akun admin tidak ditemukan." },
        { status: 404 }
      );
    }

    if (admin.role === "DAERAH") {
      if (target.role !== "DESA" && target.role !== "KELOMPOK") {
        return NextResponse.json(
          { error: "Tidak dapat mereset sesi akun Daerah dari menu ini." },
          { status: 403 }
        );
      }
    } else if (admin.role === "DESA") {
      if (target.role !== "KELOMPOK" || target.desaId !== admin.desaId) {
        return NextResponse.json(
          {
            error:
              "Admin Desa hanya dapat mereset sesi akun Admin Kelompok di desanya sendiri.",
          },
          { status: 403 }
        );
      }
    }

    const result = await prisma.adminDeviceSession.deleteMany({
      where: { adminId: target.id },
    });

    return NextResponse.json({
      ok: true,
      clearedCount: result.count,
      username: target.username,
    });
  } catch (err) {
    console.error("Reset admin sessions error:", err);
    return NextResponse.json(
      { error: "Gagal mereset sesi login akun admin." },
      { status: 500 }
    );
  }
}
