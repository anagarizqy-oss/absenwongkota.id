import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import type { AdminSession, RoleAdminType } from "./types";

export const SESSION_COOKIE_NAME = "absen_wongkota_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 hari

export const MAX_LOGIN_DEVICES: Record<RoleAdminType, number> = {
  DAERAH: 6,
  DESA: 4,
  KELOMPOK: 2,
};

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "absen-wongkota-wonogiri-kota-secret-2026";
  return new TextEncoder().encode(secret);
}

export async function signAdminToken(
  payload: AdminSession,
  sessionTokenId: string
): Promise<string> {
  return new SignJWT({
    id: payload.id,
    username: payload.username,
    role: payload.role,
    desaId: payload.desaId,
    kelompokId: payload.kelompokId,
    sid: sessionTokenId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifyAdminToken(token: string): Promise<{
  id: number;
  username: string;
  role: RoleAdminType;
  sid: string | null;
} | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.id !== "number" || typeof payload.username !== "string") {
      return null;
    }
    return {
      id: payload.id,
      username: payload.username,
      role: payload.role as RoleAdminType,
      sid: typeof payload.sid === "string" ? payload.sid : null,
    };
  } catch {
    return null;
  }
}

export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifyAdminToken(token);
  if (!decoded || !decoded.sid) return null;

  const deviceSession = await prisma.adminDeviceSession.findUnique({
    where: { sessionTokenId: decoded.sid },
    include: {
      admin: {
        include: {
          desa: { select: { id: true, nama: true } },
          kelompok: { select: { id: true, nama: true } },
        },
      },
    },
  });

  if (
    !deviceSession ||
    deviceSession.adminId !== decoded.id ||
    deviceSession.expiresAt <= new Date()
  ) {
    return null;
  }

  const { admin } = deviceSession;

  return {
    id: admin.id,
    username: admin.username,
    namaLengkap: admin.namaLengkap,
    role: admin.role as RoleAdminType,
    desaId: admin.desaId,
    desaNama: admin.desa?.nama ?? null,
    kelompokId: admin.kelompokId,
    kelompokNama: admin.kelompok?.nama ?? null,
  };
}

export function canAdminOwnSesi(
  admin: AdminSession,
  sesi: {
    tingkat: string;
    desaId: number | null;
    kelompokId: number | null;
  }
): boolean {
  if (admin.role === "DAERAH") return sesi.tingkat === "DAERAH";
  if (admin.role === "DESA") {
    return sesi.tingkat === "DESA" && sesi.desaId === admin.desaId;
  }
  return sesi.tingkat === "KELOMPOK" && sesi.kelompokId === admin.kelompokId;
}

export function canAdminViewSesi(
  admin: AdminSession,
  sesi: {
    tingkat: string;
    desaId: number | null;
    kelompokId: number | null;
  }
): boolean {
  if (admin.role === "DAERAH") return true;
  if (admin.role === "DESA") {
    return (
      sesi.tingkat === "DAERAH" ||
      (sesi.tingkat === "DESA" && sesi.desaId === admin.desaId) ||
      (sesi.tingkat === "KELOMPOK" && sesi.desaId === admin.desaId)
    );
  }
  return (
    sesi.tingkat === "DAERAH" ||
    (sesi.tingkat === "DESA" && sesi.desaId === admin.desaId) ||
    (sesi.tingkat === "KELOMPOK" && sesi.kelompokId === admin.kelompokId)
  );
}

export function canAdminMarkAttendance(
  admin: AdminSession,
  sesi: {
    tingkat: string;
    desaId: number | null;
    kelompokId: number | null;
  },
  anggota: {
    kelompokId: number;
    kelompok: { desaId: number };
  }
): boolean {
  if (admin.role === "DAERAH") {
    return true;
  }
  if (admin.role === "DESA") {
    return (
      anggota.kelompok.desaId === admin.desaId &&
      canAdminViewSesi(admin, sesi)
    );
  }
  return (
    anggota.kelompokId === admin.kelompokId &&
    canAdminViewSesi(admin, sesi)
  );
}
