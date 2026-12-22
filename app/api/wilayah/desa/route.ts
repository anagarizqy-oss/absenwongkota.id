import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { encryptPassword } from "@/lib/password-vault";

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (admin.role !== "DAERAH") {
      return NextResponse.json(
        { error: "Hanya Admin Daerah yang dapat menambahkan Desa." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const nama = String(body.nama ?? "").trim();
    const rawKode = String(body.kode ?? "").trim().toUpperCase();

    if (!nama) {
      return NextResponse.json(
        { error: "Nama desa wajib diisi." },
        { status: 400 }
      );
    }

    const kode =
      rawKode ||
      nama
        .replace(/[^a-zA-Z]/g, "")
        .slice(0, 3)
        .toUpperCase() ||
      "DSA";

    const existing = await prisma.desa.findFirst({
      where: { OR: [{ nama }, { kode }] },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Nama atau kode desa sudah terdaftar." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash("admin313354", 10);
    const passwordEncrypted = encryptPassword("admin313354");
    const username = `admin_${slugify(nama)}`;

    const created = await prisma.$transaction(async (tx) => {
      const desa = await tx.desa.create({
        data: { nama, kode },
      });

      const existingAdmin = await tx.admin.findUnique({ where: { username } });
      if (!existingAdmin) {
        await tx.admin.create({
          data: {
            username,
            passwordHash,
            passwordEncrypted,
            namaLengkap: `Admin Desa ${nama}`,
            role: "DESA",
            desaId: desa.id,
          },
        });
      }

      return desa;
    });

    return NextResponse.json({ desa: created, adminUsername: username }, { status: 201 });
  } catch (err) {
    console.error("Create desa error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan desa." },
      { status: 500 }
    );
  }
}
