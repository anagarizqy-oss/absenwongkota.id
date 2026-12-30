import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { PERAN_PENGURUS_META, TINGKAT_ORDER } from "@/lib/kepengurusan";
import type { PeranPengurusType, TingkatSesiType } from "@/lib/types";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const where =
      admin.role === "DAERAH"
        ? {}
        : admin.role === "DESA"
          ? {
              OR: [
                { tingkat: "DESA" as const, desaId: admin.desaId ?? -1 },
                {
                  tingkat: "KELOMPOK" as const,
                  anggota: { kelompok: { desaId: admin.desaId ?? -1 } },
                },
              ],
            }
          : {
              tingkat: "KELOMPOK" as const,
              kelompokId: admin.kelompokId ?? -1,
            };

    const records = await prisma.kepengurusan.findMany({
      where,
      include: {
        desa: { select: { id: true, nama: true } },
        kelompok: { select: { id: true, nama: true } },
        anggota: {
          select: {
            id: true,
            nama: true,
            jenisKelamin: true,
            noHp: true,
            tanggalLahir: true,
            statusMenikah: true,
            kelompokId: true,
            kelompok: {
              select: {
                id: true,
                nama: true,
                desa: { select: { id: true, nama: true } },
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: "asc" }],
    });

    const items = records
      .map((r) => ({
        id: r.id,
        anggotaId: r.anggotaId,
        anggotaNama: r.anggota.nama,
        jenisKelamin: r.anggota.jenisKelamin,
        noHp: r.anggota.noHp,
        anggotaKelompokId: r.anggota.kelompok.id,
        anggotaKelompokNama: r.anggota.kelompok.nama,
        anggotaDesaId: r.anggota.kelompok.desa.id,
        anggotaDesaNama: r.anggota.kelompok.desa.nama,
        tingkat: r.tingkat as TingkatSesiType,
        desaId: r.desaId,
        desaNama: r.desa?.nama ?? null,
        kelompokId: r.kelompokId,
        kelompokNama: r.kelompok?.nama ?? null,
        peran: r.peran as PeranPengurusType,
        jabatan: r.jabatan,
      }))
      .sort((a, b) => {
        const tCmp =
          TINGKAT_ORDER.indexOf(a.tingkat) - TINGKAT_ORDER.indexOf(b.tingkat);
        if (tCmp !== 0) return tCmp;
        const pCmp =
          PERAN_PENGURUS_META[a.peran].order -
          PERAN_PENGURUS_META[b.peran].order;
        if (pCmp !== 0) return pCmp;
        return a.anggotaNama.localeCompare(b.anggotaNama, "id", {
          sensitivity: "base",
        });
      });

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/kepengurusan error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar pengurus & kiayi." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const anggotaId = Number(body.anggotaId);
    const rawPeran = String(body.peran ?? "PENGURUS")
      .toUpperCase()
      .trim();
    const peran: PeranPengurusType =
      rawPeran === "KIAYI"
        ? "KIAYI"
        : rawPeran === "WAKIL_KIAYI"
          ? "WAKIL_KIAYI"
          : "PENGURUS";
    const jabatanRaw = String(body.jabatan ?? "")
      .replace(/\s+/g, " ")
      .trim();

    if (!Number.isInteger(anggotaId) || anggotaId <= 0) {
      return NextResponse.json(
        { error: "Pilih anggota terlebih dahulu." },
        { status: 400 }
      );
    }

    if (peran === "PENGURUS" && jabatanRaw.length < 2) {
      return NextResponse.json(
        { error: "Tuliskan bagian/jabatan pengurus (minimal 2 karakter)." },
        { status: 400 }
      );
    }

    const anggota = await prisma.anggota.findUnique({
      where: { id: anggotaId },
      include: { kelompok: { select: { id: true, desaId: true } } },
    });

    if (!anggota) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (admin.role === "DESA" && anggota.kelompok.desaId !== admin.desaId) {
      return NextResponse.json(
        { error: "Admin Desa hanya dapat menunjuk anggota di desanya sendiri." },
        { status: 403 }
      );
    }

    if (
      admin.role === "KELOMPOK" &&
      anggota.kelompokId !== admin.kelompokId
    ) {
      return NextResponse.json(
        {
          error:
            "Admin Kelompok hanya dapat menunjuk anggota di kelompoknya sendiri.",
        },
        { status: 403 }
      );
    }

    const tingkat = admin.role;
    const desaId = admin.role === "DAERAH" ? null : admin.desaId;
    const kelompokId = admin.role === "KELOMPOK" ? admin.kelompokId : null;
    const jabatan = peran === "PENGURUS" ? jabatanRaw.slice(0, 80) : null;

    const levelWhere =
      tingkat === "DAERAH"
        ? { tingkat: "DAERAH" as const }
        : tingkat === "DESA"
          ? { tingkat: "DESA" as const, desaId: desaId ?? -1 }
          : { tingkat: "KELOMPOK" as const, kelompokId: kelompokId ?? -1 };

    const saved = await prisma.$transaction(async (tx) => {
      if (peran === "KIAYI") {
        const existingKiayi = await tx.kepengurusan.findFirst({
          where: {
            ...levelWhere,
            peran: "KIAYI",
            anggotaId: { not: anggota.id },
          },
          include: { anggota: { select: { nama: true } } },
        });
        if (existingKiayi) {
          throw new Error(`KIAYI_FULL:${existingKiayi.anggota.nama}`);
        }
      }

      if (peran === "WAKIL_KIAYI") {
        const existingWakils = await tx.kepengurusan.findMany({
          where: {
            ...levelWhere,
            peran: "WAKIL_KIAYI",
            anggotaId: { not: anggota.id },
          },
          include: { anggota: { select: { nama: true } } },
        });
        if (existingWakils.length >= 2) {
          const names = existingWakils.map((w) => w.anggota.nama).join(", ");
          throw new Error(`WAKIL_FULL:${names}`);
        }
      }

      return tx.kepengurusan.upsert({
        where: {
          anggotaId_tingkat: {
            anggotaId: anggota.id,
            tingkat,
          },
        },
        update: {
          desaId,
          kelompokId,
          peran,
          jabatan,
        },
        create: {
          anggotaId: anggota.id,
          tingkat,
          desaId,
          kelompokId,
          peran,
          jabatan,
        },
        include: {
          desa: { select: { nama: true } },
          kelompok: { select: { nama: true } },
        },
      });
    });

    return NextResponse.json(
      {
        item: {
          id: saved.id,
          tingkat: saved.tingkat,
          desaId: saved.desaId,
          desaNama: saved.desa?.nama ?? null,
          kelompokId: saved.kelompokId,
          kelompokNama: saved.kelompok?.nama ?? null,
          peran: saved.peran,
          jabatan: saved.jabatan,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.startsWith("KIAYI_FULL:")) {
        const currentName = err.message.slice("KIAYI_FULL:".length);
        return NextResponse.json(
          {
            error: `Bapak Kiayi pada tingkat ini maksimal 1 orang (saat ini: ${currentName}). Hapus atau ubah terlebih dahulu.`,
          },
          { status: 409 }
        );
      }
      if (err.message.startsWith("WAKIL_FULL:")) {
        const currentNames = err.message.slice("WAKIL_FULL:".length);
        return NextResponse.json(
          {
            error: `Wakil Kiayi pada tingkat ini maksimal 2 orang (saat ini: ${currentNames}). Lepas salah satu terlebih dahulu.`,
          },
          { status: 409 }
        );
      }
    }
    console.error("POST /api/kepengurusan error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan penugasan pengurus / kiayi." },
      { status: 500 }
    );
  }
}
