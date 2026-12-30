import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { parseIsoDateToUtc, tentukanKategoriUsia } from "@/lib/kategori-usia";
import { sortKepengurusans } from "@/lib/kepengurusan";
import { sanitizeNoHpByKategori } from "@/lib/phone";
import type { PeranPengurusType, TingkatSesiType } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const kelompokIdParam = searchParams.get("kelompokId");
    const desaIdParam = searchParams.get("desaId");
    const genderParam = searchParams.get("jenisKelamin");
    const search = (searchParams.get("q") ?? "").trim();

    const jenisKelamin =
      genderParam === "LAKI_LAKI" || genderParam === "PEREMPUAN"
        ? genderParam
        : undefined;

    let kelompokId =
      admin.role === "KELOMPOK"
        ? admin.kelompokId ?? -1
        : kelompokIdParam
          ? Number(kelompokIdParam)
          : undefined;
    let desaId =
      admin.role === "DESA"
        ? admin.desaId ?? -1
        : desaIdParam
          ? Number(desaIdParam)
          : undefined;

    if (kelompokId !== undefined && Number.isNaN(kelompokId)) kelompokId = undefined;
    if (desaId !== undefined && Number.isNaN(desaId)) desaId = undefined;

    const anggotas = await prisma.anggota.findMany({
      where: {
        ...(kelompokId ? { kelompokId } : {}),
        ...(desaId ? { kelompok: { desaId } } : {}),
        ...(jenisKelamin ? { jenisKelamin } : {}),
        ...(search ? { nama: { contains: search } } : {}),
      },
      include: {
        kelompok: {
          include: {
            desa: { select: { id: true, nama: true } },
          },
        },
        kepengurusans: {
          include: {
            desa: { select: { nama: true } },
            kelompok: { select: { nama: true } },
          },
        },
      },
      orderBy: { nama: "asc" },
    });

    const referenceYear = new Date().getFullYear();
    return NextResponse.json({
      anggotas: anggotas.map((a) => {
        const tanggalLahirIso = a.tanggalLahir
          ? a.tanggalLahir.toISOString().slice(0, 10)
          : null;
        const { umur, kategoriUsia } = tentukanKategoriUsia({
          tanggalLahir: tanggalLahirIso,
          statusMenikah: a.statusMenikah,
          referenceYear,
        });
        return {
          id: a.id,
          nama: a.nama,
          jenisKelamin: a.jenisKelamin,
          tanggalLahir: tanggalLahirIso,
          statusMenikah: a.statusMenikah,
          umur,
          kategoriUsia,
          noHp: kategoriUsia === "USIA_DINI" ? null : a.noHp,
          kepengurusans: sortKepengurusans(
            a.kepengurusans.map((k) => ({
              id: k.id,
              tingkat: k.tingkat as TingkatSesiType,
              desaId: k.desaId,
              desaNama: k.desa?.nama ?? null,
              kelompokId: k.kelompokId,
              kelompokNama: k.kelompok?.nama ?? null,
              peran: k.peran as PeranPengurusType,
              jabatan: k.jabatan,
            }))
          ),
          isBaru: a.isBaru,
          kelompokId: a.kelompokId,
          kelompokNama: a.kelompok.nama,
          desaId: a.kelompok.desa.id,
          desaNama: a.kelompok.desa.nama,
          createdAt: a.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    console.error("GET /api/anggota error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar anggota." },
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
    const nama = String(body.nama ?? "").replace(/\s+/g, " ").trim();
    const rawGender = String(body.jenisKelamin ?? "LAKI_LAKI").toUpperCase();
    const jenisKelamin =
      rawGender === "PEREMPUAN" ? "PEREMPUAN" : "LAKI_LAKI";
    const tanggalLahir = body.tanggalLahir
      ? parseIsoDateToUtc(String(body.tanggalLahir))
      : null;
    if (body.tanggalLahir && !tanggalLahir) {
      return NextResponse.json(
        { error: "Format tanggal lahir tidak valid (gunakan YYYY-MM-DD)." },
        { status: 400 }
      );
    }
    const statusMenikah = Boolean(body.statusMenikah);
    const { kategoriUsia } = tentukanKategoriUsia({
      tanggalLahir: body.tanggalLahir ? String(body.tanggalLahir) : null,
      statusMenikah,
    });
    const noHp = sanitizeNoHpByKategori(body.noHp, kategoriUsia);
    const kelompokId =
      admin.role === "KELOMPOK"
        ? (admin.kelompokId as number)
        : Number(body.kelompokId);

    if (!nama || !kelompokId || Number.isNaN(kelompokId)) {
      return NextResponse.json(
        { error: "Nama anggota dan kelompok wajib diisi." },
        { status: 400 }
      );
    }

    const kelompok = await prisma.kelompok.findUnique({
      where: { id: kelompokId },
      include: { desa: true },
    });

    if (!kelompok) {
      return NextResponse.json(
        { error: "Kelompok tidak ditemukan." },
        { status: 404 }
      );
    }

    if (admin.role === "DESA" && kelompok.desaId !== admin.desaId) {
      return NextResponse.json(
        { error: "Anda hanya dapat menambah anggota di desa Anda." },
        { status: 403 }
      );
    }

    const created = await prisma.anggota.create({
      data: {
        nama,
        jenisKelamin,
        tanggalLahir,
        statusMenikah,
        noHp,
        kelompokId,
        isBaru: false,
      },
    });

    return NextResponse.json({ anggota: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/anggota error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan anggota." },
      { status: 500 }
    );
  }
}
