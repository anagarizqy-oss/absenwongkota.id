import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { generateKodeSesi } from "@/lib/format";
import { parseTargetKategoriJson } from "@/lib/kategori-usia";
import {
  getAllowedTargetPengurusOptions,
  parseTargetPengurusJson,
} from "@/lib/kepengurusan";
import { serializeSesi, validateScopedAnggotaIds } from "@/lib/dashboard-data";
import type { MateriItem } from "@/lib/types";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sesis = await prisma.sesiPengajian.findMany({
      where:
        admin.role === "DAERAH"
          ? {}
          : admin.role === "DESA"
            ? {
                OR: [{ tingkat: "DAERAH" }, { desaId: admin.desaId ?? -1 }],
              }
            : {
                OR: [
                  { tingkat: "DAERAH" },
                  { tingkat: "DESA", desaId: admin.desaId ?? -1 },
                  { tingkat: "KELOMPOK", kelompokId: admin.kelompokId ?? -1 },
                ],
              },
      include: {
        desa: { select: { nama: true } },
        kelompok: { select: { nama: true } },
        pesertaKhusus: { select: { anggotaId: true } },
      },
      orderBy: [{ isAktif: "desc" }, { tanggal: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ sessions: sesis.map(serializeSesi) });
  } catch (err) {
    console.error("GET /api/sesi error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar sesi." },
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
    const judulAgenda = String(body.judulAgenda ?? "").trim();
    const tanggalStr = String(body.tanggal ?? "").trim();
    const jamMulai = String(body.jamMulai ?? "").trim();
    const jamSelesai = String(body.jamSelesai ?? "").trim();
    const tempat = String(body.tempat ?? "").trim();
    const rawTarget = String(body.targetPeserta ?? "UMUM").toUpperCase();
    const targetPeserta =
      rawTarget === "LAKI_LAKI" || rawTarget === "PEREMPUAN"
        ? rawTarget
        : "UMUM";
    const targetKategori = parseTargetKategoriJson(body.targetKategori);
    const allowedPengurusSet = new Set(
      getAllowedTargetPengurusOptions(admin.role).map((o) => o.id)
    );
    const targetPengurus = parseTargetPengurusJson(body.targetPengurus).filter(
      (t) => allowedPengurusSet.has(t)
    );
    const { ids: targetAnggotaIds, error: anggotaIdsError } =
      await validateScopedAnggotaIds(admin, body.targetAnggotaIds);
    if (anggotaIdsError) {
      return NextResponse.json({ error: anggotaIdsError }, { status: 400 });
    }
    const isAktif = Boolean(body.isAktif ?? true);

    const rawMateri = Array.isArray(body.daftarMateri) ? body.daftarMateri : [];
    const daftarMateri: MateriItem[] = rawMateri
      .map((item: Record<string, unknown>) => ({
        materi: String(item?.materi ?? "").trim(),
        pemateri: String(item?.pemateri ?? "").trim(),
      }))
      .filter((item: MateriItem) => item.materi && item.pemateri);

    if (!judulAgenda || !tanggalStr || !jamMulai || !jamSelesai || !tempat) {
      return NextResponse.json(
        { error: "Judul agenda, tanggal, jam mulai/selesai, dan tempat wajib diisi." },
        { status: 400 }
      );
    }

    if (daftarMateri.length === 0) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 pasangan Materi & Pemateri." },
        { status: 400 }
      );
    }

    const [year, month, day] = tanggalStr.split("-").map(Number);
    const tanggal =
      year && month && day
        ? new Date(Date.UTC(year, month - 1, day))
        : new Date(tanggalStr);

    if (Number.isNaN(tanggal.getTime())) {
      return NextResponse.json(
        { error: "Format tanggal tidak valid." },
        { status: 400 }
      );
    }

    const tingkat = admin.role;
    const desaId = admin.role === "DAERAH" ? null : admin.desaId;
    const kelompokId = admin.role === "KELOMPOK" ? admin.kelompokId : null;

    let kodeSesi = generateKodeSesi(tingkat);
    while (await prisma.sesiPengajian.findUnique({ where: { kodeSesi } })) {
      kodeSesi = generateKodeSesi(tingkat);
    }

    const created = await prisma.sesiPengajian.create({
      data: {
        kodeSesi,
        judulAgenda,
        tingkat,
        targetPeserta,
        targetKategoriJson:
          targetKategori.length > 0 ? (targetKategori as unknown as object) : undefined,
        targetPengurusJson:
          targetPengurus.length > 0 ? (targetPengurus as unknown as object) : undefined,
        ...(targetAnggotaIds.length > 0
          ? {
              pesertaKhusus: {
                create: targetAnggotaIds.map((anggotaId) => ({ anggotaId })),
              },
            }
          : {}),
        desaId,
        kelompokId,
        tanggal,
        jamMulai,
        jamSelesai,
        tempat,
        daftarMateriJson: daftarMateri as unknown as object,
        isAktif,
      },
      include: {
        desa: { select: { nama: true } },
        kelompok: { select: { nama: true } },
        pesertaKhusus: { select: { anggotaId: true } },
      },
    });

    return NextResponse.json(
      { sesi: serializeSesi(created) },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/sesi error:", err);
    return NextResponse.json(
      { error: "Gagal membuat sesi pengajian baru." },
      { status: 500 }
    );
  }
}
