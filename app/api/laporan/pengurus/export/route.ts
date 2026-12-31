import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { buildPengurusMonitoringWorkbook } from "@/lib/excel";
import { getPengurusMonitoringPayload } from "@/lib/pengurus-monitoring";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (admin.role !== "DAERAH") {
      return NextResponse.json(
        { error: "Export pengurus khusus untuk Admin Daerah." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const bulan = searchParams.get("bulan") ?? "ALL";
    const scopeSesi = searchParams.get("scopeSesi") ?? "ALL";

    const payload = await getPengurusMonitoringPayload({ bulan, scopeSesi });
    const periodeLabel =
      payload.bulan === "ALL" ? "Semua Periode" : `Bulan ${payload.bulan}`;

    const { buffer, filename } = buildPengurusMonitoringWorkbook(
      payload,
      periodeLabel
    );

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
    console.error("GET /api/laporan/pengurus/export error:", err);
    return NextResponse.json(
      { error: "Gagal mengexport rekap pengurus." },
      { status: 500 }
    );
  }
}
