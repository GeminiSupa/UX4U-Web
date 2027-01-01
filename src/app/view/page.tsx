import { CameraViewer } from "@/components/cam/CameraViewer";
import { requireOwner } from "@/lib/auth";
import { signalConfig } from "@/lib/cam/config";
import { normalizeRoomCode } from "@/lib/cam/protocol";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Home Cam: Viewer",
  description: "Watch a UX4U Home Cam live from any phone or computer.",
  path: "/view",
  noindex: true
});

export const dynamic = "force-dynamic";

export default async function ViewPage({ searchParams }: { searchParams: Promise<{ room?: string | string[] }> }) {
  const { room } = await searchParams;
  const initialRoom = normalizeRoomCode(typeof room === "string" ? room : "") ?? "";
  await requireOwner(`/view${initialRoom ? `?room=${initialRoom}` : ""}`);
  return <CameraViewer signal={signalConfig()} initialRoom={initialRoom} />;
}
