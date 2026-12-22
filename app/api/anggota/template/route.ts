import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { buildAnggotaTemplateWorkbook } from "@/lib/excel";

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { buffer, filename } = buildAnggotaTemplateWorkbook();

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
    console.error("Download template anggota error:", err);
    return NextResponse.json(
      { error: "Gagal membuat template Excel anggota." },
      { status: 500 }
    );
  }
}
