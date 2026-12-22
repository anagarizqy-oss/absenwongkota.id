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
    if (admin.role !== "DAERAH" && admin.role !== "DESA") {
      return NextResponse.json(
        { error: "Hanya Admin Daerah atau Admin Desa yang dapat menambahkan Kelompok." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const nama = String(body.nama ?? "").trim();
    const requestedDesaId = Number(body.desaId);
    const desaId =
      admin.role === "DESA" ? (admin.desaId as number) : requestedDesaId;

    if (!nama || !desaId || Number.isNaN(desaId)) {
      return NextResponse.json(
        { error: "Nama kelompok dan desa wajib diisi." },
        { status: 400 }
      );
    }

    const desa = await prisma.desa.findUnique({ where: { id: desaId } });
    if (!desa) {
      return NextResponse.json(
        { error: "Desa tidak ditemukan." },
        { status: 404 }
      );
    }

    const duplicate = await prisma.kelompok.findUnique({
      where: { desaId_nama: { desaId, nama } },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Kelompok "${nama}" sudah terdaftar di Desa ${desa.nama}.` },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash("admin313354", 10);
    const passwordEncrypted = encryptPassword("admin313354");
    let username = `admin_${slugify(nama)}`;
    const existingAdmin = await prisma.admin.findUnique({ where: { username } });
    if (existingAdmin) {
      username = `admin_${slugify(desa.nama)}_${slugify(nama)}`;
    }

    const created = await prisma.$transaction(async (tx) => {
      const kelompok = await tx.kelompok.create({
        data: { nama, desaId },
      });

      const clash = await tx.admin.findUnique({ where: { username } });
      if (!clash) {
        await tx.admin.create({
          data: {
            username,
            passwordHash,
            passwordEncrypted,
            namaLengkap: `Admin Kelompok ${nama}`,
            role: "KELOMPOK",
            desaId,
            kelompokId: kelompok.id,
          },
        });
      }

      return kelompok;
    });

    return NextResponse.json(
      { kelompok: created, adminUsername: username },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create kelompok error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan kelompok." },
      { status: 500 }
    );
  }
}
