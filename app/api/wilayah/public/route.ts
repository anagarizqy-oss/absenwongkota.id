import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/format";

export async function GET() {
  try {
    const desas = await prisma.desa.findMany({
      include: {
        admins: {
          where: { role: "DESA" },
          select: { username: true },
          take: 1,
        },
        kelompoks: {
          orderBy: { nama: "asc" },
          include: {
            admins: {
              where: { role: "KELOMPOK" },
              select: { username: true },
              take: 1,
            },
          },
        },
      },
      orderBy: { nama: "asc" },
    });

    const data = desas.map((d) => ({
      id: d.id,
      nama: d.nama,
      kode: d.kode,
      adminUsername: d.admins[0]?.username ?? `admin_${slugify(d.nama)}`,
      kelompoks: d.kelompoks.map((k) => ({
        id: k.id,
        nama: k.nama,
        desaId: k.desaId,
        adminUsername: k.admins[0]?.username ?? `admin_${slugify(k.nama)}`,
      })),
    }));

    return NextResponse.json({ desas: data });
  } catch (err) {
    console.error("Error fetching public wilayah:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar wilayah." },
      { status: 500 }
    );
  }
}
