import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  MAX_LOGIN_DEVICES,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  signAdminToken,
  verifyAdminToken,
} from "@/lib/auth";
import type { RoleAdminType } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    const expectedRole = body.role ? String(body.role) : null;

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan kata sandi wajib diisi." },
        { status: 400 }
      );
    }

    const admin = await prisma.admin.findUnique({
      where: { username },
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
      },
    });

    if (!admin) {
      return NextResponse.json(
        { error: "Username atau kata sandi tidak valid." },
        { status: 401 }
      );
    }

    if (expectedRole && admin.role !== expectedRole) {
      return NextResponse.json(
        {
          error: `Akun "${username}" terdaftar sebagai Admin ${admin.role}, bukan Admin ${expectedRole}.`,
        },
        { status: 403 }
      );
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) {
      return NextResponse.json(
        { error: "Username atau kata sandi tidak valid." },
        { status: 401 }
      );
    }

    const cookieStore = await cookies();
    const existingToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const existingDecoded = existingToken
      ? await verifyAdminToken(existingToken)
      : null;
    const sameDeviceSid =
      existingDecoded && existingDecoded.id === admin.id && existingDecoded.sid
        ? existingDecoded.sid
        : null;

    const role = admin.role as RoleAdminType;
    const maxDevices = MAX_LOGIN_DEVICES[role];
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    const sessionTokenId = crypto.randomUUID();

    try {
      await prisma.$transaction(async (tx) => {
        // Bersihkan sesi yang sudah kedaluwarsa (dan sesi lama dari browser yang sama jika login ulang)
        await tx.adminDeviceSession.deleteMany({
          where: {
            adminId: admin.id,
            OR: [
              { expiresAt: { lte: now } },
              ...(sameDeviceSid ? [{ sessionTokenId: sameDeviceSid }] : []),
            ],
          },
        });

        const activeCount = await tx.adminDeviceSession.count({
          where: {
            adminId: admin.id,
            expiresAt: { gt: now },
          },
        });

        if (activeCount >= maxDevices) {
          throw new Error("MAX_DEVICES_REACHED");
        }

        await tx.adminDeviceSession.create({
          data: {
            sessionTokenId,
            adminId: admin.id,
            expiresAt,
          },
        });
      });
    } catch (txErr) {
      if (txErr instanceof Error && txErr.message === "MAX_DEVICES_REACHED") {
        return NextResponse.json(
          {
            error:
              "Akses login ditolak. Akun ini telah mencapai batas maksimal perangkat yang sedang aktif.",
          },
          { status: 403 }
        );
      }
      throw txErr;
    }

    const sessionPayload = {
      id: admin.id,
      username: admin.username,
      namaLengkap: admin.namaLengkap,
      role,
      desaId: admin.desaId,
      desaNama: admin.desa?.nama ?? null,
      kelompokId: admin.kelompokId,
      kelompokNama: admin.kelompok?.nama ?? null,
    };

    const token = await signAdminToken(sessionPayload, sessionTokenId);
    const res = NextResponse.json({ admin: sessionPayload });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat masuk." },
      { status: 500 }
    );
  }
}
