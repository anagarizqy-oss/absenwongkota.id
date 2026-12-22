import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getDashboardPayload } from "@/lib/dashboard-data";

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sesiIdParam = searchParams.get("sesiId");
    const sesiId = sesiIdParam ? Number(sesiIdParam) : undefined;
    const rawMode = searchParams.get("mode");
    const mode =
      rawMode === "summary" || rawMode === "absensi" ? rawMode : "full";
    const kelParam = searchParams.get("kelompokId");
    const drillKelompokId = kelParam ? Number(kelParam) : undefined;

    const payload = await getDashboardPayload(
      admin,
      sesiId && !Number.isNaN(sesiId) ? sesiId : undefined,
      {
        mode,
        drillKelompokId:
          drillKelompokId && !Number.isNaN(drillKelompokId)
            ? drillKelompokId
            : undefined,
      }
    );

    return NextResponse.json(payload);
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data dashboard." },
      { status: 500 }
    );
  }
}
