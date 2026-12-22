import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getMonthlyDashboardStats } from "@/lib/monthly-rekap";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const bulan = searchParams.get("bulan") ?? undefined;

    const stats = await getMonthlyDashboardStats(admin, bulan);
    return NextResponse.json(stats);
  } catch (err) {
    console.error("GET /api/laporan/bulanan-dashboard error:", err);
    return NextResponse.json(
      { error: "Gagal memuat persentase kehadiran bulanan." },
      { status: 500 }
    );
  }
}
