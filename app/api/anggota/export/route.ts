import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { buildAnggotaWorkbook } from "@/lib/excel";
import { KATEGORI_USIA_META, tentukanKategoriUsia } from "@/lib/kategori-usia";
import { formatKepengurusanBadge, sortKepengurusans } from "@/lib/kepengurusan";
import type {
  JenisKelaminType,
  KategoriUsiaType,
  PeranPengurusType,
  TingkatSesiType,
} from "@/lib/types";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const desaIdParam = searchParams.get("desaId");
    const kelompokIdParam = searchParams.get("kelompokId");
    const genderParam = searchParams.get("jenisKelamin");
    const kategoriParam = searchParams.get("kategoriUsia");
    const search = (searchParams.get("q") ?? "").trim();

    let desaId: number | undefined;
    let kelompokId: number | undefined;

    if (admin.role === "KELOMPOK") {
      kelompokId = admin.kelompokId ?? -1;
      desaId = admin.desaId ?? undefined;
    } else if (admin.role === "DESA") {
      desaId = admin.desaId ?? -1;
      if (kelompokIdParam) {
        const parsedKel = Number(kelompokIdParam);
        if (!Number.isNaN(parsedKel) && parsedKel > 0) {
          kelompokId = parsedKel;
        }
      }
    } else {
      if (desaIdParam) {
        const parsedDesa = Number(desaIdParam);
        if (!Number.isNaN(parsedDesa) && parsedDesa > 0) {
          desaId = parsedDesa;
        }
      }
      if (kelompokIdParam) {
        const parsedKel = Number(kelompokIdParam);
        if (!Number.isNaN(parsedKel) && parsedKel > 0) {
          kelompokId = parsedKel;
        }
      }
    }

    const jenisKelamin: JenisKelaminType | undefined =
      genderParam === "LAKI_LAKI" || genderParam === "PEREMPUAN"
        ? genderParam
        : undefined;

    const validKategori = new Set<KategoriUsiaType>([
      "USIA_DINI",
      "REMAJA",
      "USIA_MANDIRI",
      "NIKAH",
      "LANSIA",
      "BELUM_DIKETAHUI",
    ]);
    const kategoriUsia: KategoriUsiaType | undefined =
      kategoriParam && validKategori.has(kategoriParam as KategoriUsiaType)
        ? (kategoriParam as KategoriUsiaType)
        : undefined;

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
    let rows = anggotas.map((a) => {
      const tanggalLahirIso = a.tanggalLahir
        ? a.tanggalLahir.toISOString().slice(0, 10)
        : null;
      const { umur, kategoriUsia: kat } = tentukanKategoriUsia({
        tanggalLahir: tanggalLahirIso,
        statusMenikah: a.statusMenikah,
        referenceYear,
      });
      return {
        nama: a.nama,
        jenisKelamin: a.jenisKelamin as JenisKelaminType,
        tanggalLahir: tanggalLahirIso,
        statusMenikah: a.statusMenikah,
        umur,
        kategoriUsia: kat,
        noHp: kat === "USIA_DINI" ? null : a.noHp,
        kepengurusanLabel:
          a.kepengurusans.length > 0
            ? sortKepengurusans(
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
              )
                .map(formatKepengurusanBadge)
                .join("; ")
            : "-",
        kelompokNama: a.kelompok.nama,
        desaNama: a.kelompok.desa.nama,
      };
    });

    if (kategoriUsia) {
      rows = rows.filter((r) => r.kategoriUsia === kategoriUsia);
    }

    // Determine wilayah label for header & filename
    let wilayahLabel = "Daerah Wonogiri Kota";
    if (admin.role === "KELOMPOK") {
      wilayahLabel = `Kelompok ${admin.kelompokNama ?? ""}`.trim();
    } else if (kelompokId && kelompokId > 0) {
      const kel = await prisma.kelompok.findFirst({
        where: {
          id: kelompokId,
          ...(admin.role === "DESA" && admin.desaId
            ? { desaId: admin.desaId }
            : {}),
        },
        include: { desa: { select: { nama: true } } },
      });
      if (kel) {
        wilayahLabel = `Kelompok ${kel.nama} - Desa ${kel.desa.nama}`;
      }
    } else if (admin.role === "DESA") {
      wilayahLabel = `Desa ${admin.desaNama ?? ""}`.trim();
    } else if (desaId && desaId > 0) {
      const desa = await prisma.desa.findUnique({
        where: { id: desaId },
        select: { nama: true },
      });
      if (desa) {
        wilayahLabel = `Desa ${desa.nama}`;
      }
    }

    const filterParts: string[] = [];
    filterParts.push(
      jenisKelamin === "LAKI_LAKI"
        ? "Laki-laki"
        : jenisKelamin === "PEREMPUAN"
          ? "Perempuan"
          : "Semua Gender (L & P)"
    );
    filterParts.push(
      kategoriUsia
        ? KATEGORI_USIA_META[kategoriUsia].label
        : "Semua Kategori Usia"
    );
    if (search) {
      filterParts.push(`Cari: "${search}"`);
    }

    const { buffer, filename } = buildAnggotaWorkbook({
      wilayahLabel,
      filterLabel: filterParts.join(" | "),
      rows,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Export anggota Excel error:", err);
    return NextResponse.json(
      { error: "Gagal mengekspor data anggota ke Excel." },
      { status: 500 }
    );
  }
}
