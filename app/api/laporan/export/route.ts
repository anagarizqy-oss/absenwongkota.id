import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { buildMonthlyRekapWorkbook } from "@/lib/excel";
import { getMonthlyRekapPayload } from "@/lib/monthly-rekap";

const BULAN_INDO = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatBulanLabel(bulan: string): string {
  if (bulan === "ALL" || !/^\d{4}-\d{2}$/.test(bulan)) {
    return "Semua Periode";
  }
  const [y, m] = bulan.split("-").map(Number);
  return `${BULAN_INDO[(m || 1) - 1] ?? m} ${y}`;
}

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const bulan = searchParams.get("bulan") ?? "ALL";
    const tingkat = searchParams.get("tingkat") ?? "ALL";
    const q = searchParams.get("q") ?? "";

    const payload = await getMonthlyRekapPayload(admin, {
      bulan,
      tingkat,
      q,
    });

    const wilayahLabel =
      admin.role === "DAERAH"
        ? "Daerah Wonogiri Kota"
        : admin.role === "DESA"
          ? `Desa ${admin.desaNama ?? ""}`
          : `Kelompok ${admin.kelompokNama ?? ""}`;

    const tingkatLabel =
      payload.tingkat === "ALL"
        ? "Semua Tingkat"
        : `Tingkat ${payload.tingkat}`;

    const { buffer, filename } = buildMonthlyRekapWorkbook({
      wilayahLabel,
      periodeLabel: formatBulanLabel(payload.bulan),
      tingkatLabel,
      summary: payload.summary,
      items: payload.items,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Export monthly rekap error:", err);
    return NextResponse.json(
      { error: "Gagal mengekspor rekap bulanan." },
      { status: 500 }
    );
  }
}
