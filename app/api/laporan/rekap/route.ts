import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getMonthlyRekapPayload } from "@/lib/monthly-rekap";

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

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/laporan/rekap error:", err);
    return NextResponse.json(
      { error: "Gagal memuat rekap bulanan pengajian." },
      { status: 500 }
    );
  }
}
