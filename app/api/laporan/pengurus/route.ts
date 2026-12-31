import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getPengurusMonitoringPayload } from "@/lib/pengurus-monitoring";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (admin.role !== "DAERAH") {
      return NextResponse.json(
        { error: "Menu pantau pengurus khusus untuk Admin Daerah." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const bulan = searchParams.get("bulan") ?? "ALL";
    const scopeSesi = searchParams.get("scopeSesi") ?? "ALL";

    const payload = await getPengurusMonitoringPayload({ bulan, scopeSesi });
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/laporan/pengurus error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data pantau pengurus." },
      { status: 500 }
    );
  }
}
