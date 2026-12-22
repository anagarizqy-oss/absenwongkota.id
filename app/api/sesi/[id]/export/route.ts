import { NextResponse } from "next/server";
import { canAdminViewSesi, getCurrentAdmin } from "@/lib/auth";
import { getDashboardPayload } from "@/lib/dashboard-data";
import { buildRekapWorkbook } from "@/lib/excel";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const sesiId = Number(id);
    if (Number.isNaN(sesiId)) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }

    const payload = await getDashboardPayload(admin, sesiId);
    if (!payload.selectedSesi || payload.selectedSesi.id !== sesiId) {
      return NextResponse.json(
        { error: "Sesi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!canAdminViewSesi(admin, payload.selectedSesi)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { buffer, filename } = buildRekapWorkbook({
      sesi: payload.selectedSesi,
      kpi: payload.kpi,
      rows: payload.anggotaRows,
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
    console.error("Export Excel error:", err);
    return NextResponse.json(
      { error: "Gagal mengekspor laporan Excel." },
      { status: 500 }
    );
  }
}
