import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/lib/auth";
import { parseAnggotaNamesFromWorkbook } from "@/lib/excel";
import { parseIsoDateToUtc, tentukanKategoriUsia } from "@/lib/kategori-usia";
import { sanitizeNoHpByKategori } from "@/lib/phone";

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (admin.role !== "KELOMPOK" || !admin.kelompokId) {
      return NextResponse.json(
        { error: "Fitur Smart Excel Import khusus untuk Admin Kelompok." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const rawDefaultGender = String(
      formData.get("defaultGender") ?? "LAKI_LAKI"
    ).toUpperCase();
    const defaultGender =
      rawDefaultGender === "PEREMPUAN" ? "PEREMPUAN" : "LAKI_LAKI";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Pilih file Excel (.xlsx) terlebih dahulu." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const parsed = parseAnggotaNamesFromWorkbook(arrayBuffer, defaultGender);

    if (parsed.entries.length === 0) {
      return NextResponse.json(
        {
          error:
            "Tidak ditemukan data nama anggota pada sheet pertama file Excel.",
        },
        { status: 400 }
      );
    }

    const existingAnggotas = await prisma.anggota.findMany({
      where: { kelompokId: admin.kelompokId },
      select: {
        id: true,
        nama: true,
        tanggalLahir: true,
        statusMenikah: true,
        jenisKelamin: true,
        noHp: true,
      },
    });

    const existingMap = new Map(
      existingAnggotas.map((a) => [a.nama.trim().toLowerCase(), a])
    );

    const newEntries = parsed.entries
      .filter((entry) => !existingMap.has(entry.nama.toLowerCase()))
      .sort((a, b) =>
        a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })
      );

    if (newEntries.length > 0) {
      await prisma.anggota.createMany({
        data: newEntries.map((entry) => {
          const parsedBirth = parseIsoDateToUtc(entry.tanggalLahir);
          const { kategoriUsia } = tentukanKategoriUsia({
            tanggalLahir: parsedBirth,
            statusMenikah: entry.statusMenikah,
          });
          return {
            nama: entry.nama,
            jenisKelamin: entry.jenisKelamin,
            tanggalLahir: parsedBirth,
            statusMenikah: entry.statusMenikah,
            noHp: sanitizeNoHpByKategori(entry.noHp, kategoriUsia),
            kelompokId: admin.kelompokId as number,
            isBaru: false,
          };
        }),
      });
    }

    // Sinkronisasi data tanggal lahir / status menikah (M) / JK untuk anggota yang sudah terdaftar
    let updatedCount = 0;
    const toUpdate = parsed.entries.filter((entry) =>
      existingMap.has(entry.nama.toLowerCase())
    );
    for (const entry of toUpdate) {
      const existing = existingMap.get(entry.nama.toLowerCase());
      if (!existing) continue;

      const patchData: {
        tanggalLahir?: Date;
        statusMenikah?: boolean;
        jenisKelamin?: "LAKI_LAKI" | "PEREMPUAN";
        noHp?: string | null;
      } = {};

      if (parsed.detectedBirthCol && entry.tanggalLahir) {
        const parsedDate = parseIsoDateToUtc(entry.tanggalLahir);
        const existingIso = existing.tanggalLahir
          ? existing.tanggalLahir.toISOString().slice(0, 10)
          : null;
        if (parsedDate && existingIso !== entry.tanggalLahir) {
          patchData.tanggalLahir = parsedDate;
        }
      }

      if (parsed.detectedStatusCol || entry.statusMenikah) {
        if (existing.statusMenikah !== entry.statusMenikah) {
          patchData.statusMenikah = entry.statusMenikah;
        }
      }

      if (parsed.detectedGenderCol && existing.jenisKelamin !== entry.jenisKelamin) {
        patchData.jenisKelamin = entry.jenisKelamin;
      }

      const nextTanggal = patchData.tanggalLahir ?? existing.tanggalLahir;
      const nextMenikah = patchData.statusMenikah ?? existing.statusMenikah;
      const { kategoriUsia: nextKat } = tentukanKategoriUsia({
        tanggalLahir: nextTanggal,
        statusMenikah: nextMenikah,
      });

      if (nextKat === "USIA_DINI") {
        if (existing.noHp !== null) {
          patchData.noHp = null;
        }
      } else if (parsed.detectedPhoneCol && entry.noHp) {
        const sanitized = sanitizeNoHpByKategori(entry.noHp, nextKat);
        if (sanitized !== existing.noHp) {
          patchData.noHp = sanitized;
        }
      }

      if (Object.keys(patchData).length > 0) {
        await prisma.anggota.update({
          where: { id: existing.id },
          data: patchData,
        });
        updatedCount++;
      }
    }

    return NextResponse.json({
      importedCount: newEntries.length,
      updatedCount,
      alreadyExistsCount:
        parsed.entries.length - newEntries.length - updatedCount,
      skippedDuplicatesInFile: parsed.skippedDuplicates,
      detectedColumnHeader: parsed.detectedColumnHeader,
      detectedBirthCol: parsed.detectedBirthCol,
      detectedStatusCol: parsed.detectedStatusCol,
      detectedGenderCol: parsed.detectedGenderCol,
      detectedPhoneCol: parsed.detectedPhoneCol,
      importedNames: newEntries.map((e) => e.nama),
    });
  } catch (err) {
    console.error("Smart Excel import error:", err);
    return NextResponse.json(
      { error: "Gagal memproses file Excel. Pastikan format file valid (.xlsx)." },
      { status: 500 }
    );
  }
}
