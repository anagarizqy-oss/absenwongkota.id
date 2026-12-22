import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { encryptPassword } from "@/lib/password-vault";
import type { RoleAdminType } from "@/lib/types";

export async function PATCH(req: Request) {
  try {
    const sessionAdmin = await getCurrentAdmin();
    if (!sessionAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const namaLengkap = String(body.namaLengkap ?? sessionAdmin.namaLengkap)
      .replace(/\s+/g, " ")
      .trim();
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");

    if (namaLengkap.length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap minimal 2 karakter." },
        { status: 400 }
      );
    }

    const adminRecord = await prisma.admin.findUnique({
      where: { id: sessionAdmin.id },
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
      },
    });

    if (!adminRecord) {
      return NextResponse.json(
        { error: "Akun admin tidak ditemukan." },
        { status: 404 }
      );
    }

    const wantsPasswordChange =
      Boolean(currentPassword) || Boolean(newPassword) || Boolean(confirmPassword);

    let nextPasswordHash: string | undefined;
    let nextPasswordEncrypted: string | undefined;

    if (wantsPasswordChange) {
      if (!currentPassword || !newPassword || !confirmPassword) {
        return NextResponse.json(
          {
            error:
              "Untuk mengubah kata sandi, isi kata sandi saat ini, kata sandi baru, dan konfirmasi kata sandi.",
          },
          { status: 400 }
        );
      }

      const validCurrent = await bcrypt.compare(
        currentPassword,
        adminRecord.passwordHash
      );
      if (!validCurrent) {
        return NextResponse.json(
          { error: "Kata sandi saat ini tidak sesuai." },
          { status: 400 }
        );
      }

      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Kata sandi baru minimal 6 karakter." },
          { status: 400 }
        );
      }

      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: "Konfirmasi kata sandi baru tidak cocok." },
          { status: 400 }
        );
      }

      nextPasswordHash = await bcrypt.hash(newPassword, 10);
      nextPasswordEncrypted = encryptPassword(newPassword);
    }

    const updated = await prisma.admin.update({
      where: { id: adminRecord.id },
      data: {
        namaLengkap,
        ...(nextPasswordHash
          ? {
              passwordHash: nextPasswordHash,
              passwordEncrypted: nextPasswordEncrypted,
            }
          : {}),
      },
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
      },
    });

    return NextResponse.json({
      admin: {
        id: updated.id,
        username: updated.username,
        namaLengkap: updated.namaLengkap,
        role: updated.role as RoleAdminType,
        desaId: updated.desaId,
        desaNama: updated.desa?.nama ?? null,
        kelompokId: updated.kelompokId,
        kelompokNama: updated.kelompok?.nama ?? null,
      },
      passwordChanged: wantsPasswordChange,
      message: wantsPasswordChange
        ? "Profil dan kata sandi berhasil diperbarui."
        : "Profil admin berhasil diperbarui.",
    });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui profil admin." },
      { status: 500 }
    );
  }
}
