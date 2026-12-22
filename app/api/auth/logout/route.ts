import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, verifyAdminToken } from "@/lib/auth";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      const decoded = await verifyAdminToken(token);
      if (decoded?.sid) {
        await prisma.adminDeviceSession.deleteMany({
          where: { sessionTokenId: decoded.sid },
        });
      }
    }
  } catch {
    // Tetap bersihkan cookie meski terjadi kesalahan DB
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
