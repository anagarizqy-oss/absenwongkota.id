import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const admin = await getCurrentAdmin();
  if (admin) {
    redirect("/");
  }

  const desasRaw = await prisma.desa.findMany({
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

  const desas = desasRaw.map((d) => ({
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

  return <LoginClient desas={desas} />;
}
