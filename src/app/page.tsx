import { getDatabaseTargetInfo } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth";
import { DashboardApp } from "@/components/DashboardApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  const databaseInfo = getDatabaseTargetInfo();

  return <DashboardApp initialUser={user} initialDatabaseInfo={databaseInfo} />;
}
