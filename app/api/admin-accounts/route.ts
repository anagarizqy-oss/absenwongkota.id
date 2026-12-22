import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { decryptPassword } from "@/lib/password-vault";
import type { ManagedAdminAccount, RoleAdminType } from "@/lib/types";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (admin.role !== "DAERAH" && admin.role !== "DESA") {
      return NextResponse.json(
        { error: "Fitur ini khusus untuk Admin Daerah dan Admin Desa." },
        { status: 403 }
      );
    }

    const whereClause =
      admin.role === "DAERAH"
        ? { role: { in: ["DESA" as const, "KELOMPOK" as const] } }
        : {
            role: "KELOMPOK" as const,
            desaId: admin.desaId ?? -1,
          };

    const records = await prisma.admin.findMany({
      where: whereClause,
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
      },
      orderBy: [{ role: "asc" }, { username: "asc" }],
    });

    const accounts: ManagedAdminAccount[] = records
      .map((r) => ({
        id: r.id,
        username: r.username,
        namaLengkap: r.namaLengkap,
        role: r.role as RoleAdminType,
        desaId: r.desaId,
        desaNama: r.desa?.nama ?? null,
        kelompokId: r.kelompokId,
        kelompokNama: r.kelompok?.nama ?? null,
        passwordPlain: decryptPassword(r.passwordEncrypted),
      }))
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === "DESA" ? -1 : 1;
        const desaCmp = (a.desaNama ?? "").localeCompare(b.desaNama ?? "", "id");
        if (desaCmp !== 0) return desaCmp;
        return (a.kelompokNama ?? "").localeCompare(b.kelompokNama ?? "", "id");
      });

    return NextResponse.json({ accounts });
  } catch (err) {
    console.error("GET /api/admin-accounts error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar akun admin." },
      { status: 500 }
    );
  }
}
