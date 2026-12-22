import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { parseIsoDateToUtc, tentukanKategoriUsia } from "@/lib/kategori-usia";
import { sanitizeNoHpByKategori } from "@/lib/phone";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const anggotaId = Number(id);
    if (Number.isNaN(anggotaId)) {
      return NextResponse.json({ error: "ID anggota tidak valid." }, { status: 400 });
    }

    const anggota = await prisma.anggota.findUnique({
      where: { id: anggotaId },
      include: { kelompok: { select: { desaId: true } } },
    });

    if (!anggota) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (
      (admin.role === "KELOMPOK" && anggota.kelompokId !== admin.kelompokId) ||
      (admin.role === "DESA" && anggota.kelompok.desaId !== admin.desaId)
    ) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah data anggota ini." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updateData: {
      nama?: string;
      jenisKelamin?: "LAKI_LAKI" | "PEREMPUAN";
      tanggalLahir?: Date | null;
      statusMenikah?: boolean;
      noHp?: string | null;
    } = {};

    if (body.nama !== undefined) {
      const nama = String(body.nama).replace(/\s+/g, " ").trim();
      if (!nama) {
        return NextResponse.json(
          { error: "Nama anggota tidak boleh kosong." },
          { status: 400 }
        );
      }
      updateData.nama = nama;
    }

    if (body.jenisKelamin !== undefined) {
      const jk = String(body.jenisKelamin).toUpperCase();
      if (jk !== "LAKI_LAKI" && jk !== "PEREMPUAN") {
        return NextResponse.json(
          { error: "Jenis kelamin harus LAKI_LAKI atau PEREMPUAN." },
          { status: 400 }
        );
      }
      updateData.jenisKelamin = jk;
    }

    if (body.tanggalLahir !== undefined) {
      if (body.tanggalLahir === null || body.tanggalLahir === "") {
        updateData.tanggalLahir = null;
      } else {
        const parsedDate = parseIsoDateToUtc(String(body.tanggalLahir));
        if (!parsedDate) {
          return NextResponse.json(
            { error: "Format tanggal lahir tidak valid (YYYY-MM-DD)." },
            { status: 400 }
          );
        }
        updateData.tanggalLahir = parsedDate;
      }
    }

    if (body.statusMenikah !== undefined) {
      updateData.statusMenikah = Boolean(body.statusMenikah);
    }

    const effectiveTanggalLahir =
      updateData.tanggalLahir !== undefined
        ? updateData.tanggalLahir
        : anggota.tanggalLahir;
    const effectiveStatusMenikah =
      updateData.statusMenikah !== undefined
        ? updateData.statusMenikah
        : anggota.statusMenikah;
    const { kategoriUsia: nextKategori } = tentukanKategoriUsia({
      tanggalLahir: effectiveTanggalLahir,
      statusMenikah: effectiveStatusMenikah,
    });

    if (nextKategori === "USIA_DINI") {
      updateData.noHp = null;
    } else if (body.noHp !== undefined) {
      updateData.noHp = sanitizeNoHpByKategori(body.noHp, nextKategori);
    }

    const updated = await prisma.anggota.update({
      where: { id: anggotaId },
      data: updateData,
    });

    const tanggalLahirIso = updated.tanggalLahir
      ? updated.tanggalLahir.toISOString().slice(0, 10)
      : null;
    const { umur, kategoriUsia } = tentukanKategoriUsia({
      tanggalLahir: tanggalLahirIso,
      statusMenikah: updated.statusMenikah,
    });

    return NextResponse.json({
      anggota: {
        ...updated,
        tanggalLahir: tanggalLahirIso,
        umur,
        kategoriUsia,
      },
    });
  } catch (err) {
    console.error("PATCH /api/anggota/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal mengubah data anggota." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const anggotaId = Number(id);
    if (Number.isNaN(anggotaId)) {
      return NextResponse.json({ error: "ID anggota tidak valid." }, { status: 400 });
    }

    const anggota = await prisma.anggota.findUnique({
      where: { id: anggotaId },
      include: { kelompok: { select: { desaId: true } } },
    });

    if (!anggota) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (
      (admin.role === "KELOMPOK" && anggota.kelompokId !== admin.kelompokId) ||
      (admin.role === "DESA" && anggota.kelompok.desaId !== admin.desaId)
    ) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus anggota ini." },
        { status: 403 }
      );
    }

    await prisma.anggota.delete({ where: { id: anggotaId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/anggota/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus anggota." },
      { status: 500 }
    );
  }
}
