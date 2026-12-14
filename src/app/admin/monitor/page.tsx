import { requireAdmin } from "@/lib/admin";
import { monitorList } from "@/lib/monitor";
import { sourceStatus } from "@/lib/monitor-sources";
import { MonitorBoard } from "./board";

export default async function Page() {
  await requireAdmin();
  const [rows, sources] = await Promise.all([monitorList(), sourceStatus()]);
  return <MonitorBoard initial={rows} sources={sources} />;
}
