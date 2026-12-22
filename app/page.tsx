import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getDashboardPayload } from "@/lib/dashboard-data";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/login");
  }

  const initialData = await getDashboardPayload(admin);
  return <DashboardClient initialData={initialData} />;
}
