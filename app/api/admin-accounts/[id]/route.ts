import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { decryptPassword, encryptPassword } from "@/lib/password-vault";
import type { RoleAdminType } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (admin.role !== "DAERAH" && admin.role !== "DESA") {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengelola akun admin." },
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
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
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
          { error: "Gunakan menu Profil & Sandi untuk mengubah akun Daerah." },
          { status: 403 }
        );
      }
    } else if (admin.role === "DESA") {
      if (target.role !== "KELOMPOK" || target.desaId !== admin.desaId) {
        return NextResponse.json(
          {
            error:
              "Admin Desa hanya dapat mengatur akun Admin Kelompok di desanya sendiri.",
          },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const namaLengkap =
      body.namaLengkap !== undefined
        ? String(body.namaLengkap).replace(/\s+/g, " ").trim()
        : target.namaLengkap;
    const newPassword =
      body.newPassword !== undefined ? String(body.newPassword) : "";

    if (namaLengkap.length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap minimal 2 karakter." },
        { status: 400 }
      );
    }

    if (body.newPassword !== undefined && newPassword.length > 0 && newPassword.length < 6) {
      return NextResponse.json(
        { error: "Kata sandi baru minimal 6 karakter." },
        { status: 400 }
      );
    }

    const updateData: {
      namaLengkap: string;
      passwordHash?: string;
      passwordEncrypted?: string;
    } = { namaLengkap };

    if (newPassword.length >= 6) {
      updateData.passwordHash = await bcrypt.hash(newPassword, 10);
      updateData.passwordEncrypted = encryptPassword(newPassword);
    }

    const updated = await prisma.admin.update({
      where: { id: target.id },
      data: updateData,
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
      },
    });

    return NextResponse.json({
      account: {
        id: updated.id,
        username: updated.username,
        namaLengkap: updated.namaLengkap,
        role: updated.role as RoleAdminType,
        desaId: updated.desaId,
        desaNama: updated.desa?.nama ?? null,
        kelompokId: updated.kelompokId,
        kelompokNama: updated.kelompok?.nama ?? null,
        passwordPlain: decryptPassword(updated.passwordEncrypted),
      },
      message: newPassword
        ? `Kata sandi untuk ${updated.username} berhasil diperbarui.`
        : `Profil untuk ${updated.username} berhasil diperbarui.`,
    });
  } catch (err) {
    console.error("PATCH /api/admin-accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui akun admin." },
      { status: 500 }
    );
  }
}
